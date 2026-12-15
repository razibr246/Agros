// Opt-in Sentry error tracking, performance tracing, and error-only session replay.
// Active only when VITE_SENTRY_DSN is configured; sends no PII (sendDefaultPii: false).
import * as Sentry from '@sentry/react';

let initialized = false;

export function initSentry() {
  if (initialized) return false;
  const dsn = import.meta.env?.VITE_SENTRY_DSN;
  if (!dsn) return false;
  Sentry.init({
    dsn,
    environment: import.meta.env.MODE || 'production',
    sendDefaultPii: false,
    integrations: [
      Sentry.browserTracingIntegration(),
      Sentry.replayIntegration({ maskAllText: true, blockAllMedia: true }),
    ],
    tracesSampleRate: 0.2,
    replaysSessionSampleRate: 0.0,
    replaysOnErrorSampleRate: 1.0,
  });
  initialized = true;
  return true;
}

export function captureAppError(error, context = {}) {
  if (!initialized || !error) return;
  try {
    Sentry.captureException(error, { extra: context });
  } catch { /* never let telemetry throw inside an error boundary */ }
}
