// Fetching pages of the Bangladesh national portal (*.gov.bd) from Node.
// Several gov.bd servers leave Sectigo's intermediate certificate out of their chain. Browsers fetch it from the
// address the certificate names (AIA); we do the same and keep verifying the chain with Node's own roots plus that
// one certificate. TLS checks are never turned off.
import https from 'node:https';
import tls from 'node:tls';

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const UA = 'Mozilla/5.0 (Agros open-data refresh)';
const AIA = ['http://crt.sectigo.com/SectigoPublicServerAuthenticationCADVR36.crt'];
const DOWN = /<title>\s*(Server Error|Site is not available)/i;
let extraCa = null;

async function intermediates() {
  if (extraCa) return extraCa;
  extraCa = [];
  for (const u of AIA) {
    const der = Buffer.from(await (await fetch(u, { signal: AbortSignal.timeout(20000) })).arrayBuffer());
    extraCa.push(`-----BEGIN CERTIFICATE-----\n${der.toString('base64').match(/.{1,64}/g).join('\n')}\n-----END CERTIFICATE-----\n`);
  }
  return extraCa;
}

async function getWithIntermediate(url, hops = 4, allow = null) {
  if (allow && !allow(url)) return null;
  const ca = [...tls.rootCertificates, ...(await intermediates())];
  return new Promise((resolve, reject) => {
    const req = https.get(url, { ca, headers: { 'User-Agent': UA }, timeout: 40000 }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && hops > 0) {
        res.resume(); resolve(getWithIntermediate(new URL(res.headers.location, url).href, hops - 1, allow)); return;
      }
      const chunks = []; res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve(res.statusCode < 400 ? Buffer.concat(chunks).toString('utf8') : null));
    });
    req.on('timeout', () => req.destroy(new Error('timeout'))); req.on('error', reject);
  });
}

// The page's HTML, or null when the site does not exist, says it is unavailable, or keeps failing.
// `allow(url)`: refuses a page that a redirect brings from somewhere else
export async function getGovBd(url, tries = 3, allow = null) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(40000) });
      if (allow && !allow(r.url || url)) return null;
      const t = await r.text();
      if (r.ok && !DOWN.test(t)) return t;
      if (r.status === 404 || /Site is not available/i.test(t)) return null;
    } catch (e) {
      const why = `${e.cause?.code} ${e.cause?.message}`;
      if (/ENOTFOUND|EAI_AGAIN/.test(why) && i >= 1) return null; // no such host: the office has no site
      if (/certificate|UNABLE_TO_VERIFY/i.test(why)) {
        const t = await getWithIntermediate(url, 4, allow).catch(() => null);
        if (t && !DOWN.test(t)) return t;
        if (t && /Site is not available/i.test(t)) return null;
      }
    }
    await sleep(1500 * (i + 1));
  }
  return null;
}

const ENT = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
export const decode = (s) => s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => e[0] === '#'
  ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : +e.slice(1)) : (ENT[e] ?? m));
// Visible text of an HTML fragment, one line.
export const text = (s) => decode(String(s).replace(/<wbr\s*\/?>/gi, '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
export const bnToAscii = (s) => String(s).replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d));

// Run fn over items with at most n at a time; results in item order.
export async function pool(items, n, fn) {
  const out = new Array(items.length); let next = 0;
  await Promise.all(Array.from({ length: n }, async () => {
    while (next < items.length) { const i = next++; out[i] = await fn(items[i], i); }
  }));
  return out;
}
