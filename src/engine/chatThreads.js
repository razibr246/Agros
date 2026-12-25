// Chakra's saved conversations, one list per person and role, like the chat list of ChatGPT or Claude: each chat keeps
// its own messages (with the details shown under an answer: tags, model, checks, citations, sources, photo result),
// is titled from its first question, and can be reopened, renamed or deleted. Kept in this browser (localStorage,
// components/chakra/useChakra.js); a person can export it (Excel-readable CSV or JSON), save it to a folder, and
// import it again on another phone or after clearing the browser. Pure; files and storage in components/chakra/.
import { keepable as keepableFlat } from './chatMemory.js';

export const THREADS_VERSION = 1;
export const THREADS_MAX = 400;        // chats kept per person and role; the least recently used drops first
export const THREAD_MESSAGES_MAX = 2000; // messages kept in one chat (the AI is sent as many as fit 440K tokens)
export const TEXT_MAX = 12000;         // characters kept per message (a long pasted notice fits)
export const IMPORT_MAX_BYTES = 20 * 1024 * 1024;
export const threadsKey = (prefix, role, personId) => `${prefix}.chakra-threads.${role}.${personId || 'guest'}`;

const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : null);
const arr = (v, n) => (Array.isArray(v) ? v.slice(0, n) : undefined);

/** One message as saved: the words plus the details shown under an answer; greetings, cards and photos' pixels are not kept. */
export function keepMessage(m) {
  if (!m || (m.who !== 'user' && m.who !== 'bot') || m.greeting) return null;
  const text = str(m.text, TEXT_MAX) ?? '';
  if (!text.trim() && !m.photo) return null;
  const out = { id: String(m.id ?? ''), who: m.who, text, at: m.at ?? null };
  if (!out.id) return null;
  const tags = arr(m.tags, 8)?.filter((t) => typeof t === 'string'); if (tags?.length) out.tags = tags;
  if (typeof m.model === 'string') out.model = m.model.slice(0, 60);
  if (m.deep) out.deep = true;
  if (typeof m.checkOk === 'boolean') out.checkOk = m.checkOk;
  if (m.redLineBlocked) out.redLineBlocked = true;
  const cites = arr(m.cites, 8); if (cites?.length) out.cites = cites;
  const sources = arr(m.sources, 8)?.filter((x) => x && typeof x.url === 'string' && /^https:\/\//.test(x.url)).map((x) => ({ url: x.url.slice(0, 500), title: str(x.title, 200) ?? x.url.slice(0, 200) }));
  if (sources?.length) out.sources = sources;
  if (typeof m.nav === 'string' && m.nav.startsWith('/')) out.nav = m.nav.slice(0, 120);
  // a photo: only that there was one, its crop and the doctor's short result; never the picture itself
  if (m.photo) out.photo = { crop: str(m.photo.crop, 30), kept: false };
  if (m.doctor && typeof m.doctor === 'object') out.doctor = JSON.parse(JSON.stringify(m.doctor, (k, v) => (typeof v === 'string' ? v.slice(0, 600) : v)));
  return out;
}

/** A chat's title: its first question, shortened; "New chat" until there is one. */
export function threadTitle(messages, lang = 'bn') {
  const q = (messages ?? []).find((m) => m?.who === 'user' && String(m.text ?? '').trim());
  if (!q) return lang === 'en' ? 'New chat' : 'নতুন কথা';
  const t = String(q.text).replace(/\s+/g, ' ').trim();
  return t.length > 60 ? `${t.slice(0, 57)}…` : t;
}

const keepSummary = (x) => (x && typeof x.text === 'string' && x.text.trim() ? { summary: { text: x.text.slice(0, 700), by: x.by === 'ai' ? 'ai' : 'rule', n: Number(x.n) || 0, at: Number(x.at) || 0 } } : {});

export const emptyThreads = () => ({ v: THREADS_VERSION, threads: [] });

/** Reads a stored value (any shape) into a valid store; an old flat history (chatMemory.js) becomes one chat. */
export function normaliseThreads(raw, { legacy = null, now = Date.now() } = {}) {
  const out = emptyThreads();
  if (raw && Array.isArray(raw.threads)) {
    for (const t of raw.threads.slice(0, THREADS_MAX)) {
      if (!t || typeof t.id !== 'string') continue;
      const messages = (Array.isArray(t.messages) ? t.messages : []).map(keepMessage).filter(Boolean).slice(-THREAD_MESSAGES_MAX);
      out.threads.push({ id: t.id.slice(0, 60), title: str(t.title, 120) || threadTitle(messages), renamed: !!t.renamed, created: Number(t.created) || now, updated: Number(t.updated) || now, messages, ...keepSummary(t.summary) });
    }
  }
  if (!out.threads.length && Array.isArray(legacy) && legacy.length) {
    const messages = keepableFlat(legacy).map(keepMessage).filter(Boolean);
    if (messages.length) {
      const at = Date.parse(messages[0].at) || now;
      out.threads.push({ id: `t-legacy-${at}`, title: threadTitle(messages), renamed: false, created: at, updated: Date.parse(messages[messages.length - 1].at) || now, messages });
    }
  }
  return out;
}

/** Writes a chat's messages: merges by message id (no duplicates), keeps order, newest chat first, caps both lists. */
export function upsertThread(store, id, messages, { now = Date.now(), lang = 'bn' } = {}) {
  const kept = (messages ?? []).map(keepMessage).filter(Boolean);
  const threads = [...(store?.threads ?? [])];
  const i = threads.findIndex((t) => t.id === id);
  const old = i >= 0 ? threads[i] : null;
  if (!old && !kept.some((m) => m.who === 'user')) return store ?? emptyThreads(); // a chat starts with a question
  const seen = new Map((old?.messages ?? []).map((m) => [m.id, m]));
  for (const m of kept) {
    const was = seen.get(m.id);
    const next = { ...was, ...m };
    if (!was || JSON.stringify(was) !== JSON.stringify(next)) seen.set(m.id, next);
  }
  const merged = [...seen.values()].slice(-THREAD_MESSAGES_MAX);
  const changed = !old || merged.length !== old.messages.length || merged.some((m, k) => m !== old.messages[k]);
  if (!changed) return store;
  const next = { id, title: old?.renamed ? old.title : threadTitle(merged, lang), renamed: !!old?.renamed, created: old?.created ?? now, updated: now, messages: merged, ...keepSummary(old?.summary) };
  if (i >= 0) threads.splice(i, 1);
  threads.unshift(next);
  return { v: THREADS_VERSION, threads: threads.slice(0, THREADS_MAX) };
}

export const deleteThread = (store, id) => ({ v: THREADS_VERSION, threads: (store?.threads ?? []).filter((t) => t.id !== id) });
export function renameThread(store, id, title) {
  const t = String(title ?? '').replace(/\s+/g, ' ').trim().slice(0, 120);
  if (!t) return store;
  return { v: THREADS_VERSION, threads: (store?.threads ?? []).map((x) => (x.id === id ? { ...x, title: t, renamed: true } : x)) };
}

/** Every saved message, oldest chat first: what chatMemory() summarises across chats. */
export const allMessages = (store) => [...(store?.threads ?? [])].reverse().flatMap((t) => t.messages);

/** Chats in date groups for the sidebar: today, yesterday, the last 7 days, the last 30 days, older. */
export function groupThreads(threads, now = Date.now()) {
  const day = (ms) => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const today = day(now), D = 86400000;
  const groups = [['today', 'আজ', 'Today'], ['yesterday', 'গতকাল', 'Yesterday'], ['week', 'গত ৭ দিন', 'Previous 7 days'], ['month', 'গত ৩০ দিন', 'Previous 30 days'], ['older', 'আরও আগে', 'Older']]
    .map(([key, bn, en]) => ({ key, bn, en, threads: [] }));
  for (const t of [...(threads ?? [])].sort((a, b) => b.updated - a.updated)) {
    const d = day(t.updated);
    const g = d >= today ? 0 : d >= today - D ? 1 : d >= today - 7 * D ? 2 : d >= today - 30 * D ? 3 : 4;
    groups[g].threads.push(t);
  }
  return groups.filter((g) => g.threads.length);
}

/** Chats whose title or words contain the search (case-insensitive), newest first. */
export function searchThreads(threads, q) {
  const s = String(q ?? '').trim().toLowerCase();
  if (!s) return threads ?? [];
  return (threads ?? []).filter((t) => t.title.toLowerCase().includes(s) || t.messages.some((m) => String(m.text).toLowerCase().includes(s)));
}

// ── files ──
const CSV_COLS = ['chat_id', 'chat_title', 'time', 'who', 'text', 'tags', 'model', 'checked', 'sources'];
// Excel runs a cell that starts with = + - @ (or tab/CR) as a formula: such cells get a leading apostrophe.
const cell = (v) => {
  let s = v == null ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const iso = (v) => { const t = typeof v === 'number' ? v : Date.parse(v); return Number.isFinite(t) ? new Date(t).toISOString() : ''; };

/** The chats as CSV that Excel opens with Bangla intact (UTF-8 with a byte-order mark), one row per message. */
export function threadsToCSV(store) {
  const rows = [CSV_COLS.join(',')];
  for (const t of store?.threads ?? []) for (const m of t.messages) {
    rows.push([t.id, t.title, iso(m.at ?? t.updated), m.who === 'user' ? 'person' : 'chakra', m.text, (m.tags ?? []).join(' '), m.model ?? '',
      m.checkOk === true ? 'yes' : m.checkOk === false ? 'no' : '', (m.sources ?? []).map((x) => x.url).join(' ')].map(cell).join(','));
  }
  return `﻿${rows.join('\r\n')}\r\n`;
}

/** The chats as JSON, with who they belong to, for import on another phone. */
export function threadsToJSON(store, { role = null, person = null, app = 'agros', now = Date.now() } = {}) {
  return JSON.stringify({ format: 'agros.chakra-history', version: THREADS_VERSION, app, role, person, exported: new Date(now).toISOString(), threads: store?.threads ?? [] }, null, 1);
}

/** Splits CSV text into rows of cells (quotes, doubled quotes and newlines inside quotes). */
export function parseCSV(text) {
  const rows = []; let row = [], cur = '', q = false;
  const s = String(text ?? '').replace(/^﻿/, '');
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (q) { if (ch === '"') { if (s[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; continue; }
    if (ch === '"') q = true;
    else if (ch === ',') { row.push(cur); cur = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && s[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; }
    else cur += ch;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  return rows.filter((r) => r.some((c) => c !== ''));
}

/**
 * Reads an exported file (our JSON or CSV) and merges its chats into the store: a chat with the same id gains the
 * messages it lacks. Returns { store, chats, messages } added, or { error }. Never runs or trusts the text: it is the
 * person's own words, shown and sent to the AI as history like any typed message.
 */
export function importThreads(store, text, { now = Date.now() } = {}) {
  const s = String(text ?? '');
  if (!s.trim()) return { error: 'empty' };
  if (s.length > IMPORT_MAX_BYTES) return { error: 'too_large' };
  let incoming = [];
  const trimmed = s.replace(/^﻿/, '').trimStart();
  if (trimmed.startsWith('{')) {
    let j; try { j = JSON.parse(trimmed); } catch { return { error: 'bad_file' }; }
    if (j?.format !== 'agros.chakra-history' || !Array.isArray(j.threads)) return { error: 'bad_file' };
    incoming = normaliseThreads({ threads: j.threads }, { now }).threads;
  } else {
    const rows = parseCSV(trimmed);
    const head = rows.shift() ?? [];
    const col = (name) => head.indexOf(name);
    if (col('chat_id') < 0 || col('who') < 0 || col('text') < 0) return { error: 'bad_file' };
    const byId = new Map();
    rows.forEach((r, k) => {
      const id = r[col('chat_id')]; if (!id) return;
      const unq = (v) => (typeof v === 'string' && /^'[=+\-@\t\r]/.test(v) ? v.slice(1) : v);
      const t = byId.get(id) ?? { id, title: unq(r[col('chat_title')]) || '', messages: [] };
      const at = r[col('time')] || null;
      t.messages.push({ id: `${id}-csv-${k}`, who: r[col('who')] === 'person' ? 'user' : 'bot', text: unq(r[col('text')]) ?? '', at, tags: (r[col('tags')] || '').split(' ').filter(Boolean) });
      byId.set(id, t);
    });
    incoming = normaliseThreads({ threads: [...byId.values()].map((t) => ({ ...t, created: Date.parse(t.messages[0]?.at) || now, updated: Date.parse(t.messages[t.messages.length - 1]?.at) || now })) }, { now }).threads;
  }
  if (!incoming.length) return { error: 'no_chats' };
  const threads = [...(store?.threads ?? [])];
  let chats = 0, messages = 0;
  for (const t of incoming) {
    const i = threads.findIndex((x) => x.id === t.id);
    if (i < 0) { threads.push(t); chats++; messages += t.messages.length; continue; }
    const have = new Set(threads[i].messages.map((m) => m.id));
    const add = t.messages.filter((m) => !have.has(m.id) && !threads[i].messages.some((x) => x.who === m.who && x.text === m.text));
    if (add.length) { threads[i] = { ...threads[i], messages: [...threads[i].messages, ...add].slice(-THREAD_MESSAGES_MAX) }; messages += add.length; }
  }
  threads.sort((a, b) => b.updated - a.updated);
  return { store: { v: THREADS_VERSION, threads: threads.slice(0, THREADS_MAX) }, chats, messages };
}
