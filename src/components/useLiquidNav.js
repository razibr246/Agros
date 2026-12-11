import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  createLiquidState,
  stepLiquidSpring,
  stepHoverSpring,
  clipPathsForCapsule,
} from '../engine/liquidNav';

const reducedMotion = () =>
  typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

/**
 * Drives a liquid-droplet spring indicator + ghost hover capsule inside a horizontal nav container.
 * Uses direct DOM transforms on refs during rAF so 120fps glides trigger zero React re-renders.
 */
export function useLiquidNav({
  containerRef,
  pillRef,
  hoverRef,
  baseLayerRef,
  litLayerRef,
  activeSelector,
  itemSelector = 'a, button',
  deps = [],
}) {
  const [hasActive, setHasActive] = useState(false);
  const pillState = useRef(null);
  const targetBox = useRef(null);
  const hoverState = useRef(null);
  const hoverTarget = useRef(null);
  const rafId = useRef(0);
  const lastTime = useRef(0);

  const measureElement = useCallback((el) => {
    const box = containerRef.current;
    if (!box || !el || !el.offsetWidth) return null;
    return {
      x: el.offsetLeft - box.scrollLeft,
      y: el.offsetTop,
      w: el.offsetWidth,
      h: el.offsetHeight,
    };
  }, [containerRef]);

  const measureElementInScroll = useCallback((el) => {
    const box = containerRef.current;
    if (!box || !el || !el.offsetWidth) return null;
    return {
      x: el.offsetLeft,
      y: el.offsetTop,
      w: el.offsetWidth,
      h: el.offsetHeight,
    };
  }, [containerRef]);

  const applyPillDom = useCallback((st, visible) => {
    const pill = pillRef.current;
    if (!pill) return;
    if (!visible || !st) {
      pill.style.opacity = '0';
      if (litLayerRef?.current) litLayerRef.current.style.clipPath = 'inset(0 100% 0 0)';
      if (baseLayerRef?.current) baseLayerRef.current.style.clipPath = 'none';
      return;
    }
    const w = Math.max(12, st.width ?? (st.right - st.left));
    const sy = st.scaleY ?? 1;
    const sk = st.skewX ?? 0;
    pill.style.opacity = '1';
    pill.style.width = `${w.toFixed(2)}px`;
    pill.style.height = `${st.height.toFixed(2)}px`;
    pill.style.transform = `translate3d(${st.left.toFixed(2)}px, ${st.top.toFixed(2)}px, 0) scaleY(${sy.toFixed(4)}) skewX(${sk.toFixed(2)}deg)`;
    pill.style.setProperty('--ind-shine', `${(st.shinePct ?? 50).toFixed(1)}%`);

    const box = containerRef.current;
    if (box && litLayerRef?.current && baseLayerRef?.current) {
      const clips = clipPathsForCapsule(
        st.left,
        st.left + w,
        st.top,
        st.height,
        box.clientWidth,
        box.clientHeight
      );
      litLayerRef.current.style.clipPath = clips.lit;
      baseLayerRef.current.style.clipPath = clips.cutout;
    }
  }, [containerRef, pillRef, litLayerRef, baseLayerRef]);

  const applyHoverDom = useCallback((st, visible) => {
    const hov = hoverRef?.current;
    if (!hov) return;
    if (!visible || !st) {
      hov.style.opacity = '0';
      return;
    }
    const w = Math.max(12, st.width ?? (st.right - st.left));
    hov.style.opacity = '1';
    hov.style.width = `${w.toFixed(2)}px`;
    hov.style.height = `${st.height.toFixed(2)}px`;
    hov.style.transform = `translate3d(${st.left.toFixed(2)}px, ${st.top.toFixed(2)}px, 0)`;
  }, [hoverRef]);

  const runLoop = useCallback(() => {
    if (rafId.current) return;
    lastTime.current = performance.now();
    const tick = (now) => {
      const dt = Math.min(40, Math.max(4, now - lastTime.current));
      lastTime.current = now;
      let keepGoing = false;

      if (targetBox.current) {
        if (!pillState.current || reducedMotion()) {
          pillState.current = createLiquidState(targetBox.current);
          applyPillDom(pillState.current, true);
        } else {
          pillState.current = stepLiquidSpring(pillState.current, targetBox.current, dt);
          applyPillDom(pillState.current, true);
          if (!pillState.current.settled) keepGoing = true;
        }
      } else {
        applyPillDom(null, false);
      }

      if (hoverRef?.current) {
        if (hoverTarget.current) {
          if (!hoverState.current || reducedMotion()) {
            hoverState.current = createLiquidState(hoverTarget.current);
            applyHoverDom(hoverState.current, true);
          } else {
            hoverState.current = stepHoverSpring(hoverState.current, hoverTarget.current, dt);
            applyHoverDom(hoverState.current, true);
            if (!hoverState.current.settled) keepGoing = true;
          }
        } else {
          applyHoverDom(null, false);
        }
      }

      if (keepGoing) {
        rafId.current = requestAnimationFrame(tick);
      } else {
        rafId.current = 0;
      }
    };
    rafId.current = requestAnimationFrame(tick);
  }, [applyPillDom, applyHoverDom, hoverRef]);

  const syncActive = useCallback(() => {
    const box = containerRef.current;
    if (!box) return;
    const el = activeSelector ? box.querySelector(activeSelector) : null;
    const next = el ? measureElementInScroll(el) : null;
    targetBox.current = next;
    setHasActive(!!next);
    if (next && (!pillState.current || reducedMotion())) {
      pillState.current = createLiquidState(next);
      applyPillDom(pillState.current, true);
    } else {
      runLoop();
    }
  }, [containerRef, activeSelector, measureElementInScroll, applyPillDom, runLoop]);

  useLayoutEffect(() => {
    let live = true;
    syncActive();
    const box = containerRef.current;
    const ro = typeof ResizeObserver !== 'undefined' && box ? new ResizeObserver(() => {
      if (live) syncActive();
    }) : null;
    if (ro && box) ro.observe(box);
    document.fonts?.ready?.then(() => { if (live) syncActive(); });
    window.addEventListener('resize', syncActive, { passive: true });
    return () => {
      live = false;
      ro?.disconnect();
      window.removeEventListener('resize', syncActive);
      if (rafId.current) {
        cancelAnimationFrame(rafId.current);
        rafId.current = 0;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [syncActive, ...deps]);

  useEffect(() => {
    const box = containerRef.current;
    if (!box || !hoverRef?.current) return undefined;
    const onOver = (e) => {
      if (e.pointerType === 'touch') return;
      const item = e.target?.closest?.(itemSelector);
      if (!item || !box.contains(item)) return;
      const m = measureElementInScroll(item);
      if (!m) return;
      hoverTarget.current = m;
      if (!hoverState.current) hoverState.current = createLiquidState(m);
      runLoop();
    };
    const onLeave = () => {
      hoverTarget.current = null;
      applyHoverDom(null, false);
    };
    box.addEventListener('pointerover', onOver, { passive: true });
    box.addEventListener('pointerleave', onLeave, { passive: true });
    return () => {
      box.removeEventListener('pointerover', onOver);
      box.removeEventListener('pointerleave', onLeave);
    };
  }, [containerRef, hoverRef, itemSelector, measureElementInScroll, runLoop, applyHoverDom, measureElement]);

  return { hasActive, syncActive };
}
