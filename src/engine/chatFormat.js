// Pure, XSS-safe markdown block & inline-bold parser for Chakra Agent responses.

export function parseInlineSegments(text = '') {
  const str = String(text ?? '');
  const parts = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let last = 0;
  let m;
  while ((m = re.exec(str)) !== null) {
    if (m.index > last) parts.push({ type: 'text', value: str.slice(last, m.index) });
    const token = m[0];
    if (token.startsWith('**')) {
      parts.push({ type: 'bold', value: token.slice(2, -2) });
    } else {
      parts.push({ type: 'code', value: token.slice(1, -1) });
    }
    last = re.lastIndex;
  }
  if (last < str.length) parts.push({ type: 'text', value: str.slice(last) });
  return parts;
}

export function parseChatBlocks(text = '') {
  const lines = String(text ?? '').split('\n');
  const blocks = [];
  let listItems = [];
  let listOrdered = false;

  const flushList = () => {
    if (listItems.length) {
      blocks.push({ type: listOrdered ? 'ol' : 'ul', items: listItems });
      listItems = [];
    }
  };

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) {
      flushList();
      continue;
    }
    const ulMatch = /^[-*•]\s+(.+)$/.exec(line);
    const olMatch = /^\d+[.)]\s+(.+)$/.exec(line);
    const hMatch = /^#{1,3}\s+(.+)$/.exec(line);

    if (ulMatch) {
      if (listItems.length && listOrdered) flushList();
      listOrdered = false;
      listItems.push(ulMatch[1]);
    } else if (olMatch) {
      if (listItems.length && !listOrdered) flushList();
      listOrdered = true;
      listItems.push(olMatch[1]);
    } else if (hMatch) {
      flushList();
      blocks.push({ type: 'heading', text: hMatch[1] });
    } else {
      flushList();
      blocks.push({ type: 'p', text: line });
    }
  }
  flushList();
  return blocks;
}
