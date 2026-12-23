// ONNX Runtime Web for the phone models, served from the app's own site (public/vendor/ort). The security policy in vercel.json
// allows scripts from 'self' only: loading it from a CDN worked in development and was blocked on the live site (23 Dec 2026).
export const ORT_VERSION = '1.29.0';
export async function loadOrt() {
  const base = new URL(`${import.meta.env.BASE_URL}vendor/ort/`, document.baseURI).href;
  const ort = await import(/* @vite-ignore */ `${base}ort.wasm.min.mjs`);
  ort.env.wasm.wasmPaths = base;
  return ort;
}
