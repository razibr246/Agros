// The stage both 3D maps share (the national exchange, scene.js, and one truck's trip, tripScene.js): the real ground from
// satellite pictures, the light of the sun where it stands over Bangladesh at a given hour, trucks, wayside trees, houses
// and the road, all drawn by three.js inside MapLibre's own picture. No React here.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { sunPosition } from '../../engine/field3d.js';
import { turn } from '../../engine/roadTrack.js';
import { Crowd, boards, lightPool, glowPicture } from './models.js';
import { createTown } from './town.js';
import { BASE, BOX } from './ground.js';

export * from './ground.js';

export const HOUR = 3600_000, DAY = 24 * HOUR, RAD = Math.PI / 180, CIRC = 2 * Math.PI * 6371008.8;
export const SACK_TINT = { potato: '#ffffff', mustard: '#ffe7a6', boro: '#fff0c8' };
export const WHEELS = [[2.45, 0.98], [2.45, -0.98], [-2.35, 0.76], [-2.35, 1.06], [-2.35, -0.76], [-2.35, -1.06]];

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, k) => a + (b - a) * k;
export const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
export const steps = (z, table) => { for (let i = 1; i < table.length; i++) if (z <= table[i][0]) return lerp(table[i - 1][1], table[i][1], clamp((z - table[i - 1][0]) / (table[i][0] - table[i - 1][0]))); return table[table.length - 1][1]; };
export const mercX = (lon) => (lon + 180) / 360, mercY = (lat) => 0.5 - Math.asinh(Math.tan(lat * RAD)) / (2 * Math.PI);
export const latOf = (y) => Math.atan(Math.sinh((0.5 - y) * 2 * Math.PI)) / RAD;
export const mpp = (z, lat) => (CIRC * Math.cos(lat * RAD)) / (512 * 2 ** z);
export const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
export const mix = (a, b, k) => `#${new THREE.Color(a).lerp(new THREE.Color(b), clamp(k)).getHexString()}`;
export const fc = (features) => ({ type: 'FeatureCollection', features });
export const line = (pts) => ({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: pts.map(([la, lo]) => [lo, la]) } });
/** Pixels a drawn metre takes on screen; never smaller than life. */
export const truckPx = (z) => steps(z, [[5, 2.6], [7, 3.6], [10, 5], [14, 8], [18, 15.5]]);

export function createStage({ map, el, parts, mats, coarse, trucks, trees }) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(); camera.matrixAutoUpdate = false; camera.matrixWorldAutoUpdate = false;
  const sun = new THREE.DirectionalLight(0xffffff, 3), sky = new THREE.HemisphereLight(0xbcd7ff, 0x6b6a45, 1); scene.add(sun, sun.target, sky);
  sun.castShadow = true; sun.shadow.mapSize.setScalar(coarse ? 1024 : 2048); sun.shadow.radius = 3;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.4, transparent: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, depthTest: false, depthWrite: false })); floor.receiveShadow = true; floor.renderOrder = -5; floor.frustumCulled = false; scene.add(floor);
  const crowd = (p, n, o) => { const c = new Crowd(p, n, o); scene.add(c.group); return c; };
  const truck = crowd(parts.truck, trucks), wheel = crowd(parts.wheel, trucks * WHEELS.length), board = crowd(boards(getComputedStyle(document.body).fontFamily), trucks, { shadow: false });
  const sacksOn = crowd(parts.load_sacks, trucks, { tint: true }), cratesOn = crowd(parts.load_crates, trucks), tree = crowd(parts.tree, trees), room = coarse ? Math.min(260, trees) : trees;
  const pool = crowd([lightPool()], trucks, { shadow: false }); pool.group.renderOrder = 4;
  const glowGeo = new THREE.BufferGeometry(); glowGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(trucks * 3), 3).setUsage(THREE.DynamicDrawUsage));
  const glow = new THREE.Points(glowGeo, new THREE.PointsMaterial({ map: glowPicture(), size: 20, sizeAttenuation: false, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); glow.frustumCulled = false; scene.add(glow);
  mats.lamp.emissive = new THREE.Color('#ffe2a6'); mats.tail.emissive = new THREE.Color('#ff1a08'); mats.lamp.emissiveIntensity = 0; mats.tail.emissiveIntensity = 0.1;
  const town = createTown({ map, scene, most: coarse ? 2500 : 9000 });

  const origin = { x: 0.75, y: 0.43, lat: 23.7, k: 1 }, wx = (x) => (x - origin.x) * origin.k, wz = (y) => (y - origin.y) * origin.k;
  const M = new THREE.Matrix4(), W = new THREE.Matrix4(), I = new THREE.Matrix4(), A = new THREE.Matrix4(), B = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P3 = new THREE.Vector3(), V = new THREE.Vector3(), C4 = new THREE.Vector4(), tint = new THREE.Color();
  const L = { night: -1, warm: -1, alt: undefined, az: undefined };

  let n = 0, w = 0, s = 0, q = 0;
  const fleet = {
    get full() { return n >= trucks; },
    start() { n = w = s = q = 0; },
    /** One truck: scene place, heading, size (ts), metres driven (its wheels turn by them), its load. */
    put({ X, Z, head, ts, m, live = false, crop, left = 0, empty = false }) {
      const rock = live ? Math.sin(m / 3.1) * 0.006 + Math.sin(m / 7.3) * 0.005 : 0, bob = live ? Math.sin(m / 2.3) * 0.012 : 0;
      A.compose(P3.set(X + Math.sin((head - 90) * RAD) * left, 0, Z - Math.cos((head - 90) * RAD) * left), Q.setFromEuler(E.set(0, (90 - head) * RAD, 0, 'YXZ')), V.setScalar(ts));
      B.compose(P3.set(0, bob, 0), Q.setFromEuler(E.set(rock, 0, rock * 0.8)), V.setScalar(1)).premultiply(A);
      truck.at(n, B); board.at(n, B); pool.at(n, A);
      if (!empty) { if (crop === 'tomato') cratesOn.at(q++, B); else { sacksOn.color(s, tint.set(SACK_TINT[crop] ?? '#ffffff')); sacksOn.at(s++, B); } }
      const spin = -(m / (0.5 * ts)) % (Math.PI * 2);
      for (const [ax, az] of WHEELS) wheel.at(w++, W.compose(P3.set(ax, 0.5, az), Q.setFromEuler(E.set(0, 0, spin)), V.setScalar(1)).premultiply(A));
      P3.set(3.7, 1.1, 0).applyMatrix4(A); glowGeo.attributes.position.setXYZ(n, P3.x, P3.y, P3.z); n++;
    },
    end(z) {
      truck.count = board.count = n; pool.count = L.night > 0.15 && z > 9 ? n : 0; wheel.count = w; sacksOn.count = s; cratesOn.count = q; glowGeo.setDrawRange(0, n); glowGeo.attributes.position.needsUpdate = true;
      glow.visible = L.night > 0.15 && z < 13; glow.material.size = 20 * (window.devicePixelRatio > 1 ? 2 : 1); glow.material.opacity = L.night;
    },
  };

  // --- trees along the followed truck's road (drawn for scale; not a survey of real trees) -------------------------------------
  const grove = new Map(); let groveOf = -1;
  function growTrees(tr, m, scale, key, t, flying) {
    if (groveOf !== key) { grove.clear(); groveOf = key; }
    const gap = 21 * scale, k0 = Math.floor((m - 260 * scale) / gap), k1 = Math.ceil((m + 620 * scale) / gap); let asked = 0;
    for (const k of grove.keys()) { const c = Math.floor(k / 2); if (c < k0 || c > k1) grove.delete(k); }
    for (let c = Math.max(0, k0); c <= Math.min(k1, tr.len / gap); c++) for (const side of [0, 1]) {
      const id = c * 2 + side; let g = grove.get(id);
      if (!g) {
        const r = hash(id + (Number(key) || 7) * 31), at = (c + 0.7 * hash(id * 3.3)) * gap; if (r < 0.24) { grove.set(id, { no: true }); continue; }
        const p = tr.at(at), h = (tr.heading(at) + (side ? 90 : -90)) * RAD, off = (8.5 + 13 * hash(id * 7.7) ** 2) * Math.max(1, scale * 0.8), kx = CIRC * Math.cos(p[0] * RAD);
        g = { x: mercX(p[1]) + (Math.sin(h) * off) / kx, y: mercY(p[0]) - (Math.cos(h) * off) / kx, yaw: r * 40, s: 0.62 + 0.6 * hash(id * 1.9), born: 0, seen: false }; grove.set(id, g);
      }
      if (g.no || g.seen || asked > 10 || flying) continue; // looked up only once the close tiles are in
      const q = map.project([g.x * 360 - 180, latOf(g.y)]);
      if (q.x < 0 || q.y < 0 || q.x > el.clientWidth || q.y > el.clientHeight || !map.getLayer('water')) continue;
      asked++; if (town.covers(g.x, g.y) || map.queryRenderedFeatures([q.x, q.y], { layers: ['water'] }).length) g.no = true; else { g.seen = true; g.born = t; }
    }
  }

  /** Houses, the road's surface and trees about the picture's centre `c`; with a `track`, beside the truck `m` metres on. */
  function wayside({ z, c, t, ts, key, track, m, still: flying }) {
    const mx = mercX(c.lng), my = mercY(c.lat), sc = Math.max(1, ts * 0.72); let g = 0, placed = 0;
    town.update({ z, k: origin.k, t, x: mx, y: my, wx, wz, follow: track && { track, m }, wide: Math.max(1, Math.round((ts / 1.4) * 4) / 4) });
    if (z > 14.5) {
      if (track) { growTrees(track, m, sc, key, t, flying); for (const v of grove.values()) if (!v.no && v.seen && g < room) tree.stand(g++, wx(v.x), 0, wz(v.y), v.yaw, sc * v.s * (0.2 + 0.8 * smooth(0, 0.7, t - v.born))); }
      g += town.trees((X, Z, yaw, size) => tree.stand(g + placed++, X, 0, Z, yaw, size), room - g, { x: mx, y: my, k: origin.k, wx, wz, t });
    }
    tree.count = g;
    const U = town.uniforms; U.uCut.value = track && z > 16.5 ? 5.5 * ts : 0; if (track) { const p = track.at(m); U.uAim.value.set(wx(mercX(p[1])), 1.8 * ts, wz(mercY(p[0]))); }
  }

  // --- light: the sun where it stands over Bangladesh at the replay's hour ----------------------------------------------------
  function light({ px, steady, clock, wide }) {
    let { altitude: alt, azimuth: az } = steady ? { altitude: 38, azimuth: 222 } : sunPosition(23.8, 90.4, clock);
    L.alt = lerp(L.alt ?? alt, alt, steady ? 0.05 : 1); alt = L.alt; L.az = L.az === undefined ? az : L.az + turn(L.az, az) * (steady ? 0.05 : 1); az = L.az;
    const day = smooth(-7, 9, alt), gold = smooth(-7, 2, alt) * (1 - smooth(9, 26, alt)), up = Math.max(16, alt > -3 ? alt : 48) * RAD, dir = (alt > -3 ? az : 215) * RAD;
    const r = clamp(px * Math.max(el.clientWidth, el.clientHeight) * 0.72, wide ? 170 : 90, 9e5);
    V.set(Math.sin(dir) * Math.cos(up), Math.sin(up), -Math.cos(dir) * Math.cos(up)); const c = map.getCenter(), cx = wx(mercX(c.lng)), cz = wz(mercY(c.lat));
    sun.target.position.set(cx, 0, cz); sun.position.copy(V).multiplyScalar(r * 3).add(sun.target.position);
    const sc = sun.shadow.camera; sc.left = sc.bottom = -r; sc.right = sc.top = r; sc.near = r * 0.4; sc.far = r * 6; sc.updateProjectionMatrix(); sun.shadow.normalBias = (r / sun.shadow.mapSize.x) * 2.2; sun.shadow.bias = -0.0006;
    floor.position.set(cx, 0, cz); floor.scale.setScalar(r * 2.6); floor.material.opacity = lerp(0.22, 0.46, day);
    sun.color.set(day < 0.35 && alt < -3 ? '#8fb0ff' : mix('#fff3df', '#ffa65c', gold)); sun.intensity = lerp(1.05, 3.1, day); sky.intensity = lerp(0.85, 1.15, day);
    sky.color.set(mix(mix('#334a7a', '#c4dcff', day), '#ffc9a0', gold * 0.5)); sky.groundColor.set(mix('#0d1420', '#77764f', day)); scene.environmentIntensity = lerp(0.12, 0.55, day);
    const night = Math.round((1 - day) * 60) / 60, warm = Math.round(gold * 24) / 24;
    if (night === L.night && warm === L.warm) return; L.night = night; L.warm = warm;
    for (const id of ['ground', 'esri']) { map.setPaintProperty(id, 'raster-brightness-max', lerp(1, 0.58, night)); map.setPaintProperty(id, 'raster-saturation', lerp(id === 'ground' ? 0.3 : 0.12, -0.35, night) + warm * 0.12); map.setPaintProperty(id, 'raster-contrast', id === 'ground' ? 0.16 : 0.06); }
    map.setPaintProperty('bg', 'background-color', mix('#16304a', '#050b16', night)); map.setPaintProperty('water', 'fill-color', mix(mix('#2d6377', '#0b1a2c', night), '#c98a55', warm * 0.5 * (1 - night)));
    map.setPaintProperty('night', 'raster-opacity', ['interpolate', ['linear'], ['zoom'], 8, night, 12, night * 0.35, 14, 0]); map.setPaintProperty('roads', 'line-color', mix('#ffe3a1', '#ffb968', night));
    map.setLight({ anchor: 'map', color: mix(mix('#ffffff', '#ffb878', warm), '#5f78b8', night), intensity: lerp(0.45, 0.2, night), position: [1.3, (az + 0) % 360, clamp(90 - alt, 20, 75)] });
    map.setSky({ 'sky-color': mix(mix('#5f9fd8', '#7f8fbf', warm), '#050a18', night), 'horizon-color': mix(mix('#dbe9f2', '#ffc188', warm), '#16243f', night), 'fog-color': mix(mix('#d5e2e4', '#f3c79d', warm), '#0c1628', night), 'fog-ground-blend': 0.62, 'horizon-fog-blend': 0.7, 'sky-horizon-blend': 0.75, 'atmosphere-blend': 0 });
    town.uniforms.uNight.value = night; mats.lamp.emissiveIntensity = night * 3; mats.tail.emissiveIntensity = 0.1 + night * 2.2; pool.meshes[0].material.opacity = night * 0.95;
  }

  // --- drawn inside the map's own picture, with its camera ------------------------------------------------------------------------
  let renderer;
  const layer = (gone) => ({
    id: 'exchange', type: 'custom', renderingMode: '3d',
    onAdd(m, gl) {
      renderer = new THREE.WebGLRenderer({ canvas: m.getCanvas(), context: gl, antialias: true }); renderer.autoClear = false; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
      renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.98;
      const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose(); renderer.resetState();
    },
    render(gl, args) {
      if (gone()) return; const k = 1 / origin.k;
      M.fromArray(args.defaultProjectionData.mainMatrix); W.set(k, 0, 0, origin.x, 0, 0, k, origin.y, 0, k, 0, 0, 0, 0, 0, 1); M.multiply(W);
      I.copy(M).invert(); C4.set(0, 0, 1, 0).applyMatrix4(I); V.set(C4.x / C4.w, C4.y / C4.w, C4.z / C4.w); // where the map's camera stands
      camera.matrixWorld.makeTranslation(V.x, V.y, V.z); camera.matrixWorldInverse.makeTranslation(-V.x, -V.y, -V.z); camera.projectionMatrix.copy(M).multiply(camera.matrixWorld); camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert(); town.uniforms.uEye.value.copy(V);
      renderer.resetState(); renderer.setViewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight); renderer.render(scene, camera); renderer.resetState();
    },
  });

  return {
    scene, origin, wx, wz, crowd, fleet, town, wayside, light, layer, get night() { return L.night; },
    /** The scene's own zero, kept near the camera so metres stay exact. */
    center([lon, lat]) { origin.x = mercX(lon); origin.y = mercY(lat); origin.lat = lat; origin.k = CIRC * Math.cos(lat * RAD); },
    dispose() {
      town.dispose(); scene.traverse((o) => { o.geometry?.dispose(); for (const m of [o.material].flat()) if (m) { m.map?.dispose(); m.dispose(); } }); scene.environment?.dispose(); renderer?.dispose();
    },
  };
}
