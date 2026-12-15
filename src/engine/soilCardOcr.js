// Pure OCR text normalizer & parser for Bangladesh SRDI Soil Health Cards (মৃত্তিকা স্বাস্থ্য কার্ড)
// and agricultural input labels (Bangla & English numerals/units).

const BN_DIGITS = { '০': '0', '১': '1', '২': '2', '৩': '3', '৪': '4', '৫': '5', '৬': '6', '৭': '7', '৮': '8', '৯': '9' };

export function toAsciiDigits(text = '') {
  return String(text).replace(/[০-৯]/g, (ch) => BN_DIGITS[ch] ?? ch);
}

export function parseSoilCardOcrText(rawText = '') {
  const normalized = toAsciiDigits(rawText).replace(/[,।]/g, ' ');
  const pickNum = (patterns) => {
    for (const re of patterns) {
      const m = normalized.match(re);
      if (m && m[1] != null) {
        const val = Number(m[1]);
        if (Number.isFinite(val)) return val;
      }
    }
    return null;
  };

  const ph = pickNum([/\bpH\s*[:=\-]?\s*(\d+(?:\.\d+)?)/i, /পিএইচ\s*[:=\-]?\s*(\d+(?:\.\d+)?)/]);
  const omPct = pickNum([/(?:OM|Organic\s*Matter|জৈব\s*পদার্থ)\s*[:=\-]?\s*(\d+(?:\.\d+)?)\s*%?/i]);
  const nPct = pickNum([/(?:\bN\b|Nitrogen|নাইট্রোজেন)\s*[:=\-]?\s*(\d+(?:\.\d+)?)/i]);
  const pPpm = pickNum([/(?:\bP\b|Phosphorus|ফসফরাস)\s*[:=\-]?\s*(\d+(?:\.\d+)?)/i]);
  const kMeq = pickNum([/(?:\bK\b|Potassium|পটাশিয়াম|পটাশ)\s*[:=\-]?\s*(\d+(?:\.\d+)?)/i]);

  return {
    source: 'srdi-soil-card-ocr',
    tested: ph != null || omPct != null || nPct != null,
    ph,
    omPct,
    nPct,
    pPpm,
    kMeq,
  };
}
