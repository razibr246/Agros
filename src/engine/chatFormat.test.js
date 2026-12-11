import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseChatBlocks, parseInlineSegments } from './chatFormat.js';

describe('chatFormat', () => {
  it('parses headings, bullet lists, numbered lists, and paragraphs safely', () => {
    const md = `## আজকের পরামর্শ\n- **সেচ**: সকালে পানি দিন\n- সার: ইউরিয়া কম দিন\n\n1. প্রথম ধাপ\n2. দ্বিতীয় ধাপ`;
    const blocks = parseChatBlocks(md);
    assert.equal(blocks[0].type, 'heading');
    assert.equal(blocks[1].type, 'ul');
    assert.equal(blocks[1].items.length, 2);
    assert.equal(blocks[2].type, 'ol');
    assert.equal(blocks[2].items.length, 2);
  });

  it('parses bold and inline code segments', () => {
    const segs = parseInlineSegments('Use **BARI Gom-33** with `12%` moisture.');
    assert.equal(segs[1].type, 'bold');
    assert.equal(segs[1].value, 'BARI Gom-33');
    assert.equal(segs[3].type, 'code');
    assert.equal(segs[3].value, '12%');
  });
});
