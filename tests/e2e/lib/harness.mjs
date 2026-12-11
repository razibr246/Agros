// Opaque-box E2E test harness for Agros (International AI Builders Congress 2026).
// Provides dynamic module loading, PendingImplError gating (ONLY for missing modules/exports
// or unmounted M4 UI routes/controls), deterministic API handler invocation with mocked fetch,
// and ephemeral HTTP JSON helpers.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export const ROOT = resolve(new URL('../../..', import.meta.url).pathname);

export class PendingImplError extends Error {
  constructor(message) {
    super(message);
    this.name = 'PendingImplError';
  }
}

export function pendingImpl(reason) {
  throw new PendingImplError(reason);
}

export async function loadModule(relPath) {
  const abs = resolve(ROOT, relPath);
  try {
    return await import(pathToFileURL(abs).href);
  } catch (err) {
    if (err?.code === 'ERR_MODULE_NOT_FOUND' && String(err.message || '').includes(abs)) {
      throw new PendingImplError(`Missing module: ${relPath}`);
    }
    if (err?.code === 'ERR_MODULE_NOT_FOUND' && String(err.message || '').includes(relPath)) {
      throw new PendingImplError(`Missing module: ${relPath}`);
    }
    throw err;
  }
}

export function resolveExport(mod, candidates, label = 'module') {
  const list = Array.isArray(candidates) ? candidates : [candidates];
  for (const name of list) {
    if (mod && Object.prototype.hasOwnProperty.call(mod, name) && mod[name] !== undefined) {
      return mod[name];
    }
    if (mod && mod[name] !== undefined) {
      return mod[name];
    }
  }
  throw new PendingImplError(`Missing export [${list.join(' | ')}] in ${label}`);
}

export function readJson(relPath) {
  const abs = resolve(ROOT, relPath);
  return JSON.parse(readFileSync(abs, 'utf8'));
}

export function createRegistry() {
  const cases = [];
  function test(meta, fn) {
    const { id, tier, area, title, channel = 'contract' } = meta;
    cases.push({ id, tier, area, title, channel, fn });
  }
  return { cases, test };
}

export async function runCases(cases, ctx = {}) {
  const results = [];
  for (const tc of cases) {
    const t0 = performance.now();
    try {
      await tc.fn(ctx);
      results.push({
        id: tc.id,
        tier: tc.tier,
        area: tc.area,
        title: tc.title,
        channel: tc.channel,
        status: 'PASS',
        durationMs: Math.round(performance.now() - t0),
        detail: 'ok',
      });
    } catch (err) {
      const isPending = err instanceof PendingImplError || err?.name === 'PendingImplError';
      results.push({
        id: tc.id,
        tier: tc.tier,
        area: tc.area,
        title: tc.title,
        channel: tc.channel,
        status: isPending ? 'PENDING_IMPL' : 'FAIL',
        durationMs: Math.round(performance.now() - t0),
        detail: err?.stack ? `${err.message}\n${err.stack.split('\n').slice(0, 4).join('\n')}` : String(err),
      });
    }
  }
  return results;
}

/**
 * Invoke a Vercel-style serverless handler (`api/agent.js`, `api/doctor.js`, `api/tts.js`, `api/transcribe.js`)
 * in-process with isolated env overrides and mocked `globalThis.fetch`.
 */
export async function mockApiCall(
  handler,
  { method = 'POST', headers = {}, body = {}, query = {} } = {},
  { env = {}, fetchMock = null } = {},
) {
  const savedEnv = {};
  for (const [k, v] of Object.entries(env)) {
    savedEnv[k] = process.env[k];
    if (v === undefined || v === null) delete process.env[k];
    else process.env[k] = String(v);
  }
  const prevFetch = globalThis.fetch;
  if (typeof fetchMock === 'function') {
    globalThis.fetch = fetchMock;
  }

  let status = 200;
  let respBody = null;
  const respHeaders = {};
  const res = {
    setHeader(k, v) {
      respHeaders[String(k).toLowerCase()] = v;
    },
    status(code) {
      status = code;
      return this;
    },
    json(payload) {
      respBody = payload;
      return this;
    },
  };

  try {
    await handler({ method, headers, body, query }, res);
    return { status, headers: respHeaders, body: respBody };
  } finally {
    globalThis.fetch = prevFetch;
    for (const [k, prev] of Object.entries(savedEnv)) {
      if (prev === undefined) delete process.env[k];
      else process.env[k] = prev;
    }
  }
}

export async function httpJson(url, { method = 'GET', body = undefined, headers = {}, timeoutMs = 10000 } = {}) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method,
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...headers,
      },
      body: body !== undefined ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined,
      signal: ctl.signal,
    });
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
    return { status: res.status, ok: res.ok, text, json };
  } finally {
    clearTimeout(timer);
  }
}

export { assert };
