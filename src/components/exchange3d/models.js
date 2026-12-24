// The models of the 3D exchange map (public/models/exchange/exchange.glb, made by scripts/build/exchange_models.py), each
// drawn as instances: one call draws every truck, however many are on the road. No React and no map here.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

const URL_ = `${import.meta.env.BASE_URL}models/exchange/exchange.glb`;
const LOOK = {
  paint: { roughness: 0.36, metalness: 0.02, envMapIntensity: 0.9 }, metal: { roughness: 0.42, metalness: 0.55, envMapIntensity: 0.9 },
  rubber: { roughness: 0.92, metalness: 0 }, cloth: { roughness: 0.96, metalness: 0 }, glass: { roughness: 0.05, metalness: 0.35, envMapIntensity: 1.6 },
  leaf: { roughness: 0.85, metalness: 0, side: THREE.DoubleSide }, lamp: { roughness: 0.2, metalness: 0 }, tail: { roughness: 0.3, metalness: 0 }, sign: { roughness: 0.6, metalness: 0 },
};

/** One model, many places. `at` writes a place; `count` says how many of them are drawn this frame. */
export class Crowd {
  constructor(prims, max, { shadow = true, tint = false } = {}) {
    this.group = new THREE.Group(); this.matrix = new THREE.InstancedBufferAttribute(new Float32Array(max * 16), 16).setUsage(THREE.DynamicDrawUsage); this.max = max;
    this.tint = tint ? new THREE.InstancedBufferAttribute(new Float32Array(max * 3).fill(1), 3).setUsage(THREE.DynamicDrawUsage) : null;
    this.meshes = prims.map(({ geo, mat }) => {
      const m = new THREE.InstancedMesh(geo, mat, max); m.instanceMatrix = this.matrix; if (this.tint) m.instanceColor = this.tint;
      m.frustumCulled = false; m.castShadow = shadow; m.receiveShadow = shadow; m.count = 0; this.group.add(m); return m;
    });
  }
  at(i, m4) { m4.toArray(this.matrix.array, i * 16); }
  /** Upright, turned by `yaw` about the vertical, scaled evenly: no matrix product needed. */
  stand(i, x, y, z, yaw, s, sy = s) { const a = this.matrix.array, o = i * 16, c = Math.cos(yaw) * s, n = Math.sin(yaw) * s; a[o] = c; a[o + 1] = 0; a[o + 2] = -n; a[o + 3] = 0; a[o + 4] = 0; a[o + 5] = sy; a[o + 6] = 0; a[o + 7] = 0; a[o + 8] = n; a[o + 9] = 0; a[o + 10] = c; a[o + 11] = 0; a[o + 12] = x; a[o + 13] = y; a[o + 14] = z; a[o + 15] = 1; }
  color(i, c) { c.toArray(this.tint.array, i * 3); }
  set count(n) { for (const m of this.meshes) { m.count = n; m.visible = n > 0; } if (n) { this.matrix.needsUpdate = true; if (this.tint) this.tint.needsUpdate = true; } }
  get count() { return this.meshes[0]?.count ?? 0; }
}

export async function loadModels() {
  const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync(URL_), mats = {}, out = {};
  gltf.scene.updateMatrixWorld(true);
  const material = (name) => (mats[name] ??= (() => {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, ...LOOK[name] }); m.name = name;
    if (name === 'leaf') m.onBeforeCompile = (s) => { // both sides of a leaf are lit as part of the round crown
      s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'));
    };
    return m;
  })());
  for (const node of gltf.scene.children) {
    const prims = []; node.traverse((o) => { if (o.isMesh) prims.push({ geo: plain(o.geometry, o.matrixWorld), mat: material(o.material.name) }); });
    out[node.name] = prims;
  }
  return { parts: out, mats };
}

// The file stores small integers and a scale on the node; written out as floats, one matrix per place is enough.
function plain(src, matrix) {
  const g = new THREE.BufferGeometry(), v = new THREE.Vector3();
  for (const k of ['position', 'normal']) { const a = src.attributes[k], f = new Float32Array(a.count * 3); for (let i = 0; i < a.count; i++) v.fromBufferAttribute(a, i).toArray(f, i * 3); g.setAttribute(k, new THREE.BufferAttribute(f, 3)); }
  const c = src.attributes.color; if (c) { const f = new Float32Array(c.count * 3); for (let i = 0; i < c.count; i++) { f[i * 3] = c.getX(i); f[i * 3 + 1] = c.getY(i); f[i * 3 + 2] = c.getZ(i); } g.setAttribute('color', new THREE.BufferAttribute(f, 3)); }
  if (src.index) g.setIndex(src.index.clone());
  g.applyMatrix4(matrix); src.dispose(); return g;
}

/** The words painted on every truck here: on the brow "whole of Bangladesh, 7 tons", on the tail "stay 100 cubits back". */
export function boards(font) {
  const board = (text, w, h, bg, ink, line) => {
    const c = document.createElement('canvas'); c.width = 1024; c.height = Math.round((1024 * h) / w); const x = c.getContext('2d');
    x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height); x.strokeStyle = line; x.lineWidth = c.height * 0.07; x.strokeRect(x.lineWidth, x.lineWidth, c.width - 2 * x.lineWidth, c.height - 2 * x.lineWidth);
    let px = c.height * 0.62; do { x.font = `700 ${px}px ${font}`; px *= 0.94; } while (x.measureText(text).width > c.width * 0.88);
    x.fillStyle = ink; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, c.width / 2, c.height * 0.54);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 });
  };
  const front = new THREE.PlaneGeometry(1.84, 0.23); front.rotateY(Math.PI / 2); front.translate(3.6, 1.5, 0);
  const brow = new THREE.PlaneGeometry(1.9, 0.34); brow.rotateY(Math.PI / 2); brow.translate(2.02, 2.86, 0);
  const tail = new THREE.PlaneGeometry(1.7, 0.36); tail.rotateY(-Math.PI / 2); tail.translate(-4.1, 1.78, 0);
  return [
    { geo: front, mat: board('সমগ্র বাংলাদেশ ৭ টন', 1.84, 0.23, '#f3ead0', '#8f1d15', '#1c4f8f') },
    { geo: brow, mat: board('সমগ্র বাংলাদেশ', 1.9, 0.34, '#f6eccb', '#0f4f2c', '#b3261c') },
    { geo: tail, mat: board('১০০ হাত দূরে থাকুন', 1.7, 0.36, '#e9b21c', '#7d120c', '#7d120c') },
  ];
}

/** A soft pool of lamp light on the road, and the small glow of the lamps themselves, as pictures drawn here. */
export function lightPool() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d'), im = x.createImageData(256, 128);
  for (let j = 0; j < 128; j++) for (let i = 0; i < 256; i++) {
    const u = i / 255, v = (j / 127 - 0.5) * 2, spread = 0.12 + 0.75 * u; let k = 0;
    for (const s of [-0.16, 0.16]) k += Math.exp(-(((v - s * (1 + u)) / spread) ** 2) * 2.2);
    k *= Math.min(1, u * 9) * (1 - u) ** 1.5 * 0.8; const o = (j * 256 + i) * 4; im.data[o] = 255; im.data[o + 1] = 232; im.data[o + 2] = 178; im.data[o + 3] = 255 * Math.min(1, k);
  }
  x.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const g = new THREE.PlaneGeometry(17, 9); g.rotateX(-Math.PI / 2); g.translate(3.7 + 8.5, 0.06, 0);
  return { geo: g, mat: new THREE.MeshBasicMaterial({ map: t, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }) };
}
export function glowPicture() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,248,225,1)'); g.addColorStop(0.18, 'rgba(255,222,150,.85)'); g.addColorStop(0.5, 'rgba(255,170,70,.22)'); g.addColorStop(1, 'rgba(255,140,40,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
}
