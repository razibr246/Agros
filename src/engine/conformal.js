// Distribution-free split-conformal prediction intervals for crop yield forecasts.
// Guarantees finite-sample marginal coverage >= 1 - alpha under exchangeability
// without parametric Gaussian residual assumptions. [MODEL, RULE]

export const DEFAULT_ALPHA = 0.10; // 90% prediction interval

const round4 = (x) => Math.round(x * 10000) / 10000;

/**
 * Computes the finite-sample split-conformal quantile q from calibration absolute residuals |y - yHat|.
 * Uses ceil((n + 1) * (1 - alpha)) / n rank ordering per Lei et al. (2018) / Angelopoulos & Bates (2021).
 */
export function splitConformalQuantile(residuals = [], alpha = DEFAULT_ALPHA) {
  if (!Array.isArray(residuals) || !Number.isFinite(alpha) || alpha <= 0 || alpha >= 1) return null;
  const scores = residuals.filter((x) => typeof x === 'number' && Number.isFinite(x)).map((x) => Math.abs(x)).sort((a, b) => a - b);
  const n = scores.length;
  if (!n) return null;
  const rank = Math.ceil((n + 1) * (1 - alpha));
  const exactFiniteSample = rank <= n;
  const index = Math.min(n - 1, Math.max(0, rank - 1));
  return {
    q: scores[index],
    n,
    alpha,
    coverageTarget: Math.round((1 - alpha) * 10000) / 10000,
    exactFiniteSample,
    index,
  };
}

/**
 * Produces a distribution-free split-conformal prediction interval (default 90%, alpha = 0.10)
 * around a point yield prediction from calibration residuals or { actual, pred } calibration pairs.
 */
export function conformalYieldInterval({
  prediction,
  yHat,
  residuals = null,
  scores = null,
  calibrationPairs = null,
  calibration = null,
  alpha = DEFAULT_ALPHA,
  minYield = 0,
  maxYield = Infinity,
} = {}) {
  const pred = prediction ?? yHat;
  if (pred == null || !Number.isFinite(pred)) return null;

  let res = residuals ?? scores;
  const pairs = calibrationPairs ?? calibration;
  if (!Array.isArray(res) && Array.isArray(pairs)) {
    res = pairs
      .map((p) => {
        if (!p || typeof p !== 'object') return null;
        const y = p.actual ?? p.yTrue ?? p.y;
        const yh = p.pred ?? p.yPred ?? p.yHat;
        return typeof y === 'number' && Number.isFinite(y) && typeof yh === 'number' && Number.isFinite(yh) ? Math.abs(y - yh) : null;
      })
      .filter((x) => x != null);
  }

  const qInfo = splitConformalQuantile(res, alpha);
  if (!qInfo) return null;

  const lower = Math.max(minYield, pred - qInfo.q);
  const upper = Math.min(maxYield, pred + qInfo.q);
  return {
    prediction: round4(pred),
    lower: round4(lower),
    upper: round4(Math.max(lower, upper)),
    halfWidth: round4(qInfo.q),
    alpha,
    coverageTarget: qInfo.coverageTarget,
    coveragePct: Math.round((1 - alpha) * 100),
    calibrationSize: qInfo.n,
    exactFiniteSample: qInfo.exactFiniteSample,
    distributionFree: true,
    method: 'split-conformal',
    tags: ['MODEL', 'RULE'],
  };
}

/**
 * Evaluates empirical coverage of a split-conformal half-width on held-out { actual, pred } test pairs.
 */
export function evaluateConformalCoverage(testPairs = [], halfWidth, { minYield = 0, maxYield = Infinity } = {}) {
  if (!Array.isArray(testPairs) || !testPairs.length || !Number.isFinite(halfWidth) || halfWidth < 0) return null;
  let covered = 0;
  let n = 0;
  for (const p of testPairs) {
    const y = p?.actual ?? p?.yTrue ?? p?.y;
    const yh = p?.pred ?? p?.yPred ?? p?.yHat;
    if (typeof y !== 'number' || !Number.isFinite(y) || typeof yh !== 'number' || !Number.isFinite(yh)) continue;
    const lo = Math.max(minYield, yh - halfWidth);
    const hi = Math.min(maxYield, yh + halfWidth);
    if (y >= lo && y <= hi) covered++;
    n++;
  }
  return n ? { n, covered, empiricalCoverage: Math.round((covered / n) * 10000) / 10000 } : null;
}
