// The last safety net: if anything above the pages fails (the app's state, a layout), show a plain message
// in the active language with a way out instead of a blank screen. Each page also has its own (PageError in App.jsx).
// Out-of-date app files (a new version deployed, or the dev server rebuilt its packages while the tab was open) are
// cured by a fresh load, so that case reloads once on its own (engine/staleCode.js) and saved work is never touched.
// The ways out, mildest first: reload; refresh the app files (offline copy and caches, saved work kept); reset demo data.
import { Component } from 'react';
import { STORAGE_PREFIX } from '../config/brand';
import { isStaleCodeError, shouldAutoReload, errorSummary, AUTO_RELOAD_KEY } from '../engine/staleCode';
import { captureAppError } from '../lib/sentry';

function activeLang() {
  try {
    const docLang = typeof document !== 'undefined' ? document.documentElement.lang : '';
    if (docLang === 'bn' || docLang === 'en') return docLang;
    const saved = typeof localStorage !== 'undefined' ? localStorage.getItem(`${STORAGE_PREFIX}.lang`) : null;
    return saved === 'bn' ? 'bn' : 'en';
  } catch {
    return 'en';
  }
}

/** Drop the offline copy (service worker and its caches) and load the newest files. localStorage is not touched. */
export async function refreshAppFiles() {
  try {
    const regs = (await navigator.serviceWorker?.getRegistrations?.()) ?? [];
    await Promise.all(regs.map((r) => r.unregister()));
  } catch { /* no service worker */ }
  try {
    const keys = (await window.caches?.keys?.()) ?? [];
    await Promise.all(keys.map((k) => window.caches.delete(k)));
  } catch { /* no Cache Storage */ }
  try { sessionStorage.removeItem(AUTO_RELOAD_KEY); } catch { /* storage unavailable */ }
  window.location.reload();
}

const btn = { height: 44, padding: '0 22px', borderRadius: 999, fontWeight: 600, fontSize: 15, cursor: 'pointer' };

export default class AppError extends Component {
  constructor(p) { super(p); this.state = { failed: false, error: null, reloading: false, busy: false }; }
  static getDerivedStateFromError(error) { return { failed: true, error }; }
  componentDidCatch(err, info) {
    console.error('Agros stopped:', err, info?.componentStack); // eslint-disable-line no-console
    captureAppError(err, { componentStack: info?.componentStack });
    if (!isStaleCodeError(err)) return;
    let last = null;
    try { last = sessionStorage.getItem(AUTO_RELOAD_KEY); } catch { /* storage unavailable */ }
    if (!shouldAutoReload(last)) return; // already tried once: show the screen instead of looping
    try { sessionStorage.setItem(AUTO_RELOAD_KEY, String(Date.now())); } catch { /* storage unavailable */ }
    this.setState({ reloading: true });
    window.location.reload();
  }
  render() {
    if (!this.state.failed) return this.props.children;
    const bn = activeLang() === 'bn';
    const stale = isStaleCodeError(this.state.error);
    const detail = errorSummary(this.state.error);
    const reset = () => {
      const msg = bn
        ? 'নমুনা তথ্য মুছে শুরু করবেন? আপনার সংরক্ষিত কাজও মুছে যাবে।'
        : 'Clear saved demo data and restart? Your saved work will also be deleted.';
      if (!window.confirm(msg)) return;
      try { Object.keys(localStorage).filter((k) => k.includes('.demo.')).forEach((k) => localStorage.removeItem(k)); } catch { /* storage unavailable */ }
      window.location.replace(window.location.pathname);
    };
    const refresh = () => { this.setState({ busy: true }); refreshAppFiles(); };

    if (this.state.reloading) {
      return (
        <div role="status" style={{ fontFamily: 'system-ui, sans-serif', maxWidth: 520, margin: '18vh auto', padding: 24, textAlign: 'center', color: '#55615a' }}>
          {bn ? 'নতুন সংস্করণ খোলা হচ্ছে…' : 'Opening the new version…'}
        </div>
      );
    }
    return (
      <div role="alert" style={{ fontFamily: 'system-ui, sans-serif', maxWidth: 560, margin: '12vh auto', padding: 24, textAlign: 'center', lineHeight: 1.6 }}>
        <p style={{ fontSize: 22, fontWeight: 700 }}>
          {stale
            ? (bn ? 'অ্যাপের নতুন সংস্করণ এসেছে' : 'A new version of the app is here')
            : (bn ? 'কিছু একটা ঠিকমতো চলেনি' : 'Something went wrong')}
        </p>
        <p style={{ color: '#55615a' }}>
          {stale
            ? (bn ? 'এই ট্যাবে পুরোনো ফাইল রয়ে গেছে। “অ্যাপ হালনাগাদ করুন” চাপুন — আপনার সংরক্ষিত কাজ থাকবে।'
              : 'This tab still holds old files. Press “Update the app” — your saved work stays.')
            : (bn ? 'পাতাটি আবার খুলুন। না হলে অ্যাপ হালনাগাদ করুন; এতে আপনার সংরক্ষিত কাজ থাকে। শেষ উপায় হিসেবে নমুনা তথ্য শুরুর অবস্থায় ফিরিয়ে দিন।'
              : 'Reload the page. If that does not help, update the app; your saved work stays. As a last resort, reset the demo data.')}
        </p>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 20, flexWrap: 'wrap' }}>
          {stale ? (
            <button type="button" onClick={refresh} disabled={this.state.busy} style={{ ...btn, border: 0, background: '#2f6b33', color: '#fff' }}>
              {bn ? 'অ্যাপ হালনাগাদ করুন' : 'Update the app'}
            </button>
          ) : (
            <>
              <button type="button" onClick={() => window.location.reload()} style={{ ...btn, border: 0, background: '#2f6b33', color: '#fff' }}>{bn ? 'আবার খুলুন' : 'Reload page'}</button>
              <button type="button" onClick={refresh} disabled={this.state.busy} style={{ ...btn, border: '1px solid #2f6b33', background: '#fff', color: '#2f6b33' }}>{bn ? 'অ্যাপ হালনাগাদ করুন' : 'Update the app'}</button>
              <button type="button" onClick={reset} style={{ ...btn, border: '1px solid #c9d3cc', background: '#fff', color: '#7a2e2e' }}>{bn ? 'নমুনা তথ্য মুছুন' : 'Reset demo data'}</button>
            </>
          )}
        </div>
        {detail && (
          <details style={{ marginTop: 22, fontSize: 13, color: '#55615a', textAlign: 'left' }}>
            <summary style={{ cursor: 'pointer', textAlign: 'center' }}>{bn ? 'ত্রুটির বিবরণ (দলকে জানাতে)' : 'Error details (to report)'}</summary>
            <code style={{ display: 'block', marginTop: 8, padding: 10, borderRadius: 8, background: '#f1f4f2', wordBreak: 'break-word', fontSize: 12 }}>{detail}</code>
          </details>
        )}
      </div>
    );
  }
}
