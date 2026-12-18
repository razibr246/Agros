// Photo check before the crop doctor: is this picture good enough to look at? Pure (no DOM), so Node tests run it.
// The page draws the photo onto a canvas no larger than SIDE px on its long edge and passes the RGBA pixels here; the
// photo never leaves the phone for this check. [RULE]
//
// What is measured, all on the small copy:
//   brightness - mean luma (Rec. 601 weights), 0–255
//   clipped    - share of pixels near black (luma < 16) or near white (> 245): detail lost in shadow or glare
//   sharpness  - variance of the 4-neighbour Laplacian of the luma image, in the three sharpest of 16 tiles (Pech-Pacheco et al. 2000, "Diatom
//                autofocusing in brightfield microscopy", ICPR; the usual "variance of Laplacian" focus measure).
//                It depends on image size, hence the fixed SIDE.
//   plant      - share of pixels whose excess-green index 2G−R−B is above 20 (Woebbecke et al. 1995, Trans. ASAE
//                38(1):259–269), or that are leaf-yellow/brown. A low share means the plant may not be in the picture.
//   size       - the original's shorter side, in px
// The cut-offs below are this app's assumptions (docs/THRESHOLDS.md), set from the repo's own field photos and blurred
// copies of them (scripts/build/photo_quality_calibrate.mjs); they are a first check, not a judgement of the disease.

export const SIDE = 320;
export const PQ = {
  dark: 45, dim: 70, bright: 215, glare: 235, // mean luma
  clipWarn: 0.15, clipRetake: 0.35,
  blurRetake: 100, blurWarn: 300, // variance of Laplacian at SIDE px, sharpest tiles
  plantWarn: 0.05,
  minSide: 240, smallSide: 480,
};

const both = (bn, en) => ({ bn, en });

/** Luma image from RGBA bytes. */
export function lumaOf(rgba, width, height) {
  const n = width * height, y = new Float32Array(n);
  for (let i = 0, p = 0; i < n; i++, p += 4) y[i] = 0.299 * rgba[p] + 0.587 * rgba[p + 1] + 0.114 * rgba[p + 2];
  return y;
}

/** Variance of the 4-neighbour Laplacian over the interior pixels (or only rows r0..r1, columns c0..c1). */
export function laplacianVariance(y, width, height, r0 = 1, r1 = height - 1, c0 = 1, c1 = width - 1) {
  if (width < 3 || height < 3) return 0;
  let s = 0, s2 = 0, n = 0;
  for (let r = Math.max(1, r0); r < Math.min(height - 1, r1); r++) {
    for (let c = Math.max(1, c0); c < Math.min(width - 1, c1); c++) {
      const i = r * width + c;
      const v = y[i - 1] + y[i + 1] + y[i - width] + y[i + width] - 4 * y[i];
      s += v; s2 += v * v; n++;
    }
  }
  if (!n) return 0;
  const m = s / n;
  return s2 / n - m * m;
}

/**
 * Focus of the sharpest part: the photo cut into a 4 × 4 grid, the mean of the three sharpest tiles. A close-up of a
 * leaf with a soft background is in focus where it matters, so the whole-frame figure would wrongly call it blurred.
 */
export function focusSharpness(y, width, height, grid = 4, top = 3) {
  const t = [];
  for (let i = 0; i < grid; i++) for (let j = 0; j < grid; j++) {
    const r0 = Math.floor((i * height) / grid), r1 = Math.floor(((i + 1) * height) / grid);
    const c0 = Math.floor((j * width) / grid), c1 = Math.floor(((j + 1) * width) / grid);
    t.push(laplacianVariance(y, width, height, r0, r1, c0, c1));
  }
  t.sort((a, b) => b - a);
  const k = t.slice(0, top);
  return k.reduce((a, x) => a + x, 0) / k.length;
}

/** Share of plant-coloured pixels: green (excess green > 20) or leaf yellow/brown (R ≥ G > B, warm and not grey). */
export function plantShare(rgba, width, height) {
  const n = width * height;
  let k = 0;
  for (let i = 0, p = 0; i < n; i++, p += 4) {
    const r = rgba[p], g = rgba[p + 1], b = rgba[p + 2];
    if (2 * g - r - b > 20) k++;
    else if (r >= g && g > b + 25 && r - b > 40 && r < 250) k++;
  }
  return n ? k / n : 0;
}

/**
 * img: { data: RGBA bytes, width, height } (already ≤ SIDE on the long edge), orig: { width, height } of the photo taken.
 * Returns the measures, a verdict (good / warn / retake) and the reasons, each in Bangla and English.
 */
export function photoQuality(img, orig = null) {
  const { data, width, height } = img;
  const y = lumaOf(data, width, height);
  let sum = 0, clip = 0;
  for (const v of y) { sum += v; if (v < 16 || v > 245) clip++; }
  const n = y.length || 1;
  const m = {
    brightness: sum / n,
    clipped: clip / n,
    sharpness: focusSharpness(y, width, height),
    plant: plantShare(data, width, height),
    side: orig ? Math.min(orig.width, orig.height) : Math.min(width, height),
  };
  const retake = [], warn = [];
  if (m.brightness < PQ.dark) retake.push({ id: 'dark', ...both('ছবি খুব অন্ধকার। আলোয় বা দিনের বেলায় আবার তুলুন।', 'Too dark. Take it again in daylight.') });
  else if (m.brightness < PQ.dim) warn.push({ id: 'dim', ...both('ছবি একটু অন্ধকার। পারলে আরও আলোয় তুলুন।', 'A little dark. More light would help.') });
  if (m.brightness > PQ.glare) retake.push({ id: 'glare', ...both('ছবিতে আলো বেশি, রং মুছে গেছে। ছায়ায় দাঁড়িয়ে, সূর্য পেছনে রেখে তুলুন।', 'Washed out by glare. Stand in shade with the sun behind you.') });
  else if (m.brightness > PQ.bright) warn.push({ id: 'bright', ...both('ছবি একটু বেশি উজ্জ্বল। সরাসরি রোদে না তুলে ছায়ায় তুলুন।', 'A little bright. Shade the leaf from direct sun.') });
  if (m.clipped > PQ.clipRetake) retake.push({ id: 'clipped', ...both('ছবির অনেকটা পুরো কালো বা পুরো সাদা, দাগ দেখা যাবে না। কাট-আউট বা কালো ব্যাকগ্রাউন্ডের বদলে সরাসরি মাঠে দিনের আলোয় পাতার ছবি তুলুন।', 'Much of the picture is pure black or white, so spots cannot be seen. Avoid cutout/black studio backgrounds; shoot the leaf directly in daylight.') });
  else if (m.clipped > PQ.clipWarn) warn.push({ id: 'clipped', ...both('কিছু জায়গা পুরো কালো বা সাদা হয়ে গেছে।', 'Some parts are pure black or white.') });
  if (m.sharpness < PQ.blurRetake) retake.push({ id: 'blur', ...both('ছবি ঝাপসা। ফোন স্থির রেখে, পাতায় আঙুল ছুঁইয়ে ফোকাস করে আবার তুলুন।', 'Blurred. Hold the phone still, tap the leaf on the screen to focus, and take it again.') });
  else if (m.sharpness < PQ.blurWarn) warn.push({ id: 'soft', ...both('ছবি একটু ঝাপসা। আরেকটু কাছে গিয়ে স্থির হাতে তুলুন।', 'A little soft. Move closer and hold steady.') });
  if (m.plant < PQ.plantWarn) warn.push({ id: 'noplant', ...both('ছবিতে গাছ বা পাতা প্রায় দেখা যাচ্ছে না। আক্রান্ত অংশ ছবির মাঝখানে রাখুন।', 'Hardly any plant in the picture. Put the sick part in the middle.') });
  if (m.side < PQ.minSide) retake.push({ id: 'tiny', ...both('ছবি খুব ছোট। ফোনের ক্যামেরায় সরাসরি তুলুন।', 'Too small. Take it with the phone camera directly.') });
  else if (m.side < PQ.smallSide) warn.push({ id: 'small', ...both('ছবি ছোট, ছোট দাগ হারিয়ে যেতে পারে।', 'Small picture; tiny spots may be lost.') });
  return { measures: m, verdict: retake.length ? 'retake' : warn.length ? 'warn' : 'good', reasons: [...retake, ...warn] };
}

/** Size to draw a w × h photo at so its long edge is at most SIDE px. */
export function fitSide(w, h, side = SIDE) {
  const k = Math.min(1, side / Math.max(w, h));
  return { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) };
}

// The three pictures the doctor asks for, in order. Each is checked on its own.
export const VIEWS = [
  { id: 'whole', ...both('পুরো গাছ', 'Whole plant'), hint: both('এক হাত দূর থেকে, গোড়া থেকে মাথা পর্যন্ত', 'From an arm’s length, base to top') },
  { id: 'close', ...both('কাছ থেকে দাগ', 'Close-up of the spot'), hint: both('আক্রান্ত পাতা বা ফল, এক বিঘত দূর থেকে', 'The sick leaf or fruit, a hand-span away') },
  { id: 'under', ...both('পাতার উল্টো পিঠ', 'Underside of the leaf'), hint: both('পোকা, ডিম বা ছত্রাকের গুঁড়া এখানে থাকে', 'Insects, eggs and fungal growth hide here') },
];
