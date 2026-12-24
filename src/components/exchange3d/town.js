// The buildings and the road one passes on a ride. Outlines, places and the road's line are OpenStreetMap's; walls, roofs,
// windows and paint are drawn (engine/townShape.js), as is the road's surface. Houses are built a few at a time.
import * as THREE from 'three';
import { addHouse, tidy, yardTrees } from '../../engine/townShape.js';

const CELLS = 2 ** 16, NEAR = 1000, FAR = 1700;
const triangulate = (r) => THREE.ShapeUtils.triangulateShape(r.map((p) => new THREE.Vector2(p[0], p[1])), []);
const NOISE = `
float hash2(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x), mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), f.x), f.y); }
float band(float a, float b, float x, float w) { return smoothstep(a - w, a + w, x) * (1.0 - smoothstep(b - w, b + w, x)); }`;

function houseMaterial(u) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.7 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 look; varying vec4 vLook; varying vec3 vAt;').replace('#include <project_vertex>', '#include <project_vertex>\nvLook = look; vAt = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec4 vLook; varying vec3 vAt; uniform float uNight; uniform vec3 uEye; uniform vec3 uAim; uniform float uCut;${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (uCut > 0.0) { // a house between the eye and the truck opens like a screen, so the truck is never lost
          vec3 way = uAim - uEye; float t = clamp(dot(vAt - uEye, way) / dot(way, way), 0.0, 1.0), d = distance(vAt, uEye + way * t);
          if (t < 0.97 && vAt.y > 0.3) { float keep = smoothstep(uCut * 0.55, uCut, d); if (keep < fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard; }
        }
        float kind = vLook.z, storeys = floor(vLook.w), own = fract(vLook.w); vec2 uv = vLook.xy, fw = fwidth(uv) + 1e-4; vec3 lampLight = vec3(0.0);
        float worn = noise2(vAt.xz * 0.7 + vAt.y * vec2(0.9, 0.4) + own * 90.0), fine = noise2(vAt.xz * 5.0 + vAt.y * vec2(4.1, 6.3));
        if (kind < 1.5) { // a wall: bays along, storeys up
          bool tin = kind > 0.5; vec2 cell = floor(uv), f = fract(uv); float inside = step(uv.y, storeys) * step(0.0, uv.y), id = hash2(cell + floor(own * 997.0));
          float soft = clamp(1.0 - max(fw.x, fw.y) * 1.6, 0.0, 1.0); vec2 lo = tin ? vec2(0.38, 0.4) : vec2(0.27, 0.34), hi = tin ? vec2(0.62, 0.74) : vec2(0.73, 0.8);
          bool door = cell.y < 0.5 && id > (tin ? 0.62 : 0.74); if (door) { lo = vec2(0.34, 0.0); hi = vec2(tin ? 0.62 : 0.66, 0.78); }
          float hole = band(lo.x, hi.x, f.x, fw.x) * band(lo.y, hi.y, f.y, fw.y) * inside, frame = band(lo.x - 0.035, hi.x + 0.035, f.x, fw.x) * band(lo.y - 0.03, hi.y + 0.05, f.y, fw.y) * inside - hole;
          float shade = band(lo.x - 0.09, hi.x + 0.09, f.x, fw.x) * band(hi.y + 0.04, hi.y + 0.085, f.y, fw.y) * inside * (tin ? 0.0 : 1.0), under = band(lo.x - 0.09, hi.x + 0.09, f.x, fw.x) * band(hi.y - 0.1, hi.y + 0.04, f.y, fw.y) * inside;
          vec3 wall = diffuseColor.rgb * mix(0.8, 1.08, worn) * mix(0.94, 1.04, fine);
          if (tin) wall *= 0.9 + 0.1 * sin(uv.x * 120.0) * clamp(1.0 - fw.x * 40.0, 0.0, 1.0);
          else { wall = mix(wall, wall * 1.14, band(0.955, 1.0, f.y, fw.y) * soft); wall *= mix(1.0, 0.72, smoothstep(0.55, 0.95, noise2(vec2(uv.x * 3.0 + own * 50.0, uv.y * 0.35))) * 0.8); } // rain has run down it
          wall *= mix(0.62, 1.0, smoothstep(0.0, 0.7, vAt.y)); // splashed mud, and less sky, at the foot
          float bars = tin || door ? 0.0 : (1.0 - band(0.06, 0.94, fract(f.x * 14.0), fw.x * 14.0)) * clamp(1.0 - fw.x * 12.0, 0.0, 1.0);
          vec3 pane = door ? mix(vec3(0.16, 0.085, 0.04), vec3(0.07, 0.16, 0.13), step(0.5, fract(id * 7.0))) : mix(vec3(0.025, 0.035, 0.045), vec3(0.09, 0.12, 0.14), f.y);
          pane = mix(pane, vec3(0.2, 0.19, 0.17), bars * 0.7); float dim = 0.55 + 0.45 * soft;
          diffuseColor.rgb = mix(mix(wall * (1.0 - 0.28 * under * soft), wall * 1.25, max(shade, frame) * 0.7 * soft), pane, hole * dim);
          float on = step(fract(id * 13.7), tin ? 0.5 : 0.42) * (door ? 0.35 : 1.0); vec3 tone = mix(vec3(1.0, 0.56, 0.2), vec3(0.85, 0.95, 1.0), step(0.72, fract(id * 31.0)));
          lampLight = tone * hole * on * uNight * (0.75 + 0.5 * f.y) * (1.0 - bars * 0.6) * 1.15;
        } else if (kind < 2.5) { // corrugated tin, in sheets, rusting
          float rib = sin(uv.x * 41.9) * clamp(1.0 - fw.x * 9.0, 0.0, 1.0), sheet = 1.0 - band(0.02, 0.98, fract(uv.x / 0.82), fw.x), lap = 1.0 - band(0.015, 1.0, fract(uv.y / 2.3 + 0.1), fw.y);
          float rust = smoothstep(0.42, 0.78, noise2(uv * vec2(0.9, 0.35) + own * 70.0) * 0.7 + 0.3 * noise2(uv * vec2(6.0, 0.8) + own * 31.0) + (own - 0.5) * 0.22);
          diffuseColor.rgb = mix(diffuseColor.rgb * (0.92 + 0.14 * hash2(vec2(floor(uv.x / 0.82), own * 60.0))), vec3(0.25, 0.115, 0.055), rust * 0.75) * (1.0 + 0.16 * rib) * (1.0 - 0.25 * max(sheet, lap) * clamp(1.0 - fw.x * 2.0, 0.0, 1.0));
        } else if (kind < 3.5) diffuseColor.rgb *= mix(0.62, 1.12, noise2(vAt.xz * 0.35 + own * 40.0)) * mix(0.86, 1.06, fine); // a concrete roof, stained where rain stands
        else diffuseColor.rgb *= mix(0.82, 1.06, worn);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif (kind > 1.5 && kind < 2.5) roughnessFactor = 0.5;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += lampLight;');
  };
  return m;
}

function roadMaterial() { // two lanes of worn asphalt, broken white middle line, earth shoulders that fade into the picture
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, metalness: 0, envMapIntensity: 0.5, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 along; attribute float sort; varying vec2 vWay; varying float vFar; varying float vSort;').replace('#include <project_vertex>', '#include <project_vertex>\nvWay = along; vSort = sort; vFar = length(position.xz);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vWay; varying float vFar; varying float vSort;${NOISE}`).replace('#include <color_fragment>', `#include <color_fragment>
      float small = clamp(vSort, 0.0, 1.0), soil = clamp(vSort - 1.0, 0.0, 1.0), none = clamp(vSort - 2.0, 0.0, 1.0), x = abs(vWay.x) * mix(1.0, 1.75, small), m = vWay.y; vec2 fw = fwidth(vWay) + 1e-4; float big = noise2(vWay * vec2(0.5, 0.12)), mid = noise2(vWay * vec2(2.2, 1.1)), grit = noise2(vWay * 14.0), ragged = 3.75 + 0.3 * (noise2(vec2(m * 0.7, sign(vWay.x) * 9.0)) - 0.5);
      vec3 tar = vec3(0.105, 0.103, 0.1) * mix(0.75, 1.3, big) * mix(0.9, 1.1, mid) * mix(0.85, 1.15, grit);
      tar *= 1.0 - 0.2 * exp(-pow((x - 1.15) / 0.35, 2.0)) - 0.2 * exp(-pow((x - 2.9) / 0.35, 2.0)); // darker where wheels run
      tar = mix(tar, vec3(0.05), smoothstep(0.74, 0.78, noise2(vWay * vec2(0.55, 0.3) + 40.0)) * 0.6); // patched holes
      float worn = 0.45 + 0.55 * smoothstep(0.25, 0.6, mid), mark = (1.0 - smoothstep(0.06, 0.06 + fw.x, x)) * band(0.0, 3.0, mod(m, 9.0), fw.y) + band(3.42, 3.53, x, fw.x) * 0.8;
      tar = mix(tar, vec3(0.62, 0.61, 0.57), mark * worn * (1.0 - small));
      vec3 earth = mix(vec3(0.26, 0.19, 0.12), vec3(0.36, 0.29, 0.2), mid) * mix(0.85, 1.12, grit); float edge = max(smoothstep(ragged - 0.12, ragged + 0.12, x), soil); earth = mix(earth, vec3(0.15, 0.17, 0.07), soil * (1.0 - smoothstep(0.35, 0.95, x)) * smoothstep(0.3, 0.6, big)); // grass between the ruts of an earth road
      diffuseColor = vec4(mix(tar, earth, edge), (1.0 - smoothstep(4.2, 6.2, x + 1.1 * (big - 0.5))) * (1.0 - smoothstep(1300.0, 2200.0, vFar)) * (1.0 - none));`);
  };
  return m;
}

export function createTown({ map, scene, most = 9000 }) {
  const uniforms = { uNight: { value: 0 }, uEye: { value: new THREE.Vector3() }, uAim: { value: new THREE.Vector3() }, uCut: { value: 0 } }, mat = houseMaterial(uniforms);
  const cells = new Map(), read = new Set(), seen = new Set(); let queue = [], stale = true, looked = -1, drawn = 0;
  const heard = (e) => { if (e.sourceId === 'omt') stale = true; }; map.on('sourcedata', heard);

  function look() { // the building tiles that came since the last look
    const fresh = new Map();
    for (const f of map.querySourceFeatures('omt', { sourceLayer: 'building' })) {
      const t = f.tile ?? { z: f._z, x: f._x, y: f._y }, key = `${t.z}/${t.x}/${t.y}`; if (t.z < 14 || read.has(key)) continue;
      if (!fresh.has(key)) fresh.set(key, t); queue.push([f, t]);
    }
    for (const k of fresh.keys()) read.add(k);
  }
  function sort(f, t) { // into cells of about 560 m, once each: a house on a tile's edge comes with both tiles
    if (f.properties.hide_3d) return; const g = f.geometry, polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
    for (const [ring] of polys) {
      let x = 0, y = 0; const pts = ring.map(([lo, la]) => [(lo + 180) / 360, 0.5 - Math.asinh(Math.tan((la * Math.PI) / 180)) / (2 * Math.PI)]); for (const p of pts) { x += p[0]; y += p[1]; } x /= pts.length; y /= pts.length;
      const n = 2 ** t.z; if (Math.floor(x * n) !== t.x || Math.floor(y * n) !== t.y) continue;
      const id = `${Math.round(x * 4e7)}/${Math.round(y * 4e7)}`; if (seen.has(id)) continue; seen.add(id);
      const cx = Math.floor(x * CELLS), cy = Math.floor(y * CELLS), key = `${cx}/${cy}`; let c = cells.get(key); if (!c) cells.set(key, (c = { x: (cx + 0.5) / CELLS, y: (cy + 0.5) / CELLS, list: [], mesh: null, homes: [], trees: [], made: 0 }));
      c.list.push({ pts, x, y, height: f.properties.render_height ?? 0, base: f.properties.render_min_height ?? 0 });
    }
  }
  function build(c, k, t) {
    drop(c); const out = { pos: [], nor: [], col: [], look: [], idx: [] }, dense = c.list.length > 260;
    for (const b of c.list) {
      const seed = ((b.x * 1e9) % 9973) + ((b.y * 1e9) % 7919), x = (b.x - c.x) * k, z = (b.y - c.y) * k, ring = tidy(b.pts.map((p) => [(p[0] - b.x) * k, (p[1] - b.y) * k])); if (ring.length < 3) continue;
      const h = addHouse(out, ring, { height: b.height, base: b.base, dense, seed, x, z }, triangulate); if (h) c.homes.push({ ...h, seed, x, z });
    }
    c.trees = yardTrees(c.homes); c.made = c.list.length; c.born = t; if (!out.idx.length) return; drawn += c.made;
    const g = new THREE.BufferGeometry(); for (const [name, a, n] of [['position', out.pos, 3], ['normal', out.nor, 3], ['color', out.col, 3], ['look', out.look, 4]]) g.setAttribute(name, new THREE.Float32BufferAttribute(a, n));
    g.setIndex(out.idx); c.mesh = new THREE.Mesh(g, mat); c.mesh.castShadow = c.mesh.receiveShadow = true; scene.add(c.mesh);
  }
  function drop(c) { if (c.mesh) { scene.remove(c.mesh); c.mesh.geometry.dispose(); c.mesh = null; drawn -= c.made; } c.made = 0; c.homes = []; c.trees = []; }

  // the road's surface, laid along the line the truck follows
  const N = 460, STEP = 6, road = new THREE.Mesh(new THREE.BufferGeometry(), roadMaterial()), rp = new Float32Array(N * 6), ra = new Float32Array(N * 4), rs = new Float32Array(N * 2), idx = []; let laid = null;
  for (let i = 0; i < N - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  road.geometry.setAttribute('position', new THREE.BufferAttribute(rp, 3)); road.geometry.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N * 6).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); road.geometry.setAttribute('along', new THREE.BufferAttribute(ra, 2)); road.geometry.setAttribute('sort', new THREE.BufferAttribute(rs, 1)); road.geometry.setIndex(idx);
  road.receiveShadow = false; road.renderOrder = -6; road.frustumCulled = false; road.visible = false; scene.add(road);
  function lay(track, m, k, wide) {
    if (laid && laid.track === track && Math.abs(m - laid.m) < 60 && laid.wide === wide) return;
    const o = track.at(m), ox = (o[1] + 180) / 360, oy = 0.5 - Math.asinh(Math.tan((o[0] * Math.PI) / 180)) / (2 * Math.PI), from = Math.floor(m / STEP) * STEP - 60 * STEP, line = [];
    for (let i = 0; i < N; i++) {
      const at = Math.max(0, Math.min(track.len, from + i * STEP)), p = track.at(at), h = (track.heading(at, 22) * Math.PI) / 180, x = ((p[1] + 180) / 360 - ox) * k, z = (0.5 - Math.asinh(Math.tan((p[0] * Math.PI) / 180)) / (2 * Math.PI) - oy) * k; line.push([x, z]);
      for (const e of [0, 1]) { rs[i * 2 + e] = track.kindAt?.(at) ?? 0; const w = (e ? 1 : -1) * 6.6 * wide, j = (i * 2 + e) * 3; rp[j] = x + Math.cos(h) * w; rp[j + 1] = 0; rp[j + 2] = z + Math.sin(h) * w; ra[(i * 2 + e) * 2] = w / wide; ra[(i * 2 + e) * 2 + 1] = at / wide; }
    }
    road.geometry.attributes.position.needsUpdate = road.geometry.attributes.along.needsUpdate = road.geometry.attributes.sort.needsUpdate = true; laid = { track, m, wide, x: ox, y: oy, line };
  }

  return {
    uniforms, get count() { return drawn; }, get waiting() { return queue.length; },
    /** The middle of the fullest cell built, as [lon, lat]; a check can look there. */
    get fullest() { let b = null; for (const c of cells.values()) if (c.mesh && (!b || c.made > b.made)) b = c; return b && [b.x * 360 - 180, (Math.atan(Math.sinh((0.5 - b.y) * 2 * Math.PI)) * 180) / Math.PI, b.made]; },
    /** One frame: reads new tiles, builds the nearest cells, puts everything where the scene's origin is now. */
    update({ z, k, t, x, y, wx, wz, follow, wide }) {
      const on = z > 14.7;
      if (on && stale && t - looked > 0.4) { stale = false; looked = t; look(); }
      if (queue.length) { const until = performance.now() + 4; let i = 0; while (i < queue.length && performance.now() < until) sort(...queue[i++]); queue = queue.slice(i); }
      let next = null, best = NEAR;
      for (const c of cells.values()) {
        const d = Math.hypot(c.x - x, c.y - y) * k; if (d > FAR || !on) { if (c.mesh) drop(c); continue; }
        if (c.mesh) { const s = k / c.k, up = 1 - (1 - Math.min(1, (t - c.born) / 0.7)) ** 3; c.mesh.position.set(wx(c.x), 0, wz(c.y)); c.mesh.scale.set(s, Math.max(0.01, up), s); }
        if (c.made !== c.list.length && d < best && !queue.length && (drawn < most || d < 420)) { best = d; next = c; }
      }
      if (next) { next.k = k; build(next, k, t); if (next.mesh) { next.mesh.position.set(wx(next.x), 0, wz(next.y)); next.mesh.scale.y = 0.01; } }
      road.visible = !!follow && z > 14.2; if (road.visible) { lay(follow.track, follow.m, k, wide); road.position.set(wx(laid.x), 0, wz(laid.y)); }
    },
    /** Is this place (mercator) in a house? */
    covers(x, y) { const c = cells.get(`${Math.floor(x * CELLS)}/${Math.floor(y * CELLS)}`); return !!c?.homes.some((h) => Math.hypot(c.x + h.x / c.k - x, c.y + h.z / c.k - y) * c.k < h.box.b + 2); },
    /** Village trees near the middle of the picture, off the road. */
    trees(put, room, { x, y, k, wx, wz, t }) {
      let n = 0;
      for (const c of cells.values()) {
        if (!c.mesh || Math.hypot(c.x - x, c.y - y) * k > 750) continue; const up = Math.min(1, (t - c.born) / 0.9);
        for (const p of c.trees) { if (n >= room) return n; const X = wx(c.x + p.x / c.k), Z = wz(c.y + p.z / c.k); if (road.visible && onRoad(X - road.position.x, Z - road.position.z)) continue; put(X, Z, p.yaw, p.s * up); n++; }
      }
      return n;
    },
    dispose() { map.off('sourcedata', heard); for (const c of cells.values()) drop(c); mat.dispose(); },
  };
  function onRoad(x, z) { for (let i = 0; i < laid.line.length; i += 2) { const p = laid.line[i]; if ((p[0] - x) ** 2 + (p[1] - z) ** 2 < 110 * laid.wide ** 2) return true; } return false; }
}
