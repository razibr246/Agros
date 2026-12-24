import { useEffect } from 'react';

// A long page keeps hundreds of small animations going that nobody can see, and a phone pays for them in heat and battery.
// This marks each section that is well away from the screen; index.css pauses every CSS animation inside a marked one
// ([data-rest]), and SVG motion is paused here. They go on where they were a little before the section comes back.
export default function useRestOffscreen() {
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return undefined;
    const seen = new Set();
    const rest = (el, off) => {
      if (off) el.setAttribute('data-rest', ''); else el.removeAttribute('data-rest');
      el.querySelectorAll('svg').forEach((s) => { if (!s.ownerSVGElement && s.querySelector('animate,animateMotion,animateTransform')) s[off ? 'pauseAnimations' : 'unpauseAnimations']?.(); });
    };
    const io = new IntersectionObserver((list) => list.forEach((e) => rest(e.target, !e.isIntersecting)), { rootMargin: '250px 0px' });
    const find = () => {
      document.querySelectorAll('main section, footer').forEach((el) => { if (!seen.has(el)) { seen.add(el); io.observe(el); } });
      seen.forEach((el) => { if (!el.isConnected) { io.unobserve(el); seen.delete(el); } });
    };
    let wait = 0; // sections arrive late (lazy parts of the page): look again, at most twice a second
    const mo = new MutationObserver(() => { if (!wait) wait = setTimeout(() => { wait = 0; find(); }, 500); });
    find(); mo.observe(document.getElementById('main') ?? document.body, { childList: true, subtree: true });
    return () => { clearTimeout(wait); mo.disconnect(); io.disconnect(); seen.forEach((el) => rest(el, false)); };
  }, []);
}
