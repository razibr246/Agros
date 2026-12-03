// The field in 3D, drawn with three.js (no React here; Field3D.jsx drives it). The field's own boundary is extruded into
// a block of soil cut into three layers (topsoil, root zone, deep soil; depth drawn larger than life so the layers can be
// read), with a bund along the edge, standing water when rice is in, and the crop as instanced plants that grow, ripen,
// flower and sway. Plants rise row by row when the scene opens. Labels (edge lengths, layers, spacing) are HTML placed by
// `onFrame`, so they stay sharp. Geometry and growth come from engine/field3d.js.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { cutOrder } from '../../engine/field3d.js';

// Colours of the soil layers by texture class (drawn colour only; the texture itself is SoilGrids, labelled MODEL).
const SOIL_TINT = { clay: 0x5b3a26, loam: 0x6e4a2e, sand: 0x8a6a45 };
const tintOf = (texture = '') => (/sand/.test(texture) ? SOIL_TINT.sand : /clay/.test(texture) ? SOIL_TINT.clay : SOIL_TINT.loam);
const H_REAL = { rice: 1.0, grain: 0.95, leafy: 0.55, flower: 1.1, tall: 2.6, tomato: 0.9, pulse: 0.45 };
// Crops lifted from the ground (picked or pulled) leave bare land and heaps; the rest are cut and leave stubble and sheaves.
const LIFTED = new Set(['tomato', 'pulse', 'leafy']);
const HEAP = { tomato: 0xd2402a, pulse: 0xa98552, leafy: 0xc8a477 }; // metres at full growth (approximate)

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

// One leaf as a thin ribbon that leans out and arches over (quadratic bend), unit height before scaling.
function ribbon(h, w, arch, rot) {
  const g = new THREE.PlaneGeometry(w, h, 1, 6);
  g.translate(0, h / 2, 0);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i), k = y / h;
    pos.setX(i, pos.getX(i) * (1 - 0.7 * k)); // narrows to the tip
    pos.setZ(i, arch * k * k); // leans out more towards the tip
    pos.setY(i, y - arch * 0.35 * k * k * k); // and droops a little
  }
  g.rotateY(rot);
  g.computeVertexNormals();
  return g;
}
// The ear: a panicle for rice (a spray of grains on a bending stalk), a spike for wheat. Unit height, tip up; the
// scene bends it over as the grain fills.
function earGeometry(look) {
  const parts = [];
  const stalk = new THREE.CylinderGeometry(0.008, 0.012, 0.32, 4); stalk.translate(0, 0.16, 0); parts.push(stalk);
  const n = look === 'rice' ? 14 : 10;
  for (let i = 0; i < n; i++) {
    const k = i / n;
    const g = new THREE.SphereGeometry(look === 'rice' ? 0.022 : 0.026, 4, 3); g.scale(0.7, 1.6, 0.7);
    const side = look === 'rice' ? 0.05 * Math.sin(i * 2.4) * (1 - k) : 0.018 * (i % 2 ? 1 : -1);
    g.translate(side, 0.3 + k * 0.26, look === 'rice' ? 0.05 * Math.cos(i * 2.4) * (1 - k) : 0);
    parts.push(g);
  }
  const out = mergeGeometries(parts.map((p) => p.toNonIndexed()));
  parts.forEach((p) => p.dispose());
  return out;
}

// A sheaf: a tied bundle of cut stalks standing on its butt end, the ears fanning out at the top.
function sheafGeometry() {
  const parts = [];
  const body = new THREE.CylinderGeometry(0.11, 0.08, 0.55, 7, 2, true); body.translate(0, 0.27, 0); parts.push(body);
  const head = new THREE.ConeGeometry(0.2, 0.3, 8, 1, true); head.rotateX(Math.PI); head.translate(0, 0.62, 0); parts.push(head);
  const tie = new THREE.TorusGeometry(0.095, 0.018, 4, 10); tie.rotateX(Math.PI / 2); tie.translate(0, 0.33, 0); parts.push(tie);
  const g = mergeGeometries(parts.map((p) => p.toNonIndexed())); parts.forEach((p) => p.dispose()); return g;
}
// A heap of picked produce on the ground (tomatoes, pulse bundles, potatoes): a few lumps piled up.
function heapGeometry() {
  const parts = [];
  for (let i = 0; i < 9; i++) {
    const r = i < 5 ? 0.13 : i < 8 ? 0.08 : 0;
    const g = new THREE.IcosahedronGeometry(0.075, 1);
    g.translate(Math.cos(i * 1.3) * r, 0.06 + (i < 5 ? 0 : i < 8 ? 0.09 : 0.17), Math.sin(i * 1.3) * r); parts.push(g);
  }
  const g = mergeGeometries(parts.map((p) => p.toNonIndexed())); parts.forEach((p) => p.dispose()); return g;
}
// A small walk-behind reaper (the kind sold in Bangladesh villages): body, engine, two wheels, handles and a reel in
// front that turns while it cuts. About 1.1 m long before scaling. Faces +x.
function makeReaper() {
  const grp = new THREE.Group();
  const red = new THREE.MeshStandardMaterial({ color: 0xc9322b, roughness: 0.5, metalness: 0.2, flatShading: true });
  const dark = new THREE.MeshStandardMaterial({ color: 0x23262b, roughness: 0.8 });
  const steel = new THREE.MeshStandardMaterial({ color: 0xb8bec6, roughness: 0.35, metalness: 0.6 });
  const yellow = new THREE.MeshStandardMaterial({ color: 0xf0c330, roughness: 0.5, flatShading: true });
  const add = (g, m, x, y, z) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; grp.add(o); return o; };
  add(new THREE.BoxGeometry(0.45, 0.22, 0.4), red, 0, 0.32, 0);
  add(new THREE.BoxGeometry(0.22, 0.2, 0.22), dark, -0.05, 0.52, 0);
  for (const z of [-0.24, 0.24]) { const w = add(new THREE.CylinderGeometry(0.17, 0.17, 0.08, 14), dark, -0.05, 0.17, z); w.rotation.x = Math.PI / 2; }
  add(new THREE.BoxGeometry(0.12, 0.05, 1.2), steel, 0.42, 0.1, 0); // cutter bar
  const reel = new THREE.Group(); reel.position.set(0.42, 0.32, 0); grp.add(reel);
  const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.15, 6), yellow); axle.rotation.x = Math.PI / 2; reel.add(axle);
  for (let i = 0; i < 5; i++) { const bat = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 1.1), yellow); const a = (i / 5) * Math.PI * 2; bat.position.set(Math.cos(a) * 0.16, Math.sin(a) * 0.16, 0); reel.add(bat); }
  for (const z of [-0.12, 0.12]) { const h = add(new THREE.CylinderGeometry(0.015, 0.015, 0.95, 5), steel, -0.55, 0.62, z); h.rotation.z = -1.0; }
  grp.userData = { reel, mats: [red, dark, steel, yellow] };
  return grp;
}

// One plant at unit height, per look. Merged so each look is one draw call.
function plantGeometry(look) {
  const parts = [];
  if (look === 'rice' || look === 'grain') {
    // A hill (clump) of narrow leaves that rise and arch outwards, like a rice or wheat tuft, not a cone of grass.
    const n = look === 'rice' ? 11 : 8;
    for (let i = 0; i < n; i++) {
      const h = 0.78 + 0.22 * (((i * 37) % 7) / 7), arch = 0.18 + 0.22 * (((i * 13) % 5) / 5);
      parts.push(ribbon(h, look === 'rice' ? 0.035 : 0.03, arch, (i / n) * Math.PI * 2 + 0.3 * (i % 2)));
    }
    const stem = new THREE.CylinderGeometry(0.012, 0.02, 0.55, 4); stem.translate(0, 0.27, 0); parts.push(stem);
  } else if (look === 'tomato') {
    // A staked tomato: a bamboo stake, a branching stem and toothed compound leaves hanging off it.
    const stake = new THREE.CylinderGeometry(0.012, 0.014, 1.15, 4); stake.translate(0.07, 0.57, 0); parts.push(stake);
    const stem = new THREE.CylinderGeometry(0.014, 0.022, 0.9, 5); stem.translate(0, 0.45, 0); parts.push(stem);
    for (let i = 0; i < 7; i++) {
      const y = 0.18 + 0.1 * i, a = i * 2.4;
      for (let k = 0; k < 3; k++) {
        const l = new THREE.IcosahedronGeometry(0.075, 0); l.scale(1.3, 0.28, 0.8);
        l.translate(0.1 + 0.07 * k, y - 0.03 * k, 0.02 * (k - 1)); l.rotateY(a); parts.push(l);
      }
    }
  } else if (look === 'pulse') {
    // A low bushy pulse (lentil, mung): many thin stems with small paired leaflets.
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2, lean = 0.25 + 0.15 * (i % 3) / 2;
      const st = new THREE.CylinderGeometry(0.006, 0.01, 0.75, 3); st.translate(0, 0.37, 0); st.rotateZ(lean); st.rotateY(a); parts.push(st);
      for (let k = 0; k < 4; k++) {
        const l = new THREE.IcosahedronGeometry(0.045, 0); l.scale(1.4, 0.3, 0.7);
        const r = 0.12 + 0.16 * k, y = 0.2 + 0.15 * k;
        l.translate(Math.sin(lean) * r * 1.4, y, 0.03 * (k % 2 ? 1 : -1)); l.rotateY(a); parts.push(l);
      }
    }
  } else if (look === 'leafy') {
    const stem = new THREE.CylinderGeometry(0.02, 0.03, 0.6, 5); stem.translate(0, 0.3, 0); parts.push(stem);
    // Potato-like: a mound of compound leaves, each a midrib with leaflets along it.
    for (let i = 0; i < 6; i++) {
      for (let k = 0; k < 4; k++) {
        const l = new THREE.IcosahedronGeometry(0.09, 0); l.scale(1.2, 0.3, 0.75);
        l.translate(0.1 + 0.1 * k, 0.3 + 0.08 * i - 0.04 * k, 0.04 * (k % 2 ? 1 : -1)); l.rotateY(i * 1.05); parts.push(l);
      }
    }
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
  const m = new THREE.MeshStandardMaterial({ roughness: 0.75, metalness: 0, flatShading: true, side: THREE.DoubleSide, ...opts });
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
  scene.background = new THREE.Color(0xe9efe4);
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
  const hemi = new THREE.HemisphereLight(0xf3f8ff, 0x6b5a3a, 1.15); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1d6, 2.2);
  sun.position.set(span * 0.7, span * 1.2, span * 0.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  const sc = sun.shadow.camera; sc.left = sc.bottom = -span; sc.right = sc.top = span; sc.far = span * 4;
  sun.shadow.bias = -0.0008;
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0xcfe3ff, 0.45); fill.position.set(-span, span * 0.4, -span * 0.6); scene.add(fill);
  // The sun's disc in the sky, placed where the real sun is (setSun); hidden at night.
  const discG = new THREE.SphereGeometry(span * 0.06, 16, 12);
  const discM = new THREE.MeshBasicMaterial({ color: 0xfff2c4, fog: false });
  const disc = new THREE.Mesh(discG, discM); disc.visible = false; scene.add(disc);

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
  let plants = null, flowers = null, ears = null, fruits = null, sheaves = null, look = null, positions = [], plantScale = 1;
  let order = new Float32Array(0), byOrder = [], sheafIdx = [];
  const green = new THREE.Color(0x3f8f2f), young = new THREE.Color(0x7cc35a), gold = new THREE.Color(0xd8b04a), straw = new THREE.Color(0xc9b27a);
  const dummy = new THREE.Object3D(), col = new THREE.Color();
  let stage = { canopy: 0.8, ripe: 0, flower: 0, water: 0, prep: 0, stubble: 0, look: 'rice' };

  function clearPlants() {
    for (const m of [plants, flowers, ears, fruits, sheaves]) if (m) { root.remove(m); m.geometry.dispose(); }
    plants = flowers = ears = fruits = sheaves = null;
  }
  /** Lay out plants at `pos` ([x, y] metres) drawn as `lk`, `scale` times life size (thinned drawings use larger plants). */
  function setPlants(pos, lk, scale = 1, angle = 0) {
    clearPlants();
    positions = pos; look = lk; plantScale = scale;
    order = cutOrder(pos, angle);
    byOrder = pos.map((_, i) => i).sort((a, b) => order[a] - order[b]);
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
    if (lk === 'rice' || lk === 'grain') {
      // Three ears per hill; they come out at heading (stage.head) and bend over and turn gold as the grain fills.
      const eg = earGeometry(lk);
      const d3 = new Float32Array(pos.length * 3); for (let i = 0; i < pos.length; i++) d3[i * 3] = d3[i * 3 + 1] = d3[i * 3 + 2] = delays[i];
      eg.setAttribute('aDelay', new THREE.InstancedBufferAttribute(d3, 1));
      plantMats.ear ??= swayingMaterial(shared, {});
      ears = new THREE.InstancedMesh(eg, plantMats.ear, pos.length * 3);
      ears.castShadow = true;
      ears.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(pos.length * 9), 3);
      root.add(ears);
    }
    if (lk === 'tomato' || lk === 'pulse') {
      // Fruit: four tomatoes per plant that redden as they ripen, or five pods per bush that dry from green to brown.
      const per = lk === 'tomato' ? 4 : 5;
      const fg = lk === 'tomato' ? new THREE.SphereGeometry(0.05, 8, 6) : new THREE.CapsuleGeometry(0.012, 0.07, 2, 5);
      plantMats[`fruit_${lk}`] ??= new THREE.MeshStandardMaterial({ roughness: lk === 'tomato' ? 0.3 : 0.7, metalness: 0 });
      fruits = new THREE.InstancedMesh(fg, plantMats[`fruit_${lk}`], pos.length * per);
      fruits.userData.per = per; fruits.castShadow = true;
      fruits.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(pos.length * per * 3), 3);
      root.add(fruits);
    }
    // What the harvest leaves behind, one for every few plants: sheaves of a cut crop, heaps of a lifted one.
    const every = Math.max(1, Math.round(pos.length / 260));
    sheafIdx = byOrder.filter((_, k) => k % every === Math.floor(every / 2));
    const lifted = LIFTED.has(lk);
    plantMats[lifted ? `heap_${lk}` : 'sheaf'] ??= new THREE.MeshStandardMaterial({ color: lifted ? HEAP[lk] : (lk === 'flower' ? 0xb08a4a : 0xd9b45a), roughness: lifted ? 0.45 : 0.85, flatShading: !lifted, side: THREE.DoubleSide });
    sheaves = new THREE.InstancedMesh(lifted ? heapGeometry() : sheafGeometry(), plantMats[lifted ? `heap_${lk}` : 'sheaf'], Math.max(1, sheafIdx.length));
    sheaves.castShadow = true; sheaves.receiveShadow = true; sheaves.visible = false;
    root.add(sheaves);
    applyStage();
  }
  // The harvest's moving parts: the reaper at the cutting front and chaff (or dust) thrown up behind it.
  const reaper = makeReaper(); reaper.visible = false; root.add(reaper);
  let reaperTo = null, reaperHeading = 0;
  const CHAFF_N = reduced ? 0 : 220;
  const chaffPos = new Float32Array(Math.max(1, CHAFF_N) * 3), chaffVel = new Float32Array(Math.max(1, CHAFF_N) * 3), chaffLife = new Float32Array(Math.max(1, CHAFF_N));
  const chaffG = new THREE.BufferGeometry(); chaffG.setAttribute('position', new THREE.BufferAttribute(chaffPos, 3));
  const chaffM = new THREE.PointsMaterial({ color: 0xe8c76a, size: Math.max(0.05, span * 0.006), transparent: true, opacity: 0.85, depthWrite: false });
  const chaff = new THREE.Points(chaffG, chaffM); chaff.frustumCulled = false; chaff.visible = false; root.add(chaff);
  disposables.push(chaffG, chaffM);
  function stepHarvest(dt) {
    if (!reaper.visible || !reaperTo) { chaff.visible = false; return; }
    const k = Math.min(1, dt * 6);
    reaper.position.lerp(reaperTo, k);
    let dh = reaperHeading - reaper.rotation.y; dh = Math.atan2(Math.sin(dh), Math.cos(dh));
    reaper.rotation.y += dh * Math.min(1, dt * 5);
    reaper.userData.reel.rotation.z -= dt * 6;
    reaper.position.y = Math.abs(Math.sin(performance.now() / 90)) * 0.015 * plantScale; // engine judder
    if (!CHAFF_N) return;
    chaff.visible = true;
    const fx = reaper.position.x + Math.cos(-reaper.rotation.y) * 0.45 * reaper.scale.x, fz = reaper.position.z + Math.sin(-reaper.rotation.y) * 0.45 * reaper.scale.x;
    for (let i = 0; i < CHAFF_N; i++) {
      chaffLife[i] -= dt;
      if (chaffLife[i] <= 0) {
        chaffLife[i] = 0.6 + Math.random() * 0.9;
        chaffPos[i * 3] = fx + (Math.random() - 0.5) * 0.9 * reaper.scale.x; chaffPos[i * 3 + 1] = 0.3 * reaper.scale.x; chaffPos[i * 3 + 2] = fz + (Math.random() - 0.5) * 0.9 * reaper.scale.x;
        chaffVel[i * 3] = (Math.random() - 0.5) * 0.8 * reaper.scale.x; chaffVel[i * 3 + 1] = (0.6 + Math.random()) * reaper.scale.x; chaffVel[i * 3 + 2] = (Math.random() - 0.5) * 0.8 * reaper.scale.x;
      }
      chaffVel[i * 3 + 1] -= dt * 1.6 * reaper.scale.x;
      chaffPos[i * 3] += chaffVel[i * 3] * dt; chaffPos[i * 3 + 1] = Math.max(0.02, chaffPos[i * 3 + 1] + chaffVel[i * 3 + 1] * dt); chaffPos[i * 3 + 2] += chaffVel[i * 3 + 2] * dt;
    }
    chaffG.attributes.position.needsUpdate = true;
  }
  const earGreen = new THREE.Color(0x9bbf4a), earGold = new THREE.Color(0xe0b648);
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
    if (ears) ears.visible = showPlants && !stubbleOnly && (s.head ?? 0) > 0.02;
    const cut = stubbleOnly ? 1 : (s.cut ?? 0), lifted = LIFTED.has(look);
    if (fruits) fruits.visible = showPlants && !stubbleOnly && (s.fruit ?? 0) > 0.02;
    // Sheaves stay with the stubble; heaps are carried home once the land is bare again.
    if (sheaves) sheaves.visible = showPlants && cut > 0 && !(stubbleOnly && lifted);
    reaper.visible = !reduced && showPlants && !stubbleOnly && cut > 0 && cut < 1;
    chaffM.color.set(lifted ? 0x9b7a55 : 0xe8c76a);
    if (!showPlants) return;
    const hReal = H_REAL[look] ?? 1;
    const h = (stubbleOnly ? 0.12 : s.canopy) * hReal * plantScale;
    const w = (stubbleOnly ? 1.1 : 0.8 + 0.9 * s.canopy) * plantScale;
    positions.forEach(([x, z], i) => {
      const j = ((i * 2654435761) % 1000) / 1000; // stable jitter per plant
      if (!stubbleOnly && cut > 0 && order[i] < cut) {
        // Already harvested: a cut crop leaves short straw stubble, a lifted one leaves bare soil.
        dummy.position.set(x, 0, -z); dummy.rotation.set(0, j * 6.28, 0);
        if (lifted) dummy.scale.setScalar(1e-4); else dummy.scale.set(w * 0.9, 0.12 * hReal * plantScale, w * 0.9);
        dummy.updateMatrix(); plants.setMatrixAt(i, dummy.matrix);
        plants.setColorAt(i, col.copy(straw).offsetHSL(0, 0, (j - 0.5) * 0.08));
        dummy.scale.setScalar(1e-4); dummy.updateMatrix();
        if (ears) for (let k = 0; k < 3; k++) ears.setMatrixAt(i * 3 + k, dummy.matrix);
        if (flowers) flowers.setMatrixAt(i, dummy.matrix);
        if (fruits) for (let k = 0; k < fruits.userData.per; k++) fruits.setMatrixAt(i * fruits.userData.per + k, dummy.matrix);
        return;
      }
      dummy.position.set(x, 0, -z);
      dummy.rotation.set(0, j * Math.PI * 2, 0);
      dummy.scale.set(w * (0.85 + 0.3 * j), h * (0.85 + 0.3 * ((j * 7) % 1)), w * (0.85 + 0.3 * j));
      dummy.updateMatrix();
      plants.setMatrixAt(i, dummy.matrix);
      // Leaves: grain crops yellow but stay greener than their ears; tomato leaves stay green (the fruit ripens, not
      // the plant); pulses dry off to straw at maturity; the rest follow `ripe`.
      const leafRipe = look === 'rice' || look === 'grain' ? 0.6 : look === 'tomato' ? 0.12 : look === 'pulse' ? 0.75 : 1;
      col.copy(young).lerp(green, Math.min(1, s.canopy * 1.3)).lerp(look === 'pulse' ? straw : gold, leafRipe * s.ripe);
      if (stubbleOnly) col.copy(straw);
      col.offsetHSL(0, 0, (j - 0.5) * 0.06);
      plants.setColorAt(i, col);
      if (ears && ears.visible) {
        const head = s.head ?? 0, droop = 0.25 + 1.1 * s.ripe; // radians: upright at heading, bowed when ripe
        for (let k = 0; k < 3; k++) {
          const a = j * 6.28 + k * 2.1;
          dummy.position.set(x + Math.cos(a) * 0.04 * w, h * (0.72 + 0.08 * k) * (0.6 + 0.4 * head), -z + Math.sin(a) * 0.04 * w);
          dummy.rotation.set(0, a, 0); dummy.rotateX(droop * (0.8 + 0.2 * k));
          dummy.scale.setScalar(h * 0.55 * head + 1e-3);
          dummy.updateMatrix();
          ears.setMatrixAt(i * 3 + k, dummy.matrix);
          col.copy(earGreen).lerp(earGold, s.ripe).offsetHSL(0, 0, (j - 0.5) * 0.05);
          ears.setColorAt(i * 3 + k, col);
        }
      }
      if (fruits && fruits.visible) {
        const per = fruits.userData.per, f = s.fruit ?? 0;
        for (let k = 0; k < per; k++) {
          const a = j * 6.28 + k * (6.28 / per), r = (look === 'tomato' ? 0.13 : 0.16) * w;
          dummy.position.set(x + Math.cos(a) * r, h * (look === 'tomato' ? 0.25 + 0.14 * k : 0.45 + 0.08 * (k % 3)), -z + Math.sin(a) * r);
          dummy.rotation.set(look === 'pulse' ? 0.6 : 0, a, look === 'pulse' ? 0.5 : 0);
          dummy.scale.setScalar(plantScale * f * (0.8 + 0.4 * ((j * (k + 3)) % 1)));
          dummy.updateMatrix(); fruits.setMatrixAt(i * per + k, dummy.matrix);
          if (look === 'tomato') col.setHSL(0.27 - 0.27 * Math.min(1, s.ripe * (0.7 + 0.6 * ((j * (k + 1) * 3) % 1))), 0.75, 0.42);
          else col.copy(young).lerp(new THREE.Color(0x8a6a3c), s.ripe);
          fruits.setColorAt(i * per + k, col);
        }
      }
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
    if (ears) { ears.instanceMatrix.needsUpdate = true; if (ears.instanceColor) ears.instanceColor.needsUpdate = true; }
    if (fruits) { fruits.instanceMatrix.needsUpdate = true; if (fruits.instanceColor) fruits.instanceColor.needsUpdate = true; }
    if (sheaves && sheaves.visible) {
      // A sheaf (or heap) appears a moment after its plants are cut, standing a little askew.
      sheafIdx.forEach((pi, k) => {
        const [x, z] = positions[pi], j = ((pi * 2654435761) % 1000) / 1000;
        const showK = stubbleOnly ? 1 : Math.max(0, Math.min(1, (cut - order[pi] - 0.015) / 0.03));
        dummy.position.set(x + (j - 0.5) * 0.3 * plantScale, 0, -z + (j - 0.5) * 0.3 * plantScale);
        dummy.rotation.set((j - 0.5) * 0.25, j * 6.28, (j - 0.5) * 0.2);
        dummy.scale.setScalar(Math.max(1e-4, plantScale * (lifted ? 1.2 : 1.1) * showK * (0.85 + 0.3 * j)));
        dummy.updateMatrix(); sheaves.setMatrixAt(k, dummy.matrix);
      });
      sheaves.instanceMatrix.needsUpdate = true;
    }
    if (reaper.visible && byOrder.length) {
      // The reaper sits at the cutting front, heading the way the cut is moving.
      const n = byOrder.length, a = byOrder[Math.min(n - 1, Math.floor(cut * n))], b = byOrder[Math.min(n - 1, Math.floor(cut * n) + Math.max(1, Math.round(n / 80)))];
      const [ax, az] = positions[a], [bx2, bz] = positions[b];
      reaperTo = new THREE.Vector3(ax, 0, -az);
      if (bx2 !== ax || bz !== az) reaperHeading = -Math.atan2(-bz + az, bx2 - ax);
      reaper.scale.setScalar(Math.max(1, plantScale * 0.9));
      if (reaper.position.lengthSq() === 0 || reaper.position.distanceTo(reaperTo) > span * 0.4) { reaper.position.copy(reaperTo); reaper.rotation.y = reaperHeading; }
    }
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
  // Season: only the month's usual rain now (cloud and falling rain); the light itself comes from setSun.
  function setSeason(month, rainK01 = 0) { // eslint-disable-line no-unused-vars
    rainK = rainK01; cloud = rainK01;
  }

  // The real sun (engine/field3d.js sunPosition): direction from altitude/azimuth (x east, -z north, y up), with the
  // sky, light colour and strength following how high it is. Below the horizon: dusk, then a moonlit night.
  const sky = { night: new THREE.Color(0x1d2b45), dusk: new THREE.Color(0xf0c49a), day: new THREE.Color(0xdde9f2) };
  let cloud = 0;
  function setSun({ altitude, azimuth }) {
    const alt = Math.max(altitude, 2) * Math.PI / 180, az = azimuth * Math.PI / 180, r = span * 2;
    sun.position.set(Math.sin(az) * Math.cos(alt) * r, Math.sin(alt) * r, -Math.cos(az) * Math.cos(alt) * r);
    disc.position.copy(sun.position).multiplyScalar(2.2); disc.visible = altitude > -1;
    sc.far = span * 6; sc.updateProjectionMatrix();
    const day = THREE.MathUtils.smoothstep(altitude, -6, 20), low = 1 - THREE.MathUtils.smoothstep(altitude, 0, 25);
    sun.intensity = (2.4 - 1.0 * cloud) * THREE.MathUtils.smoothstep(altitude, -2, 12);
    sun.color.setHSL(0.09 - 0.04 * low, 0.75 * low + 0.25, 0.8 + 0.12 * (1 - low));
    hemi.intensity = 0.25 + 0.95 * day;
    const bg = sky.night.clone().lerp(sky.dusk, THREE.MathUtils.smoothstep(altitude, -8, 0)).lerp(sky.day, THREE.MathUtils.smoothstep(altitude, 3, 22));
    bg.lerp(new THREE.Color(0xb9c2c9), 0.5 * cloud * day);
    scene.background.copy(bg); scene.fog.color.copy(bg);
    discM.color.setHSL(0.12 - 0.06 * low, 1, 0.82 - 0.12 * low);
    renderer.toneMappingExposure = 0.75 + 0.3 * day;
  }

  // Camera views.
  const target = new THREE.Vector3(0, blockBottom * 0.25, 0);
  const views = {
    '3d': () => new THREE.Vector3(span * 0.95, span * 0.78, span * 1.05),
    top: () => new THREE.Vector3(0.001, span * 1.9, 0.001),
    // Standing on the bund at the south-east corner, eyes 1.6 m up (times the plant drawing scale, so the crop is
    // the right height against you), looking across the field.
    eye: () => { const c = field.ring.reduce((a, p) => (p[0] - p[1] > a[0] - a[1] ? p : a)); const d = norm(c); return new THREE.Vector3(c[0] + d[0] * 0.6, 1.6 * Math.max(1, plantScale), -(c[1] + d[1] * 0.6)); },
  };
  let view = '3d';
  let fly = null; // { from, to, t0, ms }
  function flyTo(pos, ms = 900) { fly = { from: camera.position.clone(), to: pos, t0: performance.now(), ms: reduced ? 1 : ms }; }
  function setView(v) {
    view = v; controls.autoRotate = false; idleAt = v === '3d' ? performance.now() : Infinity;
    const eye = v === 'eye';
    controls.minDistance = eye ? 0.3 : span * 0.5;
    controls.maxPolarAngle = eye ? Math.PI * 0.58 : Math.PI * 0.47;
    fly = { from: camera.position.clone(), to: views[v](), t0: performance.now(), ms: reduced ? 1 : 1100, target: eye ? new THREE.Vector3(0, 0.9 * Math.max(1, plantScale), 0) : target.clone(), fromT: controls.target.clone() };
  }
  function zoom(dir) { const c = controls.target.clone(), d = camera.position.clone().sub(c); flyTo(c.add(d.multiplyScalar(dir > 0 ? 0.8 : 1.25)), 400); }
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
        if (fly.target) controls.target.lerpVectors(fly.fromT, fly.target, e);
        if (k >= 1) fly = null;
      }
      if (!reduced && view === '3d' && !controls.autoRotate && now - idleAt > 7000) controls.autoRotate = true;
      waterM.color.setHSL(0.56, 0.42, 0.6 + Math.sin(t * 1.4) * 0.02);
      stepRain(Math.min(0.05, (now - (lastNow || now)) / 1000)); stepHarvest(Math.min(0.05, (now - (lastNow || now)) / 1000)); lastNow = now;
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
    setSeason, setSun,
    destroy() {
      running = false;
      renderer.setAnimationLoop(null);
      io.disconnect(); ro.disconnect(); controls.dispose();
      clearPlants();
      Object.values(plantMats).forEach((m) => m.dispose());
      disposables.forEach((d) => d.dispose());
      discG.dispose(); discM.dispose();
      reaper.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); reaper.userData.mats.forEach((m) => m.dispose());
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
