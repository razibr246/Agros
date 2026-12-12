import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_OLLAMA_URL,
  DEFAULT_OLLAMA_MODEL,
  SUPPORTED_LOCAL_MODELS,
  isValidOllamaUrl,
  ollamaConfig,
  ollamaChat,
} from './_ollama.js';

test('ollamaConfig enables localhost Ollama when OLLAMA_BASE_URL or AGROS_LOCAL_LLM=ollama is set', () => {
  assert.equal(ollamaConfig({}).enabled, false);
  const byFlag = ollamaConfig({ AGROS_LOCAL_LLM: 'ollama' });
  assert.equal(byFlag.enabled, true);
  assert.equal(byFlag.baseUrl, DEFAULT_OLLAMA_URL);
  assert.equal(byFlag.model, DEFAULT_OLLAMA_MODEL);

  const custom = ollamaConfig({ OLLAMA_BASE_URL: 'http://localhost:11434/', OLLAMA_MODEL: 'qwen2.5:3b' });
  assert.equal(custom.enabled, true);
  assert.equal(custom.baseUrl, 'http://localhost:11434');
  assert.equal(custom.model, 'qwen2.5:3b');
});

test('isValidOllamaUrl rejects invalid schemes and empty inputs', () => {
  assert.equal(isValidOllamaUrl('http://127.0.0.1:11434'), true);
  assert.equal(isValidOllamaUrl('https://ollama.example.org'), true);
  assert.equal(isValidOllamaUrl('ftp://127.0.0.1:11434'), false);
  assert.equal(isValidOllamaUrl(''), false);
  assert.ok(SUPPORTED_LOCAL_MODELS.includes('qwen2.5:3b'));
  assert.ok(!SUPPORTED_LOCAL_MODELS.includes('kimi'), 'Ollama has no local Kimi model');
});

test('ollamaChat sends bounded request and returns parsed response', async () => {
  const prevFetch = globalThis.fetch;
  let capturedUrl = '';
  let capturedBody = null;
  globalThis.fetch = async (url, init) => {
    capturedUrl = url;
    capturedBody = JSON.parse(init.body);
    assert.ok(init.signal);
    return new Response(
      JSON.stringify({ model: 'qwen2.5:7b', message: { content: 'BRRI dhan29 recommended.' }, eval_count: 14 }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    );
  };
  try {
    const out = await ollamaChat({
      baseUrl: 'http://127.0.0.1:11434',
      model: 'qwen2.5:7b',
      system: 'You are Agros.',
      user: 'Which rice?',
    });
    assert.equal(capturedUrl, 'http://127.0.0.1:11434/api/chat');
    assert.equal(capturedBody.model, 'qwen2.5:7b');
    assert.equal(capturedBody.stream, false);
    assert.equal(out.provider, 'ollama');
    assert.equal(out.text, 'BRRI dhan29 recommended.');
  } finally {
    globalThis.fetch = prevFetch;
  }
});
