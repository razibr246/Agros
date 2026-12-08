import { test } from 'node:test';
import assert from 'node:assert/strict';
import handler, { GEMINI_MODEL, REPORT_TOOL, systemPrompt } from './doctor.js';

function mockRes() {
  const headers = {};
  let statusCode = 200;
  let body = null;
  return {
    setHeader(k, v) { headers[k] = v; },
    status(code) { statusCode = code; return this; },
    json(data) { body = data; return this; },
    get statusCode() { return statusCode; },
    get headers() { return headers; },
    get body() { return body; },
  };
}

test('api/doctor rejects non-POST requests with 405 and sets Cache-Control: no-store', async () => {
  const res = mockRes();
  await handler({ method: 'GET', headers: {} }, res);
  assert.equal(res.statusCode, 405);
  assert.equal(res.headers['Cache-Control'], 'no-store');
  assert.equal(res.body.error, 'method not allowed');
});

test('api/doctor returns 503 when no Gemini or Anthropic key is configured', async () => {
  const prev = {
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    GEMINI_API_KEYS: process.env.GEMINI_API_KEYS,
    ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY,
  };
  delete process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEYS;
  delete process.env.ANTHROPIC_API_KEY;
  try {
    const res = mockRes();
    await handler({ method: 'POST', headers: {}, body: { image: 'abc', crop: 'boro' } }, res);
    assert.equal(res.statusCode, 503);
    assert.equal(res.headers['Cache-Control'], 'no-store');
  } finally {
    for (const [k, v] of Object.entries(prev)) {
      if (v !== undefined) process.env[k] = v;
    }
  }
});

test('api/doctor validates image and crop before calling external models', async () => {
  const prev = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = 'test-key-not-used';
  try {
    const resNoImg = mockRes();
    await handler({ method: 'POST', headers: { 'x-forwarded-for': '127.0.0.1' }, body: { crop: 'boro' } }, resNoImg);
    assert.equal(resNoImg.statusCode, 400);
    assert.equal(resNoImg.body.error, 'image missing or too large');

    const resBadCrop = mockRes();
    await handler({ method: 'POST', headers: { 'x-forwarded-for': '127.0.0.1' }, body: { image: 'a'.repeat(1200), crop: 'unknown-crop' } }, resBadCrop);
    assert.equal(resBadCrop.statusCode, 400);
    assert.equal(resBadCrop.body.error, 'unknown crop');
  } finally {
    if (prev === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prev;
  }
});

test('api/doctor defaults to Gemini 4 and enforces Stage 1 + Stage 2 protocol', () => {
  assert.match(GEMINI_MODEL, /^gemini-4-/);
  assert.equal(REPORT_TOOL.name, 'report_crop_check');
  assert.ok(REPORT_TOOL.input_schema.required.includes('is_crop_photo'));
  assert.match(systemPrompt(), /Stage 1/);
  assert.match(systemPrompt(), /untrusted_farmer_note/);
});
