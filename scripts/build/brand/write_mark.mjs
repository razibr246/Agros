// Writes the Agros mark (src/components/brand/mark.js) into every place that cannot import it: public/icon.svg, the
// boot splash in index.html and the <template id="mark"> in scripts/build/brand/icons.html; then, with Playwright
// installed, renders icons.html to the PNG icons and og-image.png in public/.
//
//   npm run brand:mark          (Playwright: npm i --no-save playwright && npx playwright install chromium)
import { readFileSync, writeFileSync } from 'node:fs';
import { markParts, markPartsSmall, markSmallSvg, markSvg } from '../../../src/components/brand/mark.js';

const ROOT = new URL('../../../', import.meta.url);
const file = (p) => new URL(p, ROOT);
const swap = (s, start, end, by, label) => {
  const a = s.indexOf(start);
  const b = s.indexOf(end, a + start.length);
  if (a < 0 || b < 0) throw new Error(`${label}: markers not found`);
  return s.slice(0, a) + by + s.slice(b + end.length);
};

// 1. Favicon: the small mark, since browsers show it at 16–32 px.
writeFileSync(file('public/icon.svg'), markSmallSvg({ p: 'a', title: 'Agros' }) + '\n');

// 2. Boot splash: the mark and its own small animation (mark.css is not loaded yet when the splash shows).
let html = readFileSync(file('index.html'), 'utf8');
html = swap(html, '<div class="boot-mark"', '</div>',
  `<div class="boot-mark" role="status" aria-label="Loading Agros">\n        ${markSvg({ p: 'b', title: '', attrs: 'aria-hidden="true"' })}\n      </div>`,
  'index.html splash');
const splashCss = `
      /* Boot splash: the Agros harvest mark (src/components/brand/mark.js) rising until the app paints. */
      .boot-mark{position:fixed;inset:0;display:grid;place-items:center;background:#f5f7f2;z-index:9999}
      .boot-mark svg{width:72px;height:72px;filter:drop-shadow(0 10px 24px rgba(0,65,47,.3))}
      .boot-mark svg *{transform-box:view-box}
      .boot-mark .lg-sun{transform-origin:25.6px 27.6px;animation:bm-rise .9s cubic-bezier(.22,1,.36,1) both,bm-breathe 2.4s ease-in-out 1s infinite}
      .boot-mark .lg-stalk{transform-origin:34px 54px;animation:bm-grow .7s cubic-bezier(.22,1,.36,1) .25s both}
      .boot-mark .lg-bird-in{transform-box:fill-box;transform-origin:50% 50%;animation:bm-fly .8s cubic-bezier(.22,1,.36,1) .6s both}
      @keyframes bm-rise{from{opacity:.15;transform:translateY(10px) scale(.86)}to{opacity:1;transform:none}}
      @keyframes bm-breathe{50%{transform:translateY(-1px) scale(1.03);filter:brightness(1.08)}}
      @keyframes bm-grow{from{opacity:0;transform:scaleY(.15)}to{opacity:1;transform:none}}
      @keyframes bm-fly{from{opacity:0;transform:translate(-9px,5px) scale(.7)}to{opacity:1;transform:none}}
      @media(prefers-reduced-motion:reduce){.boot-mark svg *{animation:none!important}}
    `;
const st = html.indexOf('<style>', html.indexOf('boot-mark'));
if (st < 0) throw new Error('index.html: splash <style> not found');
html = html.slice(0, st + 7) + splashCss + html.slice(html.indexOf('</style>', st));
writeFileSync(file('index.html'), html);

// 3. icons.html: the mark, with ids unprefixed as its script expects (bg, aura, rim).
let icons = readFileSync(file('scripts/build/brand/icons.html'), 'utf8');
const { defs, shapes } = markParts('');
const small = markPartsSmall('');
icons = swap(icons, '<template id="mark">', '</template>',
  `<template id="mark"><svg xmlns="http://www.w3.org/2000/svg">\n  <defs>${defs}</defs>\n  ${shapes}\n</svg></template>`,
  'icons.html template');
const tplSmall = `<template id="mark-small"><svg xmlns="http://www.w3.org/2000/svg">\n  <defs>${small.defs}</defs>\n  ${small.shapes}\n</svg></template>`;
icons = icons.includes('<template id="mark-small">')
  ? swap(icons, '<template id="mark-small">', '</template>', tplSmall, 'icons.html small template')
  : icons.replace('<script>', `${tplSmall}\n<script>`);
// Sizes up to 48 px use the small mark.
icons = icons.replace("const [defs, shapes] = mark.split('</defs>');\n  const icon = (size, kind) => {",
  "const markSmall = document.getElementById('mark-small').content.querySelector('svg').innerHTML;\n  const icon = (size, kind) => {\n    const [defs, shapes] = (size <= 48 ? markSmall : mark).split('</defs>');");
writeFileSync(file('scripts/build/brand/icons.html'), icons);
console.log('wrote public/icon.svg, the index.html splash and icons.html');

// 4. PNGs, when Playwright is available.
let chromium = null;
try { ({ chromium } = await import('playwright')); } catch { /* optional */ }
if (!chromium) {
  console.log('Playwright not installed: PNG icons not rendered.');
  process.exit(0);
}
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1800, height: 1400 }, deviceScaleFactor: 1 });
await page.goto(file('scripts/build/brand/icons.html').href, { waitUntil: 'networkidle' });
await page.evaluate(() => document.fonts.ready);
for (const el of await page.$$('[data-out]')) {
  const out = await el.getAttribute('data-out');
  const transparent = (await el.getAttribute('data-transparent')) !== null;
  await el.screenshot({ path: file(`public/${out}`).pathname, omitBackground: transparent });
  console.log(`rendered public/${out}`);
}
await browser.close();
