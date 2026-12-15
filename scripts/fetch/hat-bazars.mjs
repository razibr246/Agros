// হাট-বাজার (hats and bazars) of the seven upazilas, union by union, from the government's own web portals
// (bangladesh.gov.bd national portal): each upazila portal's হাটবাজার list and each union portal's হাট-বাজার page.
// Names are kept exactly as the portal spells them (numbering and trailing punctuation removed only); lease value,
// area and managing office only when the upazila list gives them, verbatim. A market is placed in one of our unions
// only when the source says so: the union portal it is listed on, or a "<name> ইউনিয়ন" / municipality named in the
// row. Nothing is guessed: a union whose portal could not be found or lists nothing is reported as such.
// Writes src/data/market/hat_bazars.json. Run: node scripts/fetch/hat-bazars.mjs   (about 2 minutes)
import { readFileSync, writeFileSync } from 'node:fs';
import https from 'node:https';
import tls from 'node:tls';
import { unionsOf } from '../../src/data/demo.js';
import { UPAZILAS } from '../../src/data/upazilas.js';

const ROOT = new URL('../../', import.meta.url);
const OUT = new URL('src/data/market/hat_bazars.json', ROOT);

// Each upazila: its portal, extra list pages the portal links from its menu, the spellings of its own name (used to
// check a union portal belongs to it, and stripped before matching union names in an address), and the union
// portals by our union id. null = no portal found for that union (checked by hand, Dec 2026).
const PLACES = {
  dhamrai: {
    portal: 'dhamrai.dhaka.gov.bd', extra: [], names: ['ধামরাই'],
    unions: { Chauhat: 'chauhatup.dhaka.gov.bd', Amta: 'amtaup.dhaka.gov.bd', Balia: 'baliaup.dhaka.gov.bd',
      Gangutia: 'gangutiaup.dhaka.gov.bd', Jadabpur: 'jadabpurup.dhaka.gov.bd', Baisakanda: 'baisakandaup.dhaka.gov.bd',
      Kushura: 'kushuraup.dhaka.gov.bd', Sanora: 'sanoraup.dhaka.gov.bd', 'Suti Para': 'sutiparaup.dhaka.gov.bd',
      Suapur: 'suapurup.dhaka.gov.bd', Nannar: 'nannarup.dhaka.gov.bd', Bhararia: null, Sombhag: 'sombhagup.dhaka.gov.bd',
      Dhamrai: 'dhamraiup.dhaka.gov.bd', Kulla: 'kullaup.dhaka.gov.bd', Rowail: 'rowailup.dhaka.gov.bd' },
  },
  godagari: {
    portal: 'godagari.rajshahi.gov.bd', extra: ['/pages/static-pages/697f6e0535ce18e1c06b3909'], names: ['গোদাগাড়ী', 'গদাগাড়ী'],
    unions: { Deopara: null, Pakri: 'pakriup.rajshahi.gov.bd', Rishikul: 'risikulup.rajshahi.gov.bd',
      'Char Ashariadaha': 'asariadahaup.rajshahi.gov.bd', Mohanpur: 'mohonpurup.rajshahi.gov.bd',
      Gogram: 'gogramup.rajshahi.gov.bd', Matikata: 'matikataup.rajshahi.gov.bd', Godagari: 'godagariup.rajshahi.gov.bd',
      Basudebpur: 'basudebpurup.rajshahi.gov.bd' },
  },
  sitakunda: {
    portal: 'sitakunda.chittagong.gov.bd', extra: [], names: ['সীতাকুণ্ড', 'সীতাকুন্ড'],
    unions: { Banshbaria: 'banshbariaup.chittagong.gov.bd', Barabkunda: 'barabkundaup.chittagong.gov.bd',
      Bariadyala: 'baraiyadhalaup.chittagong.gov.bd', Bhatiari: 'bhatiariup.chittagong.gov.bd',
      Kumira: 'kumiraup.chittagong.gov.bd', Muradpur: 'muradpurup.chittagong.gov.bd', Saidpur: 'syedpurup.chittagong.gov.bd',
      Salimpur: 'salimpurup.chittagong.gov.bd', Sonaichhari: 'sonaichhariup.chittagong.gov.bd' },
  },
  dacope: {
    portal: 'dacope.khulna.gov.bd', extra: [], names: ['দাকোপ'],
    unions: { Bajua: 'bajuaup.khulna.gov.bd', Banishanta: 'banishantaup.khulna.gov.bd', Dacope: null, Kailasganj: null,
      Kamarkhola: 'kamarkholaup.khulna.gov.bd', Laudubi: null, Pankhali: 'pankhaliup.khulna.gov.bd',
      Sutarkhali: 'sutarkhaliup.khulna.gov.bd', Tildanga: 'tildangaup.khulna.gov.bd' },
  },
  bakerganj: {
    portal: 'bakerganj.barisal.gov.bd', extra: [], names: ['বাকেরগঞ্জ'],
    unions: { 'Bhar Pasha': 'bharpashaup.barisal.gov.bd', 'Char Amaddi': 'charamaddiup.barisal.gov.bd', Charadi: null,
      Darial: 'darialup.barisal.gov.bd', Dudhal: 'dudhalup.barisal.gov.bd', Faridpur: 'faridpurup.barisal.gov.bd',
      Garuria: 'garuriaup.barisal.gov.bd', Kabai: 'kabaiup.barisal.gov.bd', Kalaskati: null, Nalua: 'naluaup.barisal.gov.bd',
      Niamati: 'niamotiup.barisal.gov.bd', 'Padri Shibpur': 'padreeshibpurup.barisal.gov.bd',
      Rangasree: 'rangasreeup.barisal.gov.bd' },
  },
  gangachara: {
    portal: 'gangachara.rangpur.gov.bd', extra: ['/pages/static-pages/69773757c4774958d7c0eadd'], names: ['গংগাচড়া', 'গঙ্গাচড়া'],
    unions: { 'Alam Biditar': 'alambiditorup.rangpur.gov.bd', Barabil: 'borobilup.rangpur.gov.bd',
      Betgari: 'betgariup.rangpur.gov.bd', Gajaghanta: 'gojoghontaup.rangpur.gov.bd', Gangachara: 'gongachoraup.rangpur.gov.bd',
      Khaleya: null, Kolkanda: 'kolcondoup.rangpur.gov.bd', Lakshmitari: 'lakkhitariup.rangpur.gov.bd',
      Marania: 'morneyaup.rangpur.gov.bd', Nohali: 'nohaliup.rangpur.gov.bd' },
  },
  gowainghat: {
    portal: 'gowainghat.sylhet.gov.bd', extra: [], names: ['গোয়াইনঘাট', 'গোয়াইনঘাট'],
    unions: { Alirgaon: 'alirgaonup.sylhet.gov.bd', Fatehpur: null /* fatehpurup.sylhet.gov.bd is "৫ নং ফতেপুর"; Gowainghat's list has ০৬ নং ফতেপুর: another upazila's */, Lengura: 'lenguraup.sylhet.gov.bd',
      Nandirgaon: 'nandirgaonup.sylhet.gov.bd', 'Paschim Jaflong': 'paschimjaflongup.sylhet.gov.bd',
      'Purba Jaflong': 'purbajaflongup.sylhet.gov.bd', Rustampur: 'rustampurup.sylhet.gov.bd', Towakul: 'towakulup.sylhet.gov.bd' },
  },
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const AIA = ['http://crt.sectigo.com/SectigoPublicServerAuthenticationCADVR36.crt'];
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
async function getWithIntermediate(url, hops = 4) {
  const ca = [...tls.rootCertificates, ...(await intermediates())];
  return new Promise((resolve, reject) => {
    const req = https.get(url, { ca, headers: { 'User-Agent': 'Mozilla/5.0 (Agros data refresh)' }, timeout: 40000 }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && hops > 0) {
        res.resume(); resolve(getWithIntermediate(new URL(res.headers.location, url).href, hops - 1)); return;
      }
      const chunks = []; res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve(res.statusCode < 400 ? Buffer.concat(chunks).toString('utf8') : null));
    });
    req.on('timeout', () => req.destroy(new Error('timeout'))); req.on('error', reject);
  });
}
async function get(url, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (Agros data refresh)' }, signal: AbortSignal.timeout(40000) });
      const t = await r.text();
      if (r.ok && !/<title>\s*(Server Error|Site is not available)/i.test(t)) return t;
      if (/Site is not available/i.test(t)) return null;
    } catch (e) {
      // several gov.bd servers leave Sectigo's intermediate out of the chain; browsers fetch it from the address the
      // certificate names (AIA), so do the same and keep checking the chain, with Node's own roots plus that one
      if (/certificate|UNABLE_TO_VERIFY/i.test(`${e.cause?.code} ${e.cause?.message}`)) {
        const t = await getWithIntermediate(url).catch(() => null);
        if (t && !/<title>\s*(Server Error|Site is not available)/i.test(t)) return t;
        if (t && /Site is not available/i.test(t)) return null;
      }
    }
    await sleep(1500 * (i + 1));
  }
  return null;
}

const ENT = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decode = (s) => s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => e[0] === '#'
  ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1)) : (ENT[e] ?? m));
const text = (h) => decode(h.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim().normalize('NFC');
const rows = (h) => [...h.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)]
  .map((r) => [...r[1].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((c) => text(c[1])));
// the page's own body: <rt-renderer> holds it (also base64 in encoded-content); the update line says when it changed
const bodies = (h) => [...h.matchAll(/<rt-renderer[^>]*>([\s\S]*?)<\/rt-renderer>/gi)].map((m) => m[1]);
const updated = (h) => text(h.match(/কনটেন্টটি শেষ হাল-নাগাদ করা হয়েছে:([^<]*)/)?.[1] ?? '') || null;

// Words that make a line a heading or a sentence about markets, not a market's name.
const NOT_A_NAME = /(তালিকা|কমিটি|ইজারা|সভাপতি|সম্পাদক|ইউনিয়ন|উপজেলা|জেলা|ওয়ার্ড|ওয়ার্ড|সংখ্যা|মোট|নামঃ|নাম:|অবস্থান|পরিচালনা|^হাট[\s-]?বাজার$|^হাট$|^বাজার$|^হাটের নাম|^বাজারের নাম|পর্যন্ত|হয়ে থাকে|বসে|^[০-৯0-9])/u;
// a label, not a name: "সরকারী হাট", "বাজার ৩ টি", "স্থানীয় সৃষ্ট বাজার"
const GENERIC = /^((বে)?সরকার[িী]|স্থানীয়( সৃষ্ট)?)\s*(হাট|বাজার)$|[০-৯0-9]\s*টি$|বাজারের নাম|জমির পরিমান/u;
const clean = (s) => s.normalize('NFC')
  .replace(/^[\s(]*([০-৯0-9]{1,3}|[ক-হ])[\s.।)/:,-]+/u, '') // leading "১।", "০১.", "(১)"
  .replace(/^[\s:ঃ-]+|[\s.,।;:ঃ-]+$/gu, '').replace(/\s+/g, ' ').trim();
// Pull market names out of free text: split on numbering, commas and line breaks; keep short pieces that name a
// হাট or বাজার (or the portal's own "<x>হাট" spelling).
function namesIn(raw) {
  const out = [];
  const parts = raw.replace(/<\/(p|li|div|td|tr)>|<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ' ');
  for (const line of decode(parts).split(/\n|(?=\s?[(]?[০-৯0-9]{1,2}\s?[।.)])|[,;]|\s-\s|হাটবাজারের নামঃ|হাটবাজারের নাম:/u)) {
    const s = clean(line);
    if (!s || s.length > 40 || !/(হাট|বাজার)/u.test(s) || NOT_A_NAME.test(s)) continue;
    out.push(s);
  }
  return out;
}

// Comparable form of a Bangla name: no spaces or hyphens, long/short vowels and nukta letters folded.
export const fold = (s) => s.normalize('NFC').replace(/[\s\-–.]/g, '').replace(/ী/g, 'ি').replace(/ূ/g, 'ু')
  .replace(/ড়/g, 'ড').replace(/ঢ়/g, 'ঢ').replace(/য়/g, 'য').replace(/ণ/g, 'ন').replace(/ঙ্গ/g, 'ংগ').replace(/ং/g, 'ঙ')
  .replace(/ৈ/g, 'ই').replace(/ো/g, '').replace(/[ঃ।]/g, '');

// Which of our unions a row of an upazila list names: "<name> ইউনিয়ন", or a municipality; the upazila's own name is
// stripped first, so an address ending "…, ধামরাই" does not put a market in Dhamrai union.
// Looser form for matching a union's name: vowel signs dropped and ড়/ঢ়/র treated alike, since the portals spell
// the same union several ways (রুস্তুমপুর / রুস্তমপুর, গারুরীয়া / গারুড়িয়া). Unions within one upazila stay distinct.
const skel = (s) => fold(s).replace(/[ািীুূৃেৈোৌ্]/g, '').replace(/[ডঢ]/g, 'র');

function unionOfRow(rowText, upz) {
  let t = rowText;
  for (const n of PLACES[upz].names) t = t.split(n).join(' ');
  const unions = unionsOf(upz);
  const said = [...t.matchAll(/([^\s,।০-৯0-9]+(?:\s[^\s,।০-৯0-9]+)?)\s*ইউনিয়ন/gu)].map((m) => m[1].replace(/^(নং|হাট|বাজার)\s*/u, '').trim()).filter(Boolean);
  for (const s of said) {
    const u = unions.find((x) => skel(s).endsWith(skel(x.bn)) && !/পৌরসভা/u.test(x.bn));
    if (u) return { unionId: u.id, unionText: `${s} ইউনিয়ন` };
  }
  if (/পৌরসভা/u.test(rowText)) {
    const u = unions.find((x) => /পৌরসভা/u.test(x.bn) && fold(rowText).includes(fold(x.bn.replace(' পৌরসভা', ''))) );
    if (u) return { unionId: u.id, unionText: u.bn };
  }
  return said.length ? { unionId: null, unionText: `${said[0]} ইউনিয়ন` } : { unionId: null, unionText: null };
}

// Every row of a paged হাটবাজার list (/pages/hatbazar?page=N), with the column headers it gives.
async function listRows(base) {
  const all = []; const seen = new Set();
  for (let p = 1; p <= 12; p++) {
    let h = null;
    // the portal sometimes answers without its table; ask again before taking "no rows" as the answer
    for (let i = 0; i < 3 && !(h && /<table/i.test(h)); i++) { if (i) await sleep(2500 * i); h = await get(`${base}${p > 1 ? `?page=${p}` : ''}`); }
    if (!h) break;
    const rs = rows(h); const head = rs.find((r) => r.includes('নাম')) ?? [];
    let fresh = 0;
    for (const r of rs) {
      if (r === head || r.length < 3 || r.every((c) => !c)) continue;
      const rec = Object.fromEntries(head.map((k, i) => [k, r[i] ?? '']));
      const key = JSON.stringify(r); if (seen.has(key)) continue;
      seen.add(key); fresh++; all.push(rec);
    }
    if (!fresh) break;
    await sleep(400);
  }
  return all;
}

const MAX_NAME = 40;
async function upazila(id) {
  const P = PLACES[id];
  const markets = []; const sources = []; const unions = {};
  const add = (raw) => {
    // "সরকারি হাটঃ কাটাদিয়া বাজার", "রাজবল্লভ হাটঃ জমির পরিমান": keep the part that is a market's name
    const parts = raw.name.split(/[ঃ:]/u).map(clean).filter((x) => /(হাট|বাজার)/u.test(x) && !GENERIC.test(x) && !NOT_A_NAME.test(x));
    if (parts.length !== 1) { if (!parts.length) return; }
    const m = { ...raw, name: parts[0] };
    const k = fold(m.name);
    const same = markets.find((x) => fold(x.name) === k || (x.unionId && x.unionId === m.unionId && (skel(x.name) === skel(m.name) || fold(x.name).startsWith(k) || k.startsWith(fold(x.name)))));
    if (same) {
      for (const s of m.sources) if (!same.sources.includes(s)) same.sources.push(s);
      if (!same.unionId && m.unionId) { same.unionId = m.unionId; same.unionText = m.unionText; }
      for (const f of ['address', 'lease', 'area', 'managedBy', 'stalls']) if (!same[f] && m[f]) same[f] = m[f];
      return;
    }
    markets.push(m);
  };

  // 1. the upazila's own list (a table, or free text in the name column) and any extra page it links
  const listUrl = `https://${P.portal}/pages/hatbazar`;
  const list = await listRows(listUrl);
  sources.push({ url: listUrl, level: 'upazila', rows: list.length });
  for (const r of list) {
    const name = r['নাম'] ?? ''; const addr = r['ঠিকানা'] ?? '';
    const where = unionOfRow(`${name} ${addr} ${r['পরিচালনাকারী কর্তৃপক্ষ'] ?? ''}`, id);
    const names = name.length > MAX_NAME || /[,،]/.test(name) ? namesIn(name) : [clean(name)];
    for (const n of names) {
      if (!n || NOT_A_NAME.test(n)) continue;
      add({ name: n, ...where, address: name.length > MAX_NAME ? null : (addr || null), lease: r['ইজারা মূল্য'] || null,
        area: r['আয়তন'] || null, managedBy: r['পরিচালনাকারী কর্তৃপক্ষ'] || null, stalls: r['চান্দিনা ভিটির সংখ্যা'] || null,
        sources: [listUrl] });
    }
  }
  for (const path of P.extra) {
    const url = `https://${P.portal}${path}`; const h = await get(url);
    if (!h) { sources.push({ url, level: 'upazila', rows: 0, failed: true }); continue; }
    let n = 0;
    for (const body of bodies(h)) {
      const rs = rows(body); const head = rs.find((r) => r.includes('নাম')) ?? null;
      if (head) {
        for (const r of rs) {
          if (r === head || !r[0]) continue;
          const rec = Object.fromEntries(head.map((k, i) => [k, r[i] ?? '']));
          const nm = clean(rec['নাম'] ?? r[1] ?? ''); if (!nm || nm.length > MAX_NAME || NOT_A_NAME.test(nm)) continue;
          const where = unionOfRow(r.join(' '), id);
          add({ name: nm, ...where, address: rec['ঠিকানা'] || null, lease: rec['ইজারা মূল্য'] || null, area: rec['আয়তন'] || null,
            managedBy: rec['পরিচালনা কর্তিপক্ষ'] || rec['পরিচালনাকারী কর্তৃপক্ষ'] || null,
            stalls: rec['চান্দিনা ভিটির সংখ্যা'] || null, sources: [url] });
          n++;
        }
      } else {
        // a numbered table without a নাম header (e.g. "৭. গোডাউনের হাট | ০.৩৪ একর"): first cell that names a market
        for (const r of rs) {
          const nm = r.map(clean).find((c) => /(হাট|বাজার)/u.test(c) && c.length <= MAX_NAME && !NOT_A_NAME.test(c));
          if (!nm) continue;
          const area = r.find((c) => /একর|শতাংশ/u.test(c)) ?? null;
          add({ name: nm, ...unionOfRow(r.join(' '), id), area, sources: [url] }); n++;
        }
        if (!rs.length) for (const nm of namesIn(body)) { add({ name: nm, unionId: null, unionText: null, sources: [url] }); n++; }
      }
    }
    sources.push({ url, level: 'upazila', rows: n, updated: updated(h) });
    await sleep(400);
  }

  // 2. each union's portal: its হাট-বাজার page(s), linked from its home page menu, and its /pages/hatbazar list
  for (const u of unionsOf(id)) {
    const domain = P.unions[u.id];
    if (domain === undefined) { if (!/পৌরসভা/u.test(u.bn)) unions[u.id] = { status: 'no-portal' }; continue; }
    if (!domain) { unions[u.id] = { status: 'no-portal' }; continue; }
    const home = await get(`https://${domain}/`);
    if (!home) { unions[u.id] = { status: 'unreachable', portal: domain }; continue; }
    const title = text(home.match(/<title>([^<]*)/)?.[1] ?? '');
    if (!skel(title).includes(skel(u.bn))) { unions[u.id] = { status: 'unverified', portal: domain }; continue; }
    const links = new Set([`/pages/hatbazar`]);
    for (const m of home.matchAll(/<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)) {
      const label = text(m[2]);
      if (/হাট/u.test(label) && /(বাজার|হাট-|হাট )/u.test(label + ' ') && !/(মানচিত্র|ম্যাপ)/u.test(label) && m[1].startsWith('/pages/')) links.add(m[1]);
    }
    let found = 0; const used = [];
    for (const path of links) {
      const url = `https://${domain}${path}`;
      if (path === '/pages/hatbazar') {
        const rs = await listRows(url);
        for (const r of rs) {
          const nm = clean(r['নাম'] ?? ''); const names = nm.length > MAX_NAME || /[,،]/.test(nm) ? namesIn(nm) : [nm];
          for (const n of names) if (n && !NOT_A_NAME.test(n) && /(হাট|বাজার)/u.test(n)) {
            add({ name: n, unionId: u.id, unionText: `${u.bn} ইউনিয়ন`, address: r['ঠিকানা'] || null, lease: r['ইজারা মূল্য'] || null,
              sources: [url] });
            found++;
          }
        }
        if (rs.length) used.push(url);
        continue;
      }
      const h = await get(url); if (!h) continue;
      let here = 0;
      for (const body of bodies(h)) for (const n of namesIn(body)) {
        add({ name: n, unionId: u.id, unionText: `${u.bn} ইউনিয়ন`, sources: [url] }); here++;
      }
      if (here) { used.push(url); found += here; sources.push({ url, level: 'union', union: u.id, rows: here, updated: updated(h) }); }
      await sleep(300);
    }
    unions[u.id] = { status: found ? 'listed' : 'empty', portal: domain, count: found };
    await sleep(300);
  }
  markets.sort((a, b) => (a.unionId ?? '~').localeCompare(b.unionId ?? '~') || a.name.localeCompare(b.name, 'bn'));
  return { portal: P.portal, sources, unions, markets: markets.map((m, i) => ({ id: `${id}-${i + 1}`, ...m })) };
}

const out = {
  provenance: {
    status: 'REAL',
    dataset: 'Hat-bazar (হাট-বাজার) lists on the upazila and union portals of the Bangladesh national portal (bangladesh.gov.bd)',
    note: 'Names as each portal spells them; a union is set only when the source places the market there. Union portals are kept by each union parishad and many are years old or empty.',
    retrieved: new Date().toISOString().slice(0, 10),
  },
  upazilas: {},
};
let before = {}; let beforeDate = null;
try { const old = JSON.parse(readFileSync(OUT, 'utf8')); before = old.upazilas ?? {}; beforeDate = old.provenance?.retrieved ?? null; } catch { /* first run */ }
for (const id of Object.keys(PLACES)) {
  if (!UPAZILAS[id]) throw new Error(`unknown upazila ${id}`);
  process.stdout.write(`${id} … `);
  out.upazilas[id] = await upazila(id);
  // portals drop out for a day at a time: a much shorter list than last time is kept from last time, not shrunk
  const prev = before[id];
  if (prev && out.upazilas[id].markets.length < 0.7 * prev.markets.length) {
    console.log(`only ${out.upazilas[id].markets.length} markets (last time ${prev.markets.length}); keeping last time's list`);
    out.upazilas[id] = { ...prev, keptFrom: prev.keptFrom ?? beforeDate };
    continue;
  }
  const u = out.upazilas[id];
  console.log(`${u.markets.length} markets, ${u.markets.filter((m) => m.unionId).length} placed in a union; unions listed ${Object.values(u.unions).filter((x) => x.status === 'listed').length}/${Object.keys(u.unions).length}`);
}
const total = Object.values(out.upazilas).reduce((s, u) => s + u.markets.length, 0);
if (total < 60) throw new Error(`only ${total} markets found; the portals may be down, not writing`);
writeFileSync(OUT, `${JSON.stringify(out, null, 1)}\n`);
console.log(`wrote ${OUT.pathname} (${total} markets)`);
