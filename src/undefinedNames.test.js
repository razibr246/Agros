// Every name a page or component uses must be imported or defined. A missing import builds without an error and only
// breaks the page when someone opens it (this happened to /farmer/signals on 24 Dec 2026).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const BROWSER = new Set(`window document localStorage sessionStorage location history matchMedia Image Audio IntersectionObserver ResizeObserver MutationObserver
  requestAnimationFrame cancelAnimationFrame requestIdleCallback cancelIdleCallback getComputedStyle innerWidth innerHeight devicePixelRatio scrollTo scrollY alert confirm prompt
  FileReader MediaRecorder AudioContext OfflineAudioContext SpeechSynthesisUtterance speechSynthesis HTMLElement Element Node Path2D OffscreenCanvas ImageData DOMParser XMLSerializer
  createImageBitmap screen self caches indexedDB addEventListener removeEventListener dispatchEvent KeyboardEvent Notification`.split(/\s+/));

test('no page or component uses a name it never imports or defines', () => {
  const { parse } = require('@babel/parser');
  const traverse = require('@babel/traverse').default;
  const root = new URL('./', import.meta.url);
  const bad = [];
  for (const f of readdirSync(root, { recursive: true }).filter((x) => x.endsWith('.jsx'))) {
    const ast = parse(readFileSync(new URL(f, root), 'utf8'), { sourceType: 'module', plugins: ['jsx'] });
    traverse(ast, { Program(p) {
      for (const n of Object.keys(p.scope.globals)) if (!(n in globalThis) && !BROWSER.has(n)) bad.push(`${f}: ${n}`);
      p.stop();
    } });
  }
  assert.deepEqual(bad, []);
});
