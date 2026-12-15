// Signed advice receipts in the browser demo (rules and crypto: src/engine/receipts.js).
// The key is made on this device and kept in localStorage: it is a DEMO key, not any office's real key, so every
// receipt it signs names the office with "(demo)". The recall list lives on this device too, so a receipt checked on
// another phone says the recall list could not be read (statusChecked: false) rather than calling it current.
// Idea credited to KrishiLoop (Apache-2.0); no KrishiLoop code is used.
import { STORAGE_PREFIX } from '../config/brand.js';
import {
  newIssuerSeed, issuerFromSeed, issueReceipt, verifyReceipt, statusEntry, statusListCredential, emptyBits, setBit,
  getBit, encodeBits, decodeBits, packReceipt, unpackReceipt, shortCode,
} from '../engine/receipts.js';

const KEY = `${STORAGE_PREFIX}:receipts`;
export const DEMO_STATUS_LIST = 'urn:agros:status-list:demo';

const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { return {}; } };
const write = (v) => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* storage full or blocked */ } };

let issuerP = null;
export function demoIssuer() {
  if (!issuerP) {
    issuerP = (async () => {
      const st = read();
      if (!st.seed) { st.seed = await newIssuerSeed(); st.next = 0; st.bits = await encodeBits(emptyBits()); st.issued = {}; write(st); }
      return issuerFromSeed(st.seed);
    })().catch((e) => { issuerP = null; throw e; });
  }
  return issuerP;
}

export const receiptsSupported = () => typeof crypto !== 'undefined' && Boolean(crypto.subtle) && typeof CompressionStream !== 'undefined';

// Sign one advisory. Returns { cred, code, index } or null when this browser cannot sign (no Ed25519 in WebCrypto).
export async function signAdvisory(adv, upz) {
  if (!receiptsSupported()) return null;
  try {
    const issuer = await demoIssuer();
    const st = read();
    const index = st.issued?.[adv.id] ?? st.next ?? 0;
    const name = upz?.name ?? { bn: '', en: '' };
    const office = { bn: `উপজেলা কৃষি অফিস, ${name.bn} (ডেমো)`, en: `Upazila Agriculture Office, ${name.en} (demo)` };
    const cred = await issueReceipt(adv, issuer, { office, upazila: upz?.id ?? adv.upazila ?? null, status: statusEntry(DEMO_STATUS_LIST, index) });
    const code = await shortCode(cred);
    const st2 = read();
    st2.issued = { ...(st2.issued ?? {}), [adv.id]: index };
    st2.next = Math.max(st2.next ?? 0, index + 1);
    st2.codes = { ...(st2.codes ?? {}), [code]: await packReceipt(cred) };
    write(st2);
    return { cred, code, index };
  } catch { return null; }
}

async function bits() { const st = read(); return st.bits ? decodeBits(st.bits) : emptyBits(); }
export async function isRecalled(index) { return getBit(await bits(), index); }
// Withdraw (or restore) one receipt on this device's recall list. The officer's own action; nothing is deleted.
export async function setRecalled(index, on = true) {
  const b = setBit(await bits(), index, on);
  const st = read(); st.bits = await encodeBits(b); write(st);
}

// The signed status list this device publishes, for verifyReceipt's fetchStatus.
async function fetchStatus(url) {
  if (url !== DEMO_STATUS_LIST || !read().seed) return null;
  return statusListCredential(DEMO_STATUS_LIST, await bits(), await demoIssuer());
}

// Read what a person pasted or scanned: a verify link, a packed receipt, the receipt JSON, or a short code
// (a short code is found only on the device that signed it).
export async function readReceiptInput(input) {
  const t = String(input ?? '').trim();
  if (!t) return null;
  const m = t.match(/[?&]r=([A-Za-z0-9_-]+)/);
  if (m) return unpackReceipt(m[1]);
  if (t.startsWith('{')) { try { return JSON.parse(t); } catch { return null; } }
  const code = t.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length === 10) { const packed = read().codes?.[`${code.slice(0, 5)}-${code.slice(5)}`]; return packed ? unpackReceipt(packed) : null; }
  return unpackReceipt(t);
}

// Only keys this checker knows are trusted: here, this device's own demo key. A real deployment adds the offices'
// did:web identities, resolved from an allow-listed host, never a key taken from the receipt itself.
export async function checkReceipt(cred) {
  const trusted = new Set(read().seed ? [(await demoIssuer()).did] : []);
  return verifyReceipt(cred, { fetchStatus, trustedIssuers: trusted });
}

export const verifyLink = (packed) => `${location.origin}${location.pathname}#/verify?r=${packed}`;
export { packReceipt, shortCode };
