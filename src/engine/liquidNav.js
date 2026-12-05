// Pure coupled symplectic spring solver for liquid droplet moving-navigation capsules.
// Sub-steps in <= 4ms slices so high-refresh (120Hz/60Hz) and busy frames stay unconditionally stable.

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export const LIQUID_DEFAULTS = {
  kLead: 420,
  dLead: 31.2,
  kTrail: 232,
  dTrail: 22.6,
  kY: 460,
  dY: 32,
  maxSubStepSec: 0.004,
};

export const HOVER_DEFAULTS = {
  k: 380,
  d: 27,
  maxSubStepSec: 0.004,
};

export function createLiquidState(box) {
  const x = box?.x ?? 0;
  const y = box?.y ?? 0;
  const w = Math.max(12, box?.w ?? 40);
  const h = Math.max(12, box?.h ?? 36);
  return {
    left: x,
    right: x + w,
    top: y,
    height: h,
    vLeft: 0,
    vRight: 0,
    vTop: 0,
    vHeight: 0,
    settled: true,
  };
}

/**
 * Step the liquid pill state toward `target` ({ x, y, w, h }) over `dtMs`.
 * Asymmetric spring stiffness stretches the leading edge ahead of the trailing edge.
 */
export function stepLiquidSpring(prev, target, dtMs = 16.67, cfg = LIQUID_DEFAULTS) {
  if (!target) return prev;
  const tLeft = target.x;
  const tRight = target.x + Math.max(12, target.w);
  const tTop = target.y ?? prev.top;
  const tHeight = Math.max(12, target.h ?? prev.height);

  let { left, right, top, height, vLeft, vRight, vTop, vHeight } = prev;
  const totalSec = clamp(dtMs / 1000, 0.001, 0.05);
  const steps = Math.max(1, Math.ceil(totalSec / cfg.maxSubStepSec));
  const dt = totalSec / steps;

  const movingRight = (tLeft + tRight) * 0.5 >= (left + right) * 0.5;
  const kL = movingRight ? cfg.kTrail : cfg.kLead;
  const dL = movingRight ? cfg.dTrail : cfg.dLead;
  const kR = movingRight ? cfg.kLead : cfg.kTrail;
  const dR = movingRight ? cfg.dLead : cfg.dTrail;

  for (let i = 0; i < steps; i++) {
    const aL = kL * (tLeft - left) - dL * vLeft;
    const aR = kR * (tRight - right) - dR * vRight;
    const aT = cfg.kY * (tTop - top) - cfg.dY * vTop;
    const aH = cfg.kY * (tHeight - height) - cfg.dY * vHeight;

    vLeft += aL * dt;
    vRight += aR * dt;
    vTop += aT * dt;
    vHeight += aH * dt;

    left += vLeft * dt;
    right += vRight * dt;
    top += vTop * dt;
    height += vHeight * dt;
  }

  if (right - left < 12) right = left + 12;

  const settled =
    Math.abs(tLeft - left) < 0.15 &&
    Math.abs(tRight - right) < 0.15 &&
    Math.abs(tTop - top) < 0.15 &&
    Math.abs(tHeight - height) < 0.15 &&
    Math.abs(vLeft) < 0.6 &&
    Math.abs(vRight) < 0.6;

  if (settled) {
    left = tLeft;
    right = tRight;
    top = tTop;
    height = tHeight;
    vLeft = 0;
    vRight = 0;
    vTop = 0;
    vHeight = 0;
  }

  const width = Math.max(12, right - left);
  const targetWidth = Math.max(12, tRight - tLeft);
  const stretch = Math.max(0, width - targetWidth);
  const vx = (vLeft + vRight) * 0.5;

  const scaleY = settled ? 1 : clamp(1 - stretch * 0.0014, 0.89, 1.055);
  const skewX = settled ? 0 : clamp(vx * 0.0042, -3.8, 3.8);
  const shinePct = settled ? 50 : clamp(50 + vx * 0.055, 16, 84);

  return {
    left,
    right,
    top,
    height,
    vLeft,
    vRight,
    vTop,
    vHeight,
    width,
    scaleY,
    skewX,
    shinePct,
    settled,
  };
}

/**
 * Step a symmetric hover capsule toward `target` ({ x, y, w, h }).
 */
export function stepHoverSpring(prev, target, dtMs = 16.67) {
  return stepLiquidSpring(prev, target, dtMs, {
    kLead: HOVER_DEFAULTS.k,
    dLead: HOVER_DEFAULTS.d,
    kTrail: HOVER_DEFAULTS.k,
    dTrail: HOVER_DEFAULTS.d,
    kY: HOVER_DEFAULTS.k,
    dY: HOVER_DEFAULTS.d,
    maxSubStepSec: HOVER_DEFAULTS.maxSubStepSec,
  });
}

/**
 * Compute paired clip-paths for zero-fringe two-layer text inversion over the active capsule.
 */
export function clipPathsForCapsule(left, right, top, height, containerWidth, containerHeight) {
  const cw = Math.max(1, containerWidth);
  const ch = Math.max(1, containerHeight);
  const l = clamp(left, 0, cw);
  const r = clamp(right, l, cw);
  const t = clamp(top, 0, ch);
  const b = clamp(top + height, t, ch);
  const rightInset = Math.max(0, cw - r);
  const bottomInset = Math.max(0, ch - b);
  return {
    lit: `inset(${t.toFixed(2)}px ${rightInset.toFixed(2)}px ${bottomInset.toFixed(2)}px ${l.toFixed(2)}px round 9999px)`,
    cutout: `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${l.toFixed(2)}px ${t.toFixed(2)}px, ${l.toFixed(2)}px ${b.toFixed(2)}px, ${r.toFixed(2)}px ${b.toFixed(2)}px, ${r.toFixed(2)}px ${t.toFixed(2)}px, ${l.toFixed(2)}px ${t.toFixed(2)}px)`,
  };
}
