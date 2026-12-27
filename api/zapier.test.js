import test from 'node:test';
import assert from 'node:assert/strict';
import handler, { isValidWebhookUrl, stripBlobs, signPayload } from './_zapier.js';

function response() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
}

test('isValidWebhookUrl restricts to https://hooks.zapier.com/hooks/ (blocks SSRF)', () => {
  assert.equal(isValidWebhookUrl('https://hooks.zapier.com/hooks/catch/123/abc/'), true);
  assert.equal(isValidWebhookUrl('http://hooks.zapier.com/hooks/catch/123/abc/'), false);
  assert.equal(isValidWebhookUrl('https://evil.example/hooks/catch/123/abc/'), false);
  assert.equal(isValidWebhookUrl('https://169.254.169.254/latest/meta-data/'), false);
  assert.equal(isValidWebhookUrl('https://user:pass@hooks.zapier.com/hooks/catch/1/2/'), false);
  assert.equal(isValidWebhookUrl('https://hooks.zapier.com/other/path'), false);
  assert.equal(isValidWebhookUrl('not-a-url'), false);
});

test('stripBlobs removes nested image blobs and signPayload emits sha256 HMAC', () => {
  assert.deepEqual(
    stripBlobs({ crop: 'boro', image: 'top', nested: { note: 'ok', croppedImageB64: 'inner', list: [{ image: 'arr', v: 1 }] } }),
    { crop: 'boro', nested: { note: 'ok', list: [{ v: 1 }] } },
  );
  const sig = signPayload('{"a":1}', 'test-secret');
  assert.match(sig, /^sha256=[a-f0-9]{64}$/);
  assert.equal(signPayload('{"a":1}', ''), null);
});

test('api/zapier returns 503 when ZAPIER_WEBHOOK_URL is not configured', async () => {
  const prev = process.env.ZAPIER_WEBHOOK_URL;
  delete process.env.ZAPIER_WEBHOOK_URL;
  try {
    const res = response();
    await handler({ method: 'POST', headers: {}, body: { event: 'crop_doctor_escalation', approvedByHuman: true, payload: {} } }, res);
    assert.equal(res.statusCode, 503);
  } finally {
    if (prev !== undefined) process.env.ZAPIER_WEBHOOK_URL = prev;
  }
});

test('api/zapier enforces human approval (403) and Red-Line safety (422)', async () => {
  const prev = process.env.ZAPIER_WEBHOOK_URL;
  process.env.ZAPIER_WEBHOOK_URL = 'https://hooks.zapier.com/hooks/catch/1/2/';
  try {
    const unapproved = response();
    await handler({ method: 'POST', headers: {}, body: { event: 'chakra_advisory', approvedByHuman: false, payload: { text: 'Monitor field' } } }, unapproved);
    assert.equal(unapproved.statusCode, 403);

    const banned = response();
    await handler({ method: 'POST', headers: {}, body: { event: 'crop_doctor_escalation', approvedByHuman: true, payload: { summary: 'Use Furadan immediately' } } }, banned);
    assert.equal(banned.statusCode, 422);
    assert.ok(banned.body.rules.includes('RL_BANNED_PESTICIDE'));
  } finally {
    if (prev === undefined) delete process.env.ZAPIER_WEBHOOK_URL;
    else process.env.ZAPIER_WEBHOOK_URL = prev;
  }
});

test('api/zapier forwards approved safe payload with optional HMAC signature header', async () => {
  const prevUrl = process.env.ZAPIER_WEBHOOK_URL;
  const prevSecret = process.env.ZAPIER_WEBHOOK_SECRET;
  const prevFetch = globalThis.fetch;
  process.env.ZAPIER_WEBHOOK_URL = 'https://hooks.zapier.com/hooks/catch/1/2/';
  process.env.ZAPIER_WEBHOOK_SECRET = 'unit-secret';
  let captured = null;
  globalThis.fetch = async (url, init) => {
    captured = { url, headers: init.headers, body: JSON.parse(init.body) };
    return new Response('{"status":"success"}', { status: 200 });
  };
  try {
    const res = response();
    await handler({
      method: 'POST',
      headers: {},
      body: {
        event: 'crop_doctor_escalation',
        approvedByHuman: true,
        lang: 'bn',
        payload: { crop: 'boro', urgency: 'high', summary: 'ধানে ব্লাস্টের লক্ষণ দেখা যাচ্ছে', image: 'base64-should-strip', meta: { croppedImageB64: 'nested-blob' } },
      },
    }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.ok, true);
    assert.equal(captured.url, 'https://hooks.zapier.com/hooks/catch/1/2/');
    assert.equal(captured.body.data.image, undefined);
    assert.equal(captured.body.data.meta.croppedImageB64, undefined);
    assert.equal(captured.body.approvedByHuman, true);
    assert.match(captured.headers['x-agros-signature'], /^sha256=[a-f0-9]{64}$/);
  } finally {
    if (prevUrl === undefined) delete process.env.ZAPIER_WEBHOOK_URL;
    else process.env.ZAPIER_WEBHOOK_URL = prevUrl;
    if (prevSecret === undefined) delete process.env.ZAPIER_WEBHOOK_SECRET;
    else process.env.ZAPIER_WEBHOOK_SECRET = prevSecret;
    globalThis.fetch = prevFetch;
  }
});

test('api/zapier accepts buyer, exchange, triage, and harvest workflow events', async () => {
  const prevUrl = process.env.ZAPIER_WEBHOOK_URL;
  const prevFetch = globalThis.fetch;
  process.env.ZAPIER_WEBHOOK_URL = 'https://hooks.zapier.com/hooks/catch/1/2/';
  const seenEvents = [];
  globalThis.fetch = async (_url, init) => {
    seenEvents.push(JSON.parse(init.body).event);
    return new Response('{"status":"success"}', { status: 200 });
  };
  try {
    for (const event of ['buyer_order_escrow', 'exchange_transfer_dispatch', 'officer_triage_sms', 'farmer_harvest_listed']) {
      const res = response();
      await handler({ method: 'POST', headers: {}, body: { event, approvedByHuman: true, lang: 'en', payload: { ref: event } } }, res);
      assert.equal(res.statusCode, 200);
    }
    assert.deepEqual(seenEvents, ['buyer_order_escrow', 'exchange_transfer_dispatch', 'officer_triage_sms', 'farmer_harvest_listed']);
  } finally {
    if (prevUrl === undefined) delete process.env.ZAPIER_WEBHOOK_URL;
    else process.env.ZAPIER_WEBHOOK_URL = prevUrl;
    globalThis.fetch = prevFetch;
  }
});

test('api/zapier rejects oversized payload with 413 so safety red-line scan is never truncated', async () => {
  const prevUrl = process.env.ZAPIER_WEBHOOK_URL;
  process.env.ZAPIER_WEBHOOK_URL = 'https://hooks.zapier.com/hooks/catch/1/2/';
  try {
    const res = response();
    await handler({
      method: 'POST',
      headers: {},
      body: { event: 'chakra_report', approvedByHuman: true, payload: { summary: 'a'.repeat(16_500) } },
    }, res);
    assert.equal(res.statusCode, 413);
    assert.match(res.body.error, /too large/i);
  } finally {
    if (prevUrl === undefined) delete process.env.ZAPIER_WEBHOOK_URL;
    else process.env.ZAPIER_WEBHOOK_URL = prevUrl;
  }
});
