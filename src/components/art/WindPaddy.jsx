// The golden paddy photo with the wind in it (Join page). The photo is the real one, untouched on disk: a WebGL shader only
// moves its pixels. Gusts cross the field from right to left, the way its leaves already lean, small and slow in the
// distance and wide near the camera; the crop bows, catches the light and rises again; the trees stir; sky and mast stay
// still. The pointer parts the crop. The plain <Photo> lies underneath and is all there is without WebGL2, for reduced
// motion, for a data saver, and below the lg breakpoint, where this side of the page is hidden.
import { useEffect, useRef } from 'react';
import Photo from '../Photo';
import { IMAGES } from '../../assets/images';

const VERT = `#version 300 es
in vec2 a; out vec2 p; void main(){ p = vec2(a.x, 1. - a.y); gl_Position = vec4(a * 2. - 1., 0., 1.); }`;
// Positions are in the photo: x and y 0..1, y down. Lengths of movement are in photo heights.
const FRAG = `#version 300 es
precision highp float;
in vec2 p; out vec4 o;
uniform sampler2D img; uniform vec4 view; uniform float t, start; uniform vec4 hand; uniform vec2 px;
const float A = 16. / 9.;
float h(vec2 v){ v = fract(v * vec2(.1031, .1030)); v += dot(v, v.yx + 33.33); return fract((v.x + v.y) * v.x * 7.); }
float n(vec2 v){ vec2 i = floor(v), f = v - i; f = f * f * f * (f * (f * 6. - 15.) + 10.); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
float edge(float x){ return .205 + .055 * smoothstep(.2, .55, x) + .055 * smoothstep(.6, 1., x); } // where the field meets the trees
void main(){
  vec2 q = view.xy + p * view.zw;
  float f = q.y - edge(q.x), field = smoothstep(-.012, .03, f);
  float D = .77 / (max(f, 0.) + .05), s = 1. / D;                       // distance, and the size things have there
  vec2 w = vec2((q.x - .5) * A * pow(D, .8), log2(D) * 1.5);           // the same place on the ground, eased so far waves never crimp a leaf
  // Gusts: broad fronts running left, a finer ripple riding on them, and lulls between.
  float lull = .55 + .45 * n(vec2(t * .11, 3.));
  float g = n(vec2(w.x * .75 + t * .62, w.y * .7 - t * .07)) * .72 + n(vec2(w.x * 1.6 + t * 1.1, w.y * 1.3 + 9.)) * .28;
  g = smoothstep(.22, .88, g) * lull;
  // Each leaf and ear keeps its own time: the phase comes from the picture's own light and dark.
  vec3 soft = textureLod(img, q, 5.).rgb; float own = dot(textureLod(img, q, 6.).rgb, vec3(.5, .9, .2)) * 2.4 + n(q * vec2(A, 1.) * 6. / max(s, .3)) * 3.4;
  float spring = sin(t * 2.3 + own) * .6 + sin(t * 3.7 + own * 1.7) * .4;
  vec2 d = vec2(-(g * .030 + spring * (.0016 + g * .0042)), g * .0095 + spring * g * .0014) * s;
  // On opening, one long breath of wind lays the field down and it stands up again.
  float rise = smoothstep(0., 1.3, start) * (1. - smoothstep(1.3, 4.4, start));
  d += vec2(-.018, .030) * rise * s;
  d *= field;
  // The tall grass in front, standing up past the field, nods on its own.
  float stem = mix(.352, .372, smoothstep(.16, .5, q.y)), arch = mix(.262, .385, smoothstep(.02, .27, q.y));
  float grass = max(exp(-pow((q.x - stem) / .020, 2.)) * smoothstep(.13, .18, q.y), exp(-pow((q.x - arch) / .030, 2.))) * smoothstep(.30, .05, q.y);
  d.x += grass * (sin(t * 1.35) * .0045 + sin(t * 2.2 + 1.) * .0018 - g * .004); d.y += grass * sin(t * 1.35 + .6) * .0012;
  // Trees: only where the picture is dark (never the sky, so the mast stands still), more toward their tops.
  float leaf = (1. - smoothstep(.52, .80, dot(soft, vec3(.33)))) * (1. - field), high = smoothstep(0., .16, -f);
  float tw = n(vec2(q.x * 5. + t * .30, q.y * 4.)), tf = n(q * vec2(A, 1.) * 24. + vec2(t * .9, 0.));
  d += vec2(-(tw - .4) * .0062 - (tf - .5) * .0024, (tf - .5) * .0020 + (tw - .5) * .0014) * leaf * (.25 + high) * (1. - .85 * min(1., grass));
  // A hand through the crop.
  vec2 r = (q - hand.xy) * vec2(A, 1.); d += hand.zw * exp(-dot(r, r) / (.004 + .012 * s)) * field * (.25 + .75 * s);
  vec2 u = q - vec2(d.x / A, d.y);
  vec3 c = texture(img, u).rgb, b = (texture(img, u + vec2(px.x, 0.)).rgb + texture(img, u - vec2(px.x, 0.)).rgb + texture(img, u + vec2(0., px.y)).rgb + texture(img, u - vec2(0., px.y)).rgb) * .25;
  c += (c - b) * .35;
  // Bowed ears turn their golden side to the light; a thin cloud drifts over.
  float lum = dot(c, vec3(.3, .6, .1)), shine = (g - .34) * field * smoothstep(.03, .25, f);
  c *= 1. + shine * mix(vec3(.10, .09, .02), vec3(.42, .36, .16), smoothstep(.3, .8, lum));
  c *= 1. - .13 * smoothstep(.5, .8, n(vec2(w.x * .16 + t * .05, w.y * .16 + 4.))) * field;
  o = vec4(c, 1.);
}`;

export default function WindPaddy() {
  const ref = useRef(null);
  useEffect(() => {
    const cv = ref.current, still = window.matchMedia('(prefers-reduced-motion: reduce)'), wide = window.matchMedia('(min-width: 1024px)');
    if (!cv || navigator.connection?.saveData) return undefined;
    let gl = null, at = {}, img = null, raf = 0, gone = false, seen = false, last = 0, clock = 20, start = 0, slow = 0, skip = false, odd = false;
    const hand = { x: 0, y: 0, vx: 0, vy: 0, px: null, py: 0 }, { srcSet, width, height, focus } = IMAGES.goldenPaddy, [fx, fy] = focus.split(' ').map((v) => parseFloat(v) / 100);
    let view = [0, 0, 1, 1];

    const size = () => {
      const { width: w, height: h } = cv.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1); if (!w || !h) return false;
      const W = Math.round(w * d), H = Math.round(h * d); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
      const k = (W / H) / (width / height), du = Math.min(1, k), dv = Math.min(1, 1 / k); view = [(1 - du) * fx, (1 - dv) * fy, du, dv]; // object-fit: cover, at the photo's own focus
      return true;
    };
    const draw = () => {
      gl.viewport(0, 0, cv.width, cv.height);
      gl.uniform4f(at.view, ...view); gl.uniform1f(at.t, clock); gl.uniform1f(at.start, start); gl.uniform4f(at.hand, hand.x, hand.y, hand.vx, hand.vy);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };
    const frame = (now) => {
      raf = requestAnimationFrame(frame);
      const ms = last ? now - last : 16; odd = !odd; if (skip && odd) return; // a slow machine gets every other frame, never a blurred picture
      last = now; const dt = Math.min(0.05, ms / 1000); clock += dt; start += dt;
      if (!skip && ms < 250) { slow += ((ms > 26 ? 1 : 0) - slow) * 0.02; if (slow > 0.6) skip = true; }
      const k = Math.exp(-dt * 2.6); hand.vx *= k; hand.vy *= k; draw();
    };
    const stop = () => { cancelAnimationFrame(raf); raf = 0; };
    const play = () => { if (gl && !raf && seen && !still.matches) { last = 0; raf = requestAnimationFrame(frame); } };

    const setUp = async () => {
      if (img || gone || still.matches || !wide.matches || !size()) return;
      // The photo is cropped to its height here, so the file is chosen by height, not by the width of the column.
      const files = srcSet.split(',').map((s) => s.trim().split(/\s+/)).map(([url, w]) => ({ url, w: parseInt(w, 10) })), need = (cv.width / view[2]) * 0.8;
      img = new Image(); img.decoding = 'async'; img.src = (files.find((f) => f.w >= need) ?? files.at(-1)).url;
      try { await img.decode(); } catch { return; }
      if (gone) return;
      const g = cv.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'low-power' }); if (!g || img.naturalWidth > g.getParameter(g.MAX_TEXTURE_SIZE)) return;
      const pr = g.createProgram();
      for (const [type, src] of [[g.VERTEX_SHADER, VERT], [g.FRAGMENT_SHADER, FRAG]]) { const s = g.createShader(type); g.shaderSource(s, src); g.compileShader(s); if (!g.getShaderParameter(s, g.COMPILE_STATUS)) { console.warn('WindPaddy:', g.getShaderInfoLog(s)); return; } g.attachShader(pr, s); }
      g.linkProgram(pr); if (!g.getProgramParameter(pr, g.LINK_STATUS)) return;
      g.useProgram(pr); g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), g.STATIC_DRAW);
      const a = g.getAttribLocation(pr, 'a'); g.enableVertexAttribArray(a); g.vertexAttribPointer(a, 2, g.FLOAT, false, 0, 0);
      g.bindTexture(g.TEXTURE_2D, g.createTexture()); g.texImage2D(g.TEXTURE_2D, 0, g.RGB8, g.RGB, g.UNSIGNED_BYTE, img); g.generateMipmap(g.TEXTURE_2D);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
      at = Object.fromEntries(['view', 't', 'start', 'hand', 'px'].map((n) => [n, g.getUniformLocation(pr, n)])); g.uniform2f(at.px, 1 / img.naturalWidth, 1 / img.naturalHeight);
      gl = g; size(); draw(); cv.style.opacity = 1; play();
    };

    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) { setUp(); play(); } else stop(); }); io.observe(cv);
    const ro = new ResizeObserver(() => { if (!size()) return; if (gl) draw(); else setUp(); }); ro.observe(cv);
    const move = (e) => {
      if (!raf || e.pointerType === 'touch') return;
      const r = cv.getBoundingClientRect(), x = view[0] + ((e.clientX - r.left) / r.width) * view[2], y = view[1] + ((e.clientY - r.top) / r.height) * view[3];
      if (e.clientX > r.right || hand.px === null) { hand.px = e.clientX > r.right ? null : x; hand.py = y; return; }
      const cap = (v) => Math.max(-0.03, Math.min(0.03, v)); hand.vx = cap(hand.vx + (x - hand.px) * 0.35); hand.vy = cap(hand.vy + (y - hand.py) * 0.18); hand.x = x; hand.y = y; hand.px = x; hand.py = y;
    };
    const lost = (e) => { e.preventDefault(); stop(); gl = null; cv.style.opacity = 0; };
    const motion = () => { if (still.matches) { stop(); cv.style.opacity = 0; } else if (gl) { cv.style.opacity = 1; play(); } else setUp(); };
    window.addEventListener('pointermove', move, { passive: true }); cv.addEventListener('webglcontextlost', lost); still.addEventListener?.('change', motion);
    return () => { gone = true; stop(); io.disconnect(); ro.disconnect(); window.removeEventListener('pointermove', move); cv.removeEventListener('webglcontextlost', lost); still.removeEventListener?.('change', motion); };
  }, []);
  return (
    <>
      <Photo name="goldenPaddy" fill sizes="50vw" priority />
      <canvas ref={ref} aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full transition-opacity duration-700" style={{ opacity: 0 }} />
    </>
  );
}
