// The field in 3D, drawn with three.js (no React here; Field3D.jsx drives it). The field's own boundary is extruded into
// a block of soil cut into three layers (topsoil, root zone, deep soil; depth drawn larger than life so the layers can be
// read), with a bund along the edge, standing water when rice is in, and the crop as instanced plants that grow, ripen,
// flower and sway. Plants rise row by row when the scene opens. Labels (edge lengths, layers, spacing) are HTML placed by
// `onFrame`, so they stay sharp. Geometry and growth come from engine/field3d.js.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Colours of the soil layers by texture class (drawn colour only; the texture itself is SoilGrids, labelled MODEL).
const SOIL_TINT = { clay: 0x5b3a26, loam: 0x6e4a2e, sand: 0x8a6a45 };
const tintOf = (texture = '') => (/sand/.test(texture) ? SOIL_TINT.sand : /clay/.test(texture) ? SOIL_TINT.clay : SOIL_TINT.loam);
const H_REAL = { rice: 1.0, grain: 0.95, leafy: 0.55, flower: 1.1, tall: 2.6 }; // metres at full growth (approximate)

// A ring moved inwards by d (mitred corners, limited so sharp corners do not spike).
function offsetRing(ring, d) {
  const n = ring.length;
  return ring.map((p, i) => {
    const a = ring[(i - 1 + n) % n], b = ring[(i + 1) % n];
    const e1 = norm([p[0] - a[0], p[1] - a[1]]), e2 = norm([b[0] - p[0], b[1] - p[1]]);
    const n1 = [-e1[1], e1[0]], n2 = [-e2[1], e2[0]]; // left normals point inwards for a counter-clockwise ring
    const m = norm([n1[0] + n2[0], n1[1] + n2[1]]);
    const k = Math.min(3, 1 / Math.max(0.3, m[0] * n1[0] + m[1] * n1[1]));
    return [p[0] + m[0] * d * k, p[1] + m[1] * d * k];
  });
}
const norm = ([x, y]) => { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
const shapeOf = (ring, hole) => {
  const s = new THREE.Shape(ring.map(([x, y]) => new THREE.Vector2(x, y)));
  if (hole) s.holes.push(new THREE.Path([...hole].reverse().map(([x, y]) => new THREE.Vector2(x, y))));
  return s;
};

// One plant at unit height, per look. Merged so each look is one draw call.
function plantGeometry(look) {
  const parts = [];
  const blade = (h, r, tilt, rot) => {
    const g = new THREE.ConeGeometry(r, h, 4, 1);
    g.translate(0, h / 2, 0); g.rotateZ(tilt); g.rotateY(rot);
    return g;
  };
  if (look === 'rice' || look === 'grain') {
    const n = look === 'rice' ? 7 : 5;
    for (let i = 0; i < n; i++) parts.push(blade(0.85 + 0.15 * ((i * 37) % 7) / 7, 0.06, 0.18 + 0.12 * (i % 3), (i / n) * Math.PI * 2));
    if (look === 'grain') for (let i = 0; i < 3; i++) { const e = new THREE.CapsuleGeometry(0.03, 0.14, 2, 5); e.translate(0, 1.0, 0); e.rotateZ(0.12); e.rotateY(i * 2.1); parts.push(e); }
  } else if (look === 'leafy') {
    const stem = new THREE.CylinderGeometry(0.02, 0.03, 0.6, 5); stem.translate(0, 0.3, 0); parts.push(stem);
    for (let i = 0; i < 5; i++) { const l = new THREE.IcosahedronGeometry(0.22, 0); l.scale(1, 0.35, 0.7); l.translate(0.18, 0.35 + 0.12 * i, 0); l.rotateY(i * 1.3); parts.push(l); }
  } else if (look === 'flower') {
    const stem = new THREE.CylinderGeometry(0.015, 0.025, 1, 5); stem.translate(0, 0.5, 0); parts.push(stem);
    for (let i = 0; i < 4; i++) { const l = new THREE.IcosahedronGeometry(0.14, 0); l.scale(1, 0.3, 0.6); l.translate(0.1, 0.25 + 0.15 * i, 0); l.rotateY(i * 1.7); parts.push(l); }
  } else {
    const stem = new THREE.CylinderGeometry(0.03, 0.04, 1, 6); stem.translate(0, 0.5, 0); parts.push(stem);
    for (let i = 0; i < 4; i++) { const l = new THREE.IcosahedronGeometry(0.16, 0); l.scale(1, 0.25, 0.5); l.translate(0.12, 0.78 + 0.06 * i, 0); l.rotateY(i * 1.6); parts.push(l); }
  }
  const g = mergeGeometries(parts.map((p) => p.toNonIndexed()));
  parts.forEach((p) => p.dispose());
  return g;
}

// A material whose plants bend in the wind (more at the top) and rise one by one as `uIntro` goes from 0 to 1.
function swayingMaterial(shared, opts = {}) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.75, metalness: 0, flatShading: true, ...opts });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = shared.uTime; sh.uniforms.uWind = shared.uWind; sh.uniforms.uIntro = shared.uIntro;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime; uniform float uWind; uniform float uIntro; attribute float aDelay;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float grow = smoothstep(aDelay, aDelay + 0.28, uIntro);
        transformed.y *= max(grow, 0.001);
        vec4 ip = instanceMatrix[3];
        float ph = ip.x * 0.37 + ip.z * 0.21;
        float bend = uWind * transformed.y * transformed.y;
        transformed.x += bend * (sin(uTime * 1.6 + ph) * 0.06 + sin(uTime * 3.1 + ph * 1.7) * 0.02);
        transformed.z += bend * cos(uTime * 1.3 + ph) * 0.04;`);
  };
  return m;
}

/**
 * Build the scene in `host` (an element; a canvas is added). `field` is engine/field3d.js fieldInMetres output.
 * Returns controls: setPlants, setStage, setView, zoom, reset, onFrame, destroy.
 */
export function createFieldScene(host, { field, soil = {}, reduced = false, bundM = 0.3 }) {
  const W = () => host.clientWidth || 600, H = () => host.clientHeight || 400;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.setSize(W(), H());
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.touchAction = 'none';
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const span = Math.max(8, field.span);
  scene.fog = new THREE.Fog(0xe9efe4, span * 2.2, span * 5);

  const camera = new THREE.PerspectiveCamera(36, W() / H(), 0.1, span * 20);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.dampingFactor = 0.08;
  controls.minDistance = span * 0.5; controls.maxDistance = span * 4;
  controls.maxPolarAngle = Math.PI * 0.47;
  controls.autoRotate = !reduced; controls.autoRotateSpeed = 0.35;
  controls.enablePan = false;
  let idleAt = performance.now();
  controls.addEventListener('start', () => { controls.autoRotate = false; idleAt = Infinity; });
  controls.addEventListener('end', () => { idleAt = performance.now(); });

  // Light: soft sky, a warm sun casting shadows, a cool fill.
  scene.add(new THREE.HemisphereLight(0xf3f8ff, 0x6b5a3a, 1.15));
  const sun = new THREE.DirectionalLight(0xfff1d6, 2.2);
  sun.position.set(span * 0.7, span * 1.2, span * 0.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  const sc = sun.shadow.camera; sc.left = sc.bottom = -span; sc.right = sc.top = span; sc.far = span * 4;
  sun.shadow.bias = -0.0008;
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0xcfe3ff, 0.45); fill.position.set(-span, span * 0.4, -span * 0.6); scene.add(fill);

  // The block. Depth is drawn larger than life (EXAG) so the layers read; labels give the real depths.
  const root = new THREE.Group(); scene.add(root);
  const EXAG = Math.max(3, span / 10);
  const layers = [
    { key: 'top', depth: 0.15, color: new THREE.Color(tintOf(soil.texture)).offsetHSL(0, 0.04, -0.02) },
    { key: 'root', depth: 0.45, color: new THREE.Color(tintOf(soil.texture)).offsetHSL(0.01, -0.06, 0.08) },
    { key: 'deep', depth: 0.6, color: new THREE.Color(0x4f5d6e) },
  ];
  const disposables = [];
  let y = 0;
  const layerY = {};
  for (const L of layers) {
    const g = new THREE.ExtrudeGeometry(shapeOf(field.ring), { depth: L.depth * EXAG, bevelEnabled: false, curveSegments: 1 });
    g.rotateX(-Math.PI / 2); // the shape lies flat (x, -y) like the surface; the extrusion rises from 0 to its depth
    g.translate(0, y - L.depth * EXAG, 0);
    const m = new THREE.MeshStandardMaterial({ color: L.color, roughness: 0.95, flatShading: true });
    const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.castShadow = true;
    root.add(mesh); disposables.push(g, m);
    layerY[L.key] = y - (L.depth * EXAG) / 2;
    y -= L.depth * EXAG;
  }
  const blockBottom = y;
  // Thin strata lines on the cut faces, for a bit of texture.
  for (const k of [0.33, 0.66]) {
    const pts = [...field.ring, field.ring[0]].map(([x, z]) => new THREE.Vector3(x * 1.0005, layerY.root - (k - 0.5) * 0.45 * EXAG, -z * 1.0005));
    const g = new THREE.BufferGeometry().setFromPoints(pts);
    const m = new THREE.LineBasicMaterial({ color: 0x3b2a1c, transparent: true, opacity: 0.35 });
    root.add(new THREE.Line(g, m)); disposables.push(g, m);
  }

  // The surface (its colour follows the season: dark when ploughed, paler when dry stubble).
  const surfG = new THREE.ShapeGeometry(shapeOf(field.ring)); surfG.rotateX(-Math.PI / 2); surfG.translate(0, 0.002, 0);
  const surfM = new THREE.MeshStandardMaterial({ color: layers[0].color.clone(), roughness: 1 });
  const surface = new THREE.Mesh(surfG, surfM); surface.receiveShadow = true; root.add(surface); disposables.push(surfG, surfM);

  // The bund: a raised frame along the edge (drawn at least 1.5 % of the field's span wide so it can be seen).
  const bundDraw = Math.max(bundM, span * 0.015);
  const inner = offsetRing(field.ring, bundDraw);
  const bundG = new THREE.ExtrudeGeometry(shapeOf(field.ring, inner), { depth: Math.max(0.25, span * 0.006), bevelEnabled: true, bevelThickness: 0.08, bevelSize: Math.min(0.12, bundDraw * 0.3), bevelSegments: 2 });
  bundG.rotateX(-Math.PI / 2);
  const bundM3 = new THREE.MeshStandardMaterial({ color: 0x7b5a37, roughness: 0.9, flatShading: true });
  const bund = new THREE.Mesh(bundG, bundM3); bund.castShadow = true; bund.receiveShadow = true; root.add(bund); disposables.push(bundG, bundM3);

  // Standing water for rice.
  const waterG = new THREE.ShapeGeometry(shapeOf(inner)); waterG.rotateX(-Math.PI / 2); waterG.translate(0, 0.06, 0);
  const waterM = new THREE.MeshStandardMaterial({ color: 0x6fa8c9, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0, depthWrite: false });
  const water = new THREE.Mesh(waterG, waterM); water.visible = false; root.add(water); disposables.push(waterG, waterM);

  // A soft ground shadow under the block.
  const padG = new THREE.CircleGeometry(span * 1.1, 48); padG.rotateX(-Math.PI / 2);
  const padM = new THREE.MeshBasicMaterial({ color: 0x2a3b22, transparent: true, opacity: 0.12, depthWrite: false });
  const pad = new THREE.Mesh(padG, padM); pad.position.y = blockBottom - 0.02; scene.add(pad); disposables.push(padG, padM);

  // Plants.
  const shared = { uTime: { value: 0 }, uWind: { value: reduced ? 0 : 1 }, uIntro: { value: reduced ? 1 : 0 } };
  const plantMats = {};
  let plants = null, flowers = null, look = null, positions = [], plantScale = 1;
  const green = new THREE.Color(0x3f8f2f), young = new THREE.Color(0x7cc35a), gold = new THREE.Color(0xd8b04a), straw = new THREE.Color(0xc9b27a);
  const dummy = new THREE.Object3D(), col = new THREE.Color();
  let stage = { canopy: 0.8, ripe: 0, flower: 0, water: 0, prep: 0, stubble: 0, look: 'rice' };

  function clearPlants() {
    for (const m of [plants, flowers]) if (m) { root.remove(m); m.geometry.dispose(); }
    plants = flowers = null;
  }
  /** Lay out plants at `pos` ([x, y] metres) drawn as `lk`, `scale` times life size (thinned drawings use larger plants). */
  function setPlants(pos, lk, scale = 1) {
    clearPlants();
    positions = pos; look = lk; plantScale = scale;
    if (!lk || !pos.length) return;
    const g = plantGeometry(lk);
    const delays = new Float32Array(pos.length);
    const maxR = Math.max(...pos.map(([x, z]) => Math.hypot(x, z))) || 1;
    pos.forEach(([x, z], i) => { delays[i] = 0.62 * (Math.hypot(x, z) / maxR) + 0.05 * ((i * 7919) % 13) / 13; });
    g.setAttribute('aDelay', new THREE.InstancedBufferAttribute(delays, 1));
    plantMats[lk] ??= swayingMaterial(shared, { vertexColors: false });
    plants = new THREE.InstancedMesh(g, plantMats[lk], pos.length);
    plants.castShadow = true; plants.receiveShadow = true;
    plants.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(pos.length * 3), 3);
    root.add(plants);
    if (lk === 'flower') {
      const fg = new THREE.IcosahedronGeometry(0.11, 0);
      fg.setAttribute('aDelay', new THREE.InstancedBufferAttribute(delays, 1));
      plantMats.bloom ??= swayingMaterial(shared, { color: 0xf3cf2a, emissive: 0x6b5200, emissiveIntensity: 0.25 });
      flowers = new THREE.InstancedMesh(fg, plantMats.bloom, pos.length);
      root.add(flowers);
    }
    applyStage();
  }
  function applyStage() {
    const s = stage;
    // surface colour
    const base = layers[0].color.clone();
    if (s.prep > 0) base.lerp(new THREE.Color(0x3e2717), 0.5 * s.prep);
    if (s.stubble) base.lerp(straw, 0.35);
    surfM.color.copy(base);
    water.visible = s.water > 0.01;
    waterM.opacity = 0.42 * s.water;
    if (!plants) return;
    const stubbleOnly = !s.look && s.stubble;
    const showPlants = Boolean(s.look) || stubbleOnly;
    plants.visible = showPlants;
    if (flowers) flowers.visible = s.flower > 0.02;
    if (!showPlants) return;
    const hReal = H_REAL[look] ?? 1;
    const h = (stubbleOnly ? 0.12 : s.canopy) * hReal * plantScale;
    const w = (stubbleOnly ? 1.1 : 0.8 + 0.9 * s.canopy) * plantScale;
    positions.forEach(([x, z], i) => {
      const j = ((i * 2654435761) % 1000) / 1000; // stable jitter per plant
      dummy.position.set(x, 0, -z);
      dummy.rotation.set(0, j * Math.PI * 2, 0);
      dummy.scale.set(w * (0.85 + 0.3 * j), h * (0.85 + 0.3 * ((j * 7) % 1)), w * (0.85 + 0.3 * j));
      dummy.updateMatrix();
      plants.setMatrixAt(i, dummy.matrix);
      col.copy(young).lerp(green, Math.min(1, s.canopy * 1.3)).lerp(gold, s.ripe);
      if (stubbleOnly) col.copy(straw);
      col.offsetHSL(0, 0, (j - 0.5) * 0.06);
      plants.setColorAt(i, col);
      if (flowers) {
        dummy.position.set(x, h * 1.0, -z);
        dummy.scale.setScalar(plantScale * (0.4 + 0.9 * s.flower));
        dummy.updateMatrix();
        flowers.setMatrixAt(i, dummy.matrix);
      }
    });
    plants.instanceMatrix.needsUpdate = true;
    if (plants.instanceColor) plants.instanceColor.needsUpdate = true;
    if (flowers) flowers.instanceMatrix.needsUpdate = true;
  }
  function setStage(s) { stage = { ...stage, ...s }; applyStage(); }

  // Rain: falling streaks over the field, as heavy as the month's usual rain (set by the page from NASA POWER normals).
  const RAIN_N = reduced ? 0 : 1400;
  const rainTop = span * 0.9;
  const rainPos = new Float32Array(RAIN_N * 6);
  const rainSeed = new Float32Array(RAIN_N * 3);
  const bx = field.box;
  for (let i = 0; i < RAIN_N; i++) {
    rainSeed[i * 3] = bx.minX - span * 0.15 + Math.random() * (bx.maxX - bx.minX + span * 0.3);
    rainSeed[i * 3 + 1] = -(bx.minY - span * 0.15 + Math.random() * (bx.maxY - bx.minY + span * 0.3));
    rainSeed[i * 3 + 2] = Math.random();
  }
  const rainG = new THREE.BufferGeometry(); rainG.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rainM = new THREE.LineBasicMaterial({ color: 0xb9d4e6, transparent: true, opacity: 0, depthWrite: false });
  const rain = new THREE.LineSegments(rainG, rainM); rain.frustumCulled = false; rain.visible = false; scene.add(rain); disposables.push(rainG, rainM);
  let rainK = 0, rainShown = 0;
  function stepRain(dt) {
    rainShown += (rainK - rainShown) * Math.min(1, dt * 2);
    rain.visible = rainShown > 0.02;
    if (!rain.visible) return;
    rainM.opacity = 0.55 * rainShown;
    const n = Math.floor(RAIN_N * rainShown), fall = rainTop * 1.6;
    for (let i = 0; i < RAIN_N; i++) {
      const o = i * 6;
      if (i >= n) { rainPos.fill(0, o, o + 6); continue; }
      rainSeed[i * 3 + 2] = (rainSeed[i * 3 + 2] + dt * 1.6) % 1;
      const y = rainTop - rainSeed[i * 3 + 2] * fall;
      const x = rainSeed[i * 3], z = rainSeed[i * 3 + 1];
      rainPos[o] = x; rainPos[o + 1] = y; rainPos[o + 2] = z;
      rainPos[o + 3] = x - 0.15; rainPos[o + 4] = y - span * 0.03; rainPos[o + 5] = z;
    }
    rainG.attributes.position.needsUpdate = true;
  }
  // Season light: the sun lower and warmer in winter, higher and whiter in summer; greyer under monsoon cloud.
  const baseSun = sun.position.clone();
  function setSeason(month, rainK01 = 0) {
    const summer = Math.cos(((month - 5.5) / 12) * Math.PI * 2) * 0.5 + 0.5; // 1 in June, 0 in December
    sun.position.set(baseSun.x, baseSun.y * (0.7 + 0.5 * summer), baseSun.z);
    sun.color.setHSL(0.1 - 0.03 * summer, 0.6 - 0.35 * rainK01, 0.86 + 0.06 * summer);
    sun.intensity = 2.3 - 1.0 * rainK01;
    scene.fog.color.setHSL(0.27, 0.12 - 0.06 * rainK01, 0.92 - 0.1 * rainK01);
    rainK = rainK01;
  }

  // Camera views.
  const target = new THREE.Vector3(0, blockBottom * 0.25, 0);
  const views = {
    '3d': () => new THREE.Vector3(span * 0.95, span * 0.78, span * 1.05),
    top: () => new THREE.Vector3(0.001, span * 1.9, 0.001),
  };
  let view = '3d';
  let fly = null; // { from, to, t0, ms }
  function flyTo(pos, ms = 900) { fly = { from: camera.position.clone(), to: pos, t0: performance.now(), ms: reduced ? 1 : ms }; }
  function setView(v) { view = v; controls.autoRotate = false; idleAt = v === '3d' ? performance.now() : Infinity; flyTo(views[v]()); }
  function zoom(dir) { const d = camera.position.clone().sub(target); flyTo(target.clone().add(d.multiplyScalar(dir > 0 ? 0.8 : 1.25)), 400); }
  function reset() { setView(view); }
  controls.target.copy(target);
  // Opening move: from far and low, swinging up into place.
  camera.position.copy(views['3d']()).multiplyScalar(reduced ? 1 : 1.7).setY(reduced ? views['3d']().y : span * 0.25);
  if (!reduced) flyTo(views['3d'](), 1800);
  else camera.position.copy(views['3d']());
  controls.update();

  // Labels: the page passes anchor points (metres, y up) and gets back screen positions each frame.
  let frameCb = null, anchors = [];
  const v3 = new THREE.Vector3();
  const anchorOf = (a) => (a.kind === 'layer' ? new THREE.Vector3(a.x, layerY[a.layer], -a.z) : new THREE.Vector3(a.x, a.y ?? 0.3, -a.z));
  function project() {
    if (!frameCb) return;
    const w = W(), h = H();
    frameCb(anchors.map((a) => {
      v3.copy(a.p).project(camera);
      return { id: a.id, x: (v3.x * 0.5 + 0.5) * w, y: (-v3.y * 0.5 + 0.5) * h, hidden: v3.z > 1 };
    }));
  }

  let visible = true, running = true;
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
  io.observe(host);
  const ro = new ResizeObserver(() => { renderer.setSize(W(), H()); camera.aspect = W() / H(); camera.updateProjectionMatrix(); });
  ro.observe(host);
  const ease = (t) => 1 - Math.pow(1 - t, 3);
  const t0 = performance.now();
  let lastNow = 0;
  let introT0 = t0 + 500; // plants start rising as the block lands
  renderer.setAnimationLoop((now) => {
    if (!running || !visible || document.hidden) return;
    try {
      const t = (now - t0) / 1000;
      shared.uTime.value = t;
      if (!reduced) shared.uIntro.value = Math.min(1, (now - introT0) / 2400);
      if (!reduced) root.position.y = -blockBottom * 0.6 * (1 - ease(Math.min(1, t / 1.2)));
      if (fly) {
        const k = Math.min(1, (now - fly.t0) / fly.ms), e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
        camera.position.lerpVectors(fly.from, fly.to, e);
        if (k >= 1) fly = null;
      }
      if (!reduced && view === '3d' && !controls.autoRotate && now - idleAt > 7000) controls.autoRotate = true;
      waterM.color.setHSL(0.56, 0.42, 0.6 + Math.sin(t * 1.4) * 0.02);
      stepRain(Math.min(0.05, (now - (lastNow || now)) / 1000)); lastNow = now;
      controls.update();
      renderer.render(scene, camera);
      project();
    } catch (err) { running = false; console.error(err); } // eslint-disable-line no-console
  });

  return {
    setPlants, setStage, setView, zoom, reset,
    replay() { introT0 = performance.now(); shared.uIntro.value = reduced ? 1 : 0; },
    setAnchors(list) { anchors = list.map((a) => ({ ...a, p: anchorOf(a) })); },
    onFrame(cb) { frameCb = cb; },
    exag: EXAG,
    setSeason,
    destroy() {
      running = false;
      renderer.setAnimationLoop(null);
      io.disconnect(); ro.disconnect(); controls.dispose();
      clearPlants();
      Object.values(plantMats).forEach((m) => m.dispose());
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
