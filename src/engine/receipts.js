// Advice receipts: a W3C Verifiable Credential (Data Model 2.0) for each piece of advice the upazila office sends,
// signed with a Data Integrity proof in the eddsa-jcs-2022 cryptosuite (JSON Canonicalization Scheme, RFC 8785;
// Ed25519), checkable by anyone from a QR code, and recallable through a W3C Bitstring Status List.
// Idea from KrishiLoop (Apache-2.0); this code is our own, written to the W3C specs and tested against the
// vc-di-eddsa test vector (receipts.test.js).
//
// What a check can say: authentic (issued by this key and not altered), recalled (the office withdrew it, or a rule
// it rests on), or invalid. Never "correct": a signature proves who sent it and that it is unchanged, not that the
// advice is right. Pure apart from WebCrypto and CompressionStream, which browsers and Node 18+ both have.

const subtle = globalThis.crypto.subtle;
export const VC_V2 = 'https://www.w3.org/ns/credentials/v2';
export const RECEIPT_TYPE = 'AgrosAdviceReceipt';
export const STATUS_BITS = 131072; // 16 KiB, the minimum the Bitstring Status List spec recommends (herd privacy)
const XSD_DATETIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;

// ---------- RFC 8785 JSON Canonicalization Scheme
// Object keys sorted by UTF-16 code units; numbers and strings as ECMAScript's JSON.stringify writes them (which
// is what RFC 8785 specifies). Non-finite numbers and undefined are refused rather than silently dropped.
export function jcs(v) {
  if (v === null || typeof v === 'boolean') return JSON.stringify(v);
  if (typeof v === 'number') { if (!Number.isFinite(v)) throw new Error('JCS: number is not finite'); return JSON.stringify(v); }
  if (typeof v === 'string') return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(jcs).join(',')}]`;
  if (typeof v === 'object') {
    return `{${Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${jcs(v[k])}`).join(',')}}`;
  }
  throw new Error(`JCS: cannot canonicalize ${typeof v}`);
}

// ---------- base58btc (Bitcoin alphabet) and multikey
const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
export function b58encode(bytes) {
  const b = [...bytes]; let zeros = 0; while (zeros < b.length && b[zeros] === 0) zeros++;
  const digits = [];
  for (const byte of b) {
    let carry = byte;
    for (let j = 0; j < digits.length; j++) { carry += digits[j] << 8; digits[j] = carry % 58; carry = (carry / 58) | 0; }
    while (carry) { digits.push(carry % 58); carry = (carry / 58) | 0; }
  }
  return '1'.repeat(zeros) + digits.reverse().map((d) => B58[d]).join('');
}
export function b58decode(s) {
  let zeros = 0; while (zeros < s.length && s[zeros] === '1') zeros++;
  const bytes = [];
  for (const ch of s) {
    let carry = B58.indexOf(ch); if (carry < 0) throw new Error('base58: bad character');
    for (let j = 0; j < bytes.length; j++) { carry += bytes[j] * 58; bytes[j] = carry & 0xff; carry >>= 8; }
    while (carry) { bytes.push(carry & 0xff); carry >>= 8; }
  }
  return new Uint8Array([...new Array(zeros).fill(0), ...bytes.reverse()]);
}
const ED_PUB = [0xed, 0x01]; const ED_PRIV = [0x80, 0x26];
export const multikeyOf = (raw32) => `z${b58encode(new Uint8Array([...ED_PUB, ...raw32]))}`;
export function rawFromMultikey(mb, prefix = ED_PUB) {
  if (typeof mb !== 'string' || mb[0] !== 'z') throw new Error('not a base58btc multibase value');
  const b = b58decode(mb.slice(1));
  if (b.length !== 34 || b[0] !== prefix[0] || b[1] !== prefix[1]) throw new Error('not an Ed25519 multikey');
  return b.slice(2);
}
export const didKeyOf = (raw32) => { const mk = multikeyOf(raw32); return { did: `did:key:${mk}`, verificationMethod: `did:key:${mk}#${mk}` }; };
// A did:key verification method carries its own public key; anything else needs a resolver (did:web: the page fetches it).
export function keyFromDidKey(vm) {
  const m = /^did:key:(z[1-9A-HJ-NP-Za-km-z]+)#(z[1-9A-HJ-NP-Za-km-z]+)$/.exec(vm ?? '');
  if (!m || m[1] !== m[2]) throw new Error('not a did:key verification method');
  return rawFromMultikey(m[1]);
}

// ---------- keys (WebCrypto Ed25519)
const PKCS8_ED25519 = [0x30, 0x2e, 0x02, 0x01, 0x00, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70, 0x04, 0x22, 0x04, 0x20];
export const importPrivateSeed = (seed32) => subtle.importKey('pkcs8', new Uint8Array([...PKCS8_ED25519, ...seed32]), { name: 'Ed25519' }, true, ['sign']);
export const importPublicRaw = (raw32) => subtle.importKey('raw', new Uint8Array(raw32), { name: 'Ed25519' }, true, ['verify']);
export const seedFromSecretMultikey = (mb) => rawFromMultikey(mb, ED_PRIV);
export const hexToBytes = (h) => new Uint8Array(h.match(/../g).map((x) => parseInt(x, 16)));
export const bytesToHex = (b) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
export async function publicRawOf(privateKey) {
  const jwk = await subtle.exportKey('jwk', privateKey);
  return Uint8Array.from(atob(jwk.x.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (jwk.x.length % 4)) % 4)), (c) => c.charCodeAt(0));
}
// A fresh key pair, as a 32-byte seed (hex) the caller stores, and its did:key.
export async function newIssuerSeed() {
  const k = await subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
  const jwk = await subtle.exportKey('jwk', k.privateKey);
  const d = Uint8Array.from(atob(jwk.d.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (jwk.d.length % 4)) % 4)), (c) => c.charCodeAt(0));
  return bytesToHex(d);
}
// An issuer from a seed: { did, verificationMethod, privateKey, publicKeyMultibase }. did:web when a host is given.
export async function issuerFromSeed(seedHex, { webHost = null } = {}) {
  const privateKey = await importPrivateSeed(hexToBytes(seedHex));
  const raw = await publicRawOf(privateKey);
  const mk = multikeyOf(raw);
  if (webHost) return { did: `did:web:${webHost}`, verificationMethod: `did:web:${webHost}#key-1`, privateKey, publicKeyMultibase: mk };
  return { ...didKeyOf(raw), privateKey, publicKeyMultibase: mk };
}
// The DID document to publish at https://<host>/.well-known/did.json for a did:web issuer.
export const didWebDocument = (host, publicKeyMultibase) => ({
  '@context': ['https://www.w3.org/ns/did/v1', 'https://w3id.org/security/multikey/v1'],
  id: `did:web:${host}`,
  verificationMethod: [{ id: `did:web:${host}#key-1`, type: 'Multikey', controller: `did:web:${host}`, publicKeyMultibase }],
  assertionMethod: [`did:web:${host}#key-1`],
});

const sha256 = async (s) => new Uint8Array(await subtle.digest('SHA-256', new TextEncoder().encode(s)));
async function hashData(unsecured, proofConfig) {
  const [a, b] = await Promise.all([sha256(jcs(proofConfig)), sha256(jcs(unsecured))]);
  return new Uint8Array([...a, ...b]);
}
export const nowIso = (d = new Date()) => d.toISOString().replace(/\.\d{3}Z$/, 'Z');

// vc-di-eddsa 3.3.1 (Create Proof, eddsa-jcs-2022). The proof keeps the document's @context, as the spec requires.
export async function signDocument(doc, issuer, { created = nowIso() } = {}) {
  const proofConfig = { type: 'DataIntegrityProof', cryptosuite: 'eddsa-jcs-2022', created, verificationMethod: issuer.verificationMethod, proofPurpose: 'assertionMethod' };
  if (doc['@context']) proofConfig['@context'] = doc['@context'];
  const { proof: _drop, ...unsecured } = doc;
  const sig = new Uint8Array(await subtle.sign({ name: 'Ed25519' }, issuer.privateKey, await hashData(unsecured, proofConfig)));
  return { ...unsecured, proof: { ...proofConfig, proofValue: `z${b58encode(sig)}` } };
}

// vc-di-eddsa 3.3.2 (Verify Proof). resolveKey(verificationMethod) -> raw 32-byte public key (or a promise of one).
// Returns true or false; never throws on bad input.
export async function verifyDocument(secured, resolveKey = keyFromDidKey) {
  try {
    const proof = secured?.proof;
    if (!proof || proof.type !== 'DataIntegrityProof' || proof.cryptosuite !== 'eddsa-jcs-2022' || proof.proofPurpose !== 'assertionMethod') return false;
    if (typeof proof.proofValue !== 'string' || proof.proofValue[0] !== 'z' || !XSD_DATETIME.test(String(proof.created))) return false;
    const { proof: _p, ...unsecured } = secured;
    const { proofValue, ...options } = proof;
    if (options['@context']) {
      const want = [].concat(options['@context']); const have = [].concat(unsecured['@context']);
      if (want.some((c, i) => have[i] !== c)) return false;
      unsecured['@context'] = options['@context'];
    }
    const key = await importPublicRaw(await resolveKey(options.verificationMethod));
    return await subtle.verify({ name: 'Ed25519' }, key, b58decode(proofValue.slice(1)), await hashData(unsecured, options));
  } catch { return false; }
}

// ---------- Bitstring Status List (bit 0 is the left-most bit of byte 0)
async function gz(bytes, dir) {
  const stream = new Blob([bytes]).stream().pipeThrough(dir === 'in' ? new CompressionStream('gzip') : new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
const b64u = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4)), (c) => c.charCodeAt(0));
function b64uBig(bytes) { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
export const encodeBits = async (bits) => `u${b64uBig(await gz(bits, 'in'))}`;
export const decodeBits = async (s) => gz(unb64u(String(s).slice(1)), 'out');
export const getBit = (bits, i) => Boolean(bits[i >> 3] & (0x80 >> (i % 8)));
export function setBit(bits, i, on = true) { const m = 0x80 >> (i % 8); bits[i >> 3] = on ? bits[i >> 3] | m : bits[i >> 3] & ~m; return bits; }
export const emptyBits = () => new Uint8Array(STATUS_BITS / 8);

export const statusEntry = (listUrl, index) => ({
  id: `${listUrl}#${index}`, type: 'BitstringStatusListEntry', statusPurpose: 'revocation', statusListIndex: String(index), statusListCredential: listUrl,
});
export async function statusListCredential(listUrl, bits, issuer, validFrom = nowIso()) {
  return signDocument({
    '@context': [VC_V2], id: listUrl, type: ['VerifiableCredential', 'BitstringStatusListCredential'], issuer: issuer.did, validFrom,
    credentialSubject: { id: `${listUrl}#list`, type: 'BitstringStatusList', statusPurpose: 'revocation', encodedList: await encodeBits(bits) },
  }, issuer);
}

// ---------- the advice receipt
const short = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
// adv: an advisory from the store ({ id, text, to:[...], at, request?, triage?, weather?, cluster?, upazila? }).
// office: { bn, en } name of the issuing office. rules: [{ id, version }] the advice rests on (may be empty).
// The receipt names how many farmers it went to, never who.
export function receiptBody(adv, { office, upazila, rules = [], basis = null, validUntil = null } = {}) {
  const kind = adv.request ? 'reply' : adv.triage ? 'triage' : adv.weather ? 'weather' : adv.cluster ? 'hotspot' : adv.upazila ? 'upazila' : 'advice';
  return {
    '@context': [VC_V2],
    id: `urn:agros:advice:${adv.id}`,
    type: ['VerifiableCredential', RECEIPT_TYPE],
    validFrom: `${String(adv.at).slice(0, 10)}T00:00:00Z`,
    ...(validUntil ? { validUntil } : {}),
    credentialSubject: {
      type: 'Advice', kind, text: short(adv.text, 1200), recipients: Array.isArray(adv.to) ? adv.to.length : null,
      office: { bn: short(office?.bn, 80), en: short(office?.en, 80) }, upazila: upazila ?? adv.upazila ?? null,
      rules: rules.map((r) => ({ id: String(r.id), version: String(r.version ?? '1') })), basis,
      reviewedBy: 'officer', // sent from the officer's screen: a person approved this text
    },
  };
}
export async function issueReceipt(adv, issuer, opts = {}) {
  const body = receiptBody(adv, opts);
  if (opts.status) body.credentialStatus = opts.status;
  return signDocument({ ...body, issuer: issuer.did }, issuer);
}

// The verdict a person sees. fetchStatus(listUrl) -> a status list credential (or null when it cannot be reached);
// recalledRules: Set of "id@version" the office has withdrawn.
// trustedIssuers: Set of issuer DIDs the checker accepts. A did:key carries its own public key, so a valid signature
// alone proves nothing about who signed: without a trusted list every receipt is refused ('no-trust-list').
export async function verifyReceipt(cred, { resolveKey = keyFromDidKey, fetchStatus = null, recalledRules = new Set(), now = new Date(), trustedIssuers = null } = {}) {
  try {
    if (!cred || ![].concat(cred.type).includes(RECEIPT_TYPE)) return { status: 'invalid', reason: 'not-a-receipt' };
    if (!(trustedIssuers instanceof Set)) return { status: 'invalid', reason: 'no-trust-list' };
    if (typeof cred.issuer !== 'string' || !trustedIssuers.has(cred.issuer)) return { status: 'invalid', reason: 'unknown-issuer' };
    if (!String(cred.proof?.verificationMethod ?? '').startsWith(`${cred.issuer}#`)) return { status: 'invalid', reason: 'key-not-issuer' };
    if (!(await verifyDocument(cred, resolveKey))) return { status: 'invalid', reason: 'signature' };
    if (Date.parse(cred.validFrom) > now.getTime() + 86400000) return { status: 'invalid', reason: 'not-yet-valid' };
    const st = cred.credentialStatus;
    let statusChecked = false; // a receipt without a recall-list entry cannot be checked for recall
    if (st && fetchStatus) {
      if (st.type !== 'BitstringStatusListEntry' || st.statusPurpose !== 'revocation') return { status: 'invalid', reason: 'status-entry' };
      const list = await fetchStatus(st.statusListCredential);
      if (list) {
        const sub = list.credentialSubject ?? {};
        if (!(await verifyDocument(list, resolveKey)) || list.issuer !== cred.issuer || sub.type !== 'BitstringStatusList' || sub.statusPurpose !== 'revocation') {
          return { status: 'invalid', reason: 'status-list' };
        }
        const bits = await decodeBits(sub.encodedList);
        const i = Number(st.statusListIndex);
        if (!Number.isInteger(i) || i < 0 || i >= bits.length * 8) return { status: 'invalid', reason: 'status-index' };
        if (getBit(bits, i)) return { status: 'recalled', reason: 'withdrawn', cred };
        statusChecked = true;
      }
    }
    const pulled = (cred.credentialSubject?.rules ?? []).filter((r) => recalledRules.has(`${r.id}@${r.version}`));
    if (pulled.length) return { status: 'recalled', reason: 'rule', rules: pulled, cred };
    const expired = Boolean(cred.validUntil) && Date.parse(cred.validUntil) < now.getTime();
    return { status: 'authentic', reason: 'signed-unaltered', expired, statusChecked, cred };
  } catch { return { status: 'invalid', reason: 'unreadable' }; }
}

// ---------- QR / link packing: gzip + base64url of the JSON, so a receipt fits a QR code (about 700 characters)
export const packReceipt = async (cred) => b64uBig(await gz(new TextEncoder().encode(JSON.stringify(cred)), 'in'));
export async function unpackReceipt(s) {
  try { return JSON.parse(new TextDecoder().decode(await gz(unb64u(String(s).trim()), 'out'))); } catch { return null; }
}
// A short code for SMS and phone calls: the first 10 base32 characters of the receipt's proof value hash.
export async function shortCode(cred) {
  const h = await sha256(cred?.proof?.proofValue ?? '');
  const A = 'ABCDEFGHJKMNPQRSTVWXYZ23456789'; let out = '';
  for (let i = 0; i < 10; i++) out += A[h[i] % A.length];
  return `${out.slice(0, 5)}-${out.slice(5)}`;
}
export { b64u, unb64u };
