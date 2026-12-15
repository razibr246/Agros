// Pure-JS PDF 1.4 binary generator for offline Agros Farm Briefs, QR Passports, and /docs exports.
// Zero external dependencies; works offline in browser and Node.js.

function escapePdfText(str = '') {
  return String(str)
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

export function buildPdf14Document({ title = 'Agros Brief', lines = [] } = {}) {
  const safeLines = [title, '', ...lines].slice(0, 40).map((l, i) => {
    const y = 760 - i * 16;
    const fontSize = i === 0 ? 14 : 10;
    return `BT /F1 ${fontSize} Tf 48 ${y} Td (${escapePdfText(l)}) Tj ET`;
  });
  const stream = safeLines.join('\n');

  const objs = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >> endobj',
    '4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj',
    `5 0 obj << /Length ${stream.length} >> stream\n${stream}\nendstream endobj`,
  ];

  let out = '%PDF-1.4\n';
  const offsets = [0];
  for (const o of objs) {
    offsets.push(out.length);
    out += `${o}\n`;
  }
  const xrefStart = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objs.length; i++) {
    out += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  out += `trailer << /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  return out;
}
