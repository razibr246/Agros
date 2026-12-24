// Opt-in Sentry error tracking, performance tracing, and error-only session replay.
// Active only when VITE_SENTRY_DSN is configured; sends no PII (sendDefaultPii: false).
// The library (about 400 kB with replay) loads after the first screen; an error caught before that waits in `early`.
let Sentry = null;
let started = false;
const early = [];

const onIdle = (f) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(f, { timeout: 4000 }) : setTimeout(f, 1500));

async function load(dsn) {
  try {
    const lib = await import('@sentry/react');
    lib.init({
      dsn,
      environment: import.meta.env.MODE || 'production',
      sendDefaultPii: false,
      integrations: [
        lib.browserTracingIntegration(),
        lib.replayIntegration({ maskAllText: true, blockAllMedia: true }),
      ],
      tracesSampleRate: 0.2,
      replaysSessionSampleRate: 0.0,
      replaysOnErrorSampleRate: 1.0,
    });
    Sentry = lib;
    window.removeEventListener('error', onError);
    window.removeEventListener('unhandledrejection', onRejection);
    for (const [error, extra] of early.splice(0)) lib.captureException(error, { extra });
  } catch { /* offline or blocked: the app runs without telemetry */ }
}

const keep = (error, extra) => { if (error && early.length < 10) early.push([error, extra]); };
const onError = (e) => keep(e.error, { early: true });
const onRejection = (e) => keep(e.reason, { early: true });

export function initSentry() {
  const dsn = import.meta.env?.VITE_SENTRY_DSN;
  if (started || !dsn) return false;
  started = true;
  window.addEventListener('error', onError);
  window.addEventListener('unhandledrejection', onRejection);
  if (document.readyState === 'complete') onIdle(() => load(dsn));
  else window.addEventListener('load', () => onIdle(() => load(dsn)), { once: true });
  return true;
}

export function captureAppError(error, context = {}) {
  if (!started || !error) return;
  if (!Sentry) return keep(error, context);
  try {
    Sentry.captureException(error, { extra: context });
  } catch { /* never let telemetry throw inside an error boundary */ }
}
