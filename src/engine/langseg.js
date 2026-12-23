// Which language each sentence of a reply is in, so a mixed reply is spoken with the right voice for each part: a
// Bangla sentence by the Bangladeshi voice, an English one by the British voice. Pure; used by src/voice/speech.js.
// A Bangla sentence that only carries an English name ("Agros", "Landsat") stays Bangla.

const BN = /[\u0980-\u09E5\u09F0-\u09FF]/g; // Bangla letters and signs, not its digits
const LATIN_WORD = /[A-Za-z]{2,}/g;
export function sentenceLang(s, fallback = 'en') {
  const bn = (s.match(BN) ?? []).length;
  const en = (s.match(LATIN_WORD) ?? []).length;
  if (!bn && !en) return fallback;
  if (!bn) return 'en';
  if (en >= 4 && en * 6 > bn) return 'en'; // mostly English words with a Bangla name in it
  return 'bn';
}

// [{ text, lang }], neighbouring sentences in the same language joined, in order.
export function segmentsByLanguage(text, fallback = 'en') {
  const parts = String(text ?? '').split(/(?<=[।.?!])\s+/).map((s) => s.trim()).filter(Boolean);
  const out = [];
  for (const p of parts) {
    const lang = sentenceLang(p, out.at(-1)?.lang ?? fallback);
    if (out.at(-1)?.lang === lang) out.at(-1).text += ` ${p}`;
    else out.push({ text: p, lang });
  }
  return out;
}

/** The one language a whole reply is spoken in when it must be one voice: the language with the most text in it. */
export function mainLanguage(text, fallback = 'en') {
  const n = { bn: 0, en: 0 };
  for (const g of segmentsByLanguage(text, fallback)) n[g.lang] += g.text.length;
  return n.bn === n.en ? fallback : n.bn > n.en ? 'bn' : 'en';
}

/** A long reply cut at sentence ends into pieces the voice service accepts (api/tts.js reads 900 characters); nothing is lost. */
export function speechPieces(text, max = 800) {
  const out = [];
  for (const s of String(text ?? '').split(/(?<=[।.?!])\s+/).map((x) => x.trim()).filter(Boolean)) {
    if (out.length && out.at(-1).length + s.length < max) { out[out.length - 1] += ` ${s}`; continue; }
    let rest = s;
    while (rest.length > max) { // one endless sentence: cut at the last space that fits
      const at = rest.lastIndexOf(' ', max);
      out.push(rest.slice(0, at > 0 ? at : max)); rest = rest.slice(at > 0 ? at + 1 : max);
    }
    if (rest) out.push(rest);
  }
  return out;
}
