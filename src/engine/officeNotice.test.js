import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { eventText, problemText, runFaults, watchStep, STALE_AFTER, digest } from './officeNotice.js';
import { N8N_EVENTS } from './n8nBridge.js';

test('every app event becomes a message, but only after a person approved it', () => {
  for (const event of Object.keys(N8N_EVENTS)) {
    assert.match(eventText({ event, approvedByHuman: true, payload: { summary: 'X1' } }), /X1/);
    assert.equal(eventText({ event, approvedByHuman: 'true', payload: {} }), null);
  }
  assert.equal(eventText({ event: 'constructor', approvedByHuman: true }), null);
  assert.equal(eventText(null), null);
  assert.ok(problemText({ name: 'ক', text: 'x'.repeat(5000) }).length < 1000);
});

test('GitHub runs: the newest finished run counts, and a late data refresh is a fault', () => {
  const now = Date.UTC(2026, 11, 23), at = (h) => new Date(now - h * 36e5).toISOString();
  const run = (name, conclusion, h, o = {}) => ({ name, conclusion, status: 'completed', created_at: at(h), head_branch: 'main', ...o });
  assert.deepEqual(runFaults([run('A', 'success', 1), run('A', 'failure', 5), run('Refresh data', 'success', 20)], now), []);
  assert.equal(runFaults([run('A', 'failure', 1), run('A', 'success', 5)], now).length, 1);
  assert.deepEqual(runFaults([run('A', 'failure', 1, { head_branch: 'x' }), run('A', null, 1, { status: 'in_progress' })], now), []);
  assert.equal(runFaults([run('Refresh data', 'success', STALE_AFTER / 36e5 + 1)], now).length, 1);
});

test('a fault is told once, one missed site check is not told, and recovery is told', () => {
  const s = (prev, ok, key = 'site', detail = 'd') => watchStep(prev, { key, ok, detail });
  const a = s(undefined, false); assert.equal(a.text, null);
  const b = s(a.rec, false); assert.ok(b.text);
  assert.equal(s(b.rec, false).text, null);
  assert.ok(s(b.rec, true).text);
  assert.equal(s(undefined, true).text, null);
  const g = s(undefined, false, 'github'); assert.ok(g.text);
  assert.equal(s(g.rec, false, 'github').text, null);
  assert.ok(s(g.rec, false, 'github', 'other').text);
});

test('the n8n workflows hold no key, token or phone number', () => {
  const dir = new URL('../../workflows/n8n/', import.meta.url);
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.json'))) {
    const s = readFileSync(new URL(f, dir), 'utf8');
    JSON.parse(s);
    assert.doesNotMatch(s, /\d{8,}:[\w-]{30,}|(?:\+?88)?01[3-9]\d{8}|"value":\s*"[0-9a-f]{40,}"/, f);
  }
});

test('the n8n workflows use unique webhook paths, valid connections, and native nodes instead of Code nodes', () => {
  const dir = new URL('../../workflows/n8n/', import.meta.url);
  const webhookPaths = new Map();
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.json')).sort()) {
    const wf = JSON.parse(readFileSync(new URL(f, dir), 'utf8'));
    const nodeNames = new Set(wf.nodes.map((n) => n.name));
    for (const n of wf.nodes) {
      assert.notEqual(n.type, 'n8n-nodes-base.code', `${f}: prefer expressions/native nodes over Code node "${n.name}"`);
      if (n.type === 'n8n-nodes-base.webhook') {
        const p = n.parameters?.path;
        assert.ok(p, `${f}: webhook "${n.name}" missing path`);
        assert.ok(!webhookPaths.has(p), `duplicate webhook path "${p}" in ${f} and ${webhookPaths.get(p)}`);
        webhookPaths.set(p, f);
      }
    }
    for (const [from, edges] of Object.entries(wf.connections || {})) {
      assert.ok(nodeNames.has(from), `${f}: connection from unknown node "${from}"`);
      for (const group of edges.main || []) {
        for (const edge of group || []) {
          assert.ok(nodeNames.has(edge.node), `${f}: connection to unknown node "${edge.node}"`);
        }
      }
    }
  }
});

test('a pile of app events is one list in Bangla; a farmer’s words and photos stay on their own', () => {
  const ev = (event, summary) => ({ text: eventText({ event, approvedByHuman: true, upazila: 'dhaka-dhamrai', payload: { summary } }), urgent: true });
  const help = ev('farmer_request', 'ধরন: help, ফসল: aman');
  assert.match(help.text, /ধরন: সাহায্য/);
  assert.doesNotMatch(help.text, /help|aman/);
  const notes = [help, ev('farmer_request', 'ধরন: help, ফসল: aman'), ev('account_review', 'অ্যাকাউন্টের সিদ্ধান্ত: “approve”'), ev('account_review', 'অ্যাকাউন্টের সিদ্ধান্ত: “land_ok”')];
  const own = { text: problemText({ name: 'ক', text: 'পাতা হলুদ' }), urgent: true }, photo = { text: '📌 ছবি', photo: 'P' };
  const d = digest([...notes, own, photo]);
  assert.deepEqual(d.notes, notes);
  assert.match(d.text, /৪টি নোটিশ/);
  assert.match(d.text, /সাহায্য.*\(২টি\)/);
  assert.match(d.text, /অনুমোদন”/);
  assert.equal(digest(notes.slice(0, 3)), null);
});
