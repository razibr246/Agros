// What a voice should say for text written to be read: dates, phone numbers, "per", ranges and lists. Pure and tested.
// Only forms heard to go wrong are changed (24 Dec 2026, six lines spoken and written down again): the voice already reads
// "৮০%", "১২ mm", "২.৫ kg" and "৪–৬ দিন" correctly, but said "চব্বিশ বারো" for ২৪/১২, "ষোল এক দুই তিন" for 16123, dropped
// the "/" of "টাকা/মণ", and ran the lines of a list together.
const DIGIT = { bn: ['শূন্য', 'এক', 'দুই', 'তিন', 'চার', 'পাঁচ', 'ছয়', 'সাত', 'আট', 'নয়'], en: ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'] };
const MONTH = {
  bn: ['জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
};
const D = '[0-9০-৯]';
const latin = (s) => s.replace(/[০-৯]/g, (c) => String(c.charCodeAt(0) - 0x09e6));

/** A list or heading line gets a full stop, so the voice pauses there; its bullet is not read. Must see the line breaks. */
export function sentenceLines(text, lang = 'bn') {
  const lines = String(text ?? '').split(/\n+/).map((l) => l.replace(/^\s*(?:[-*•▪]\s+|#+\s+)/, '').trim()).filter(Boolean);
  if (lines.length < 2) return lines[0] ?? '';
  const stop = lang === 'bn' ? '।' : '.';
  return lines.map((l) => (/[।.?!…:;,]["'”’)*_]*$/.test(l) ? l : `${l}${stop}`)).join(' ');
}

const digitByDigit = (s, lang) => [...latin(s).replace(/\D/g, '')].map((c) => DIGIT[lang][+c]).join(' ');

export function sayNumbers(text, lang = 'bn') {
  const per = lang === 'bn' ? ' প্রতি ' : ' per ', to = lang === 'bn' ? ' থেকে ' : ' to ';
  return String(text ?? '')
    .replace(/https?:\/\/\S+/gi, lang === 'bn' ? 'ওয়েব ঠিকানাটি লেখায় আছে' : 'the web address is on the screen')
    .replace(/[\p{Extended_Pictographic}\uFE0F\u200D]+/gu, (m, at, all) => (/^[\u200D]+$/.test(m) && /[\u0980-\u09FF]/.test(all[at - 1] ?? '') ? m : ' '))
    .replace(new RegExp(`(?<!${D}|[/.-])(${D}{1,2})/(${D}{1,2})/(${D}{4})(?!${D})`, 'g'), (m, d, mo, y) => {
      const n = +latin(mo), day = +latin(d);
      return n >= 1 && n <= 12 && day >= 1 && day <= 31 ? `${d} ${MONTH[lang][n - 1]} ${y}` : m;
    })
    .replace(new RegExp(`(?<!${D})(${D}{4})-(${D}{2})-(${D}{2})(?!${D})`, 'g'), (m, y, mo, d) => {
      const n = +latin(mo), day = +latin(d);
      return n >= 1 && n <= 12 && day >= 1 && day <= 31 ? `${lang === 'bn' ? latin(d).replace(/^0/, '') : day} ${MONTH[lang][n - 1]} ${y}` : m;
    })
    // the farm helpline and mobile numbers, one figure at a time
    .replace(new RegExp(`(?<!${D}|[.,৳])(?:16123|১৬১২৩|(?:\\+?(?:88|৮৮))?[0০][1১][3-9৩-৯]${D}{2}[- ]?${D}{6})(?!${D}|[.,]${D})`, 'g'), (m) => digitByDigit(m, lang))
    .replace(new RegExp(`৳\\s*(${D}[0-9০-৯,.]*)\\s*[-–—]\\s*৳?\\s*(${D}[0-9০-৯,.]*${D}|${D})`, 'g'), (_, a, b) => `${a}${to}${b} ${lang === 'bn' ? 'টাকা' : 'taka'}`)
    .replace(new RegExp(`৳\\s*(${D}(?:[0-9০-৯,.]*${D})?)`, 'g'), `$1 ${lang === 'bn' ? 'টাকা' : 'taka'}`)
    .replace(/(টাকা|টন|কেজি|মণ|গ্রাম|লিটার|taka|kg|t|tonnes?|litres?|kilograms)\s*\/\s*(?=\p{L})/gu, (_, u) => `${u}${per}`)
    .replace(/[ \t]+/g, ' ')
    .trim();
}
