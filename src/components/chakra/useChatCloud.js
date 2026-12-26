// Keeps the signed-in person's Chakra chats in step with their account (api/_memory.js, rules in engine/chatCloud.js): brings the
// chats of another phone on opening, saves new messages a few seconds after they are said, and asks for a short summary of a chat once
// it has grown or is left. Everything stays on the phone too, so nothing here can hold up or lose a conversation.
import { useCallback, useEffect, useRef, useState } from 'react';
import { unsent, markOf, isSaved, mergeCloud, wantsSummary, SEND_MAX, KEEP_DAYS } from '../../engine/chatCloud';

const read = (k) => { try { return JSON.parse(localStorage.getItem(k) || '{}') ?? {}; } catch { return {}; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* full or blocked: it is sent again next time */ } };

/** `account`: the signed-in account's id, or null (then nothing leaves the phone). `apply(fn)`: changes the saved list and writes it. */
export function useChatCloud({ account, role, person, listKey, threads, apply, openId, lang }) {
  // `used`: something of this list may be on the server; `gone`: deleted here, not yet confirmed there, so it is asked again until it is
  const offKey = `${listKey}.cloud-off`, sentKey = `${listKey}.cloud`, goneKey = `${listKey}.cloud-gone`, usedKey = `${listKey}.cloud-used`;
  const [on, setOnState] = useState(true);
  const [state, setState] = useState('off'); // off | saving | saved | waiting (no network, or the server has no memory yet)
  useEffect(() => { try { setOnState(localStorage.getItem(offKey) !== '1'); } catch { setOnState(true); } }, [offKey]);
  const live = Boolean(account && person && on);
  const now = useRef(null);
  now.current = { threads, openId, lang, live, listKey };
  const dead = useRef(new Set()); // deleted while a save was on its way
  const saving = useRef(null); // the chat whose words are on their way now
  const busy = useRef(false), again = useRef(false), asked = useRef(new Map()), pulled = useRef(null);
  const q = `role=${role}&person=${encodeURIComponent(person ?? '')}`;
  const post = useCallback(async (body) => {
    const r = await fetch('/api/memory', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ role, person, ...body }) });
    if (!r.ok) throw Object.assign(new Error('memory'), { status: r.status });
    return r.json();
  }, [role, person]);

  // One id that cannot be deleted never holds up the others. An id whose save is still on its way stays on the list; push() clears it after.
  const flushGone = useCallback(async (id = null) => {
    let failed = null;
    for (const x of new Set([...(id ? [id] : []), ...Object.keys(read(goneKey))])) {
      try { await post({ op: 'forget', id: x }); } catch (e) { if (![400, 404].includes(e.status)) { failed = e; continue; } } // refused as no chat's id: the server never had it
      const left = read(goneKey), sent = read(sentKey); delete sent[x]; write(sentKey, sent);
      if (saving.current === x) left[x] = 1; else delete left[x];
      write(goneKey, left);
    }
    if (failed) throw failed;
  }, [post, goneKey, sentKey]);
  // a delete the network lost is asked again on opening and when the network is back, with cloud memory switched off too
  useEffect(() => {
    if (!account || !person) return undefined;
    const f = () => { flushGone().catch(() => {}); };
    f(); window.addEventListener('online', f); return () => window.removeEventListener('online', f);
  }, [account, person, flushGone]);

  const push = useCallback(async () => {
    if (busy.current) { again.current = true; return; }
    busy.current = true;
    const here = () => now.current.live && now.current.listKey === listKey;
    try {
      const sent = read(sentKey);
      for (const t of now.current.threads.threads) {
        if (!here()) return;
        if (!t.messages.length || dead.current.has(t.id) || isSaved(t, sent[t.id])) continue;
        setState('saving');
        const list = unsent(t, sent[t.id]);
        write(usedKey, { yes: 1 }); // before the first word goes, so a delete never takes "not finished" for "not there"
        saving.current = t.id;
        try { for (let i = 0; i < list.length && !dead.current.has(t.id); i += SEND_MAX) await post({ op: 'save', chat: { id: t.id, title: t.title, renamed: t.renamed, created: t.created, updated: t.updated, messages: list.slice(i, i + SEND_MAX) } }); } finally {
          saving.current = null;
          if (dead.current.has(t.id)) write(goneKey, { ...read(goneKey), [t.id]: 1 });
        }
        if (dead.current.has(t.id)) { await flushGone(t.id); continue; }
        sent[t.id] = markOf(t); write(sentKey, sent);
      }
      setState('saved');
      // one summary at a time: a chat just left first, the open one only when it has grown
      const t = now.current.threads.threads.find((x) => wantsSummary(x, { open: x.id === now.current.openId }) && isSaved(x, sent[x.id]) && asked.current.get(x.id) !== x.messages.length);
      if (t && here()) {
        asked.current.set(t.id, t.messages.length);
        const r = await post({ op: 'sum', id: t.id, lang: now.current.lang }).catch(() => null);
        if (r?.summary && here()) { apply((st) => ({ ...st, threads: st.threads.map((x) => (x.id === t.id ? { ...x, summary: r.summary } : x)) })); again.current = true; }
      }
    } catch { setState('waiting'); } finally {
      busy.current = false;
      if (again.current) { again.current = false; if (now.current.live) setTimeout(() => push(), 3000); }
    }
  }, [apply, listKey, post, flushGone, sentKey, goneKey, usedKey]);

  // on opening: what other phones saved, newest first
  useEffect(() => {
    if (!live) { setState('off'); pulled.current = null; return undefined; }
    if (pulled.current === listKey) return undefined;
    pulled.current = listKey;
    let stop = false;
    (async () => {
      try {
        const r = await fetch(`/api/memory?${q}`, { credentials: 'same-origin', cache: 'no-store' });
        if (!r.ok) throw new Error('memory');
        const all = (await r.json()).chats, wiped = read(goneKey), chats = all.filter((c) => !wiped[c.id]), sent = read(sentKey), mine = new Map(now.current.threads.threads.map((t) => [t.id, t])), there = new Set(chats.map((c) => c.id));
        if (all.length) write(usedKey, { yes: 1 });
        const gone = Object.keys(sent).filter((id) => !there.has(id));
        const want = chats.filter((c) => c.n > (mine.get(c.id)?.messages.length ?? 0) || (c.updated > (mine.get(c.id)?.updated ?? 0))).slice(0, 200), got = [];
        for (let i = 0; i < want.length && !stop; i += 4) got.push(...await Promise.all(want.slice(i, i + 4).map(async (c) => {
          const x = c.n ? await fetch(`/api/memory?op=chat&${q}&id=${encodeURIComponent(c.id)}`, { credentials: 'same-origin', cache: 'no-store' }).then((y) => (y.ok ? y.json() : null)).catch(() => null) : null;
          return x?.chat ?? { ...c, messages: [] };
        })));
        if (stop) return;
        const known = new Set(want.map((c) => c.id)), rest = chats.filter((c) => !known.has(c.id) && c.summary && mine.has(c.id)).map((c) => ({ ...c, messages: [] }));
        apply((st) => mergeCloud(st, [...got, ...rest], { gone }));
        for (const id of gone) delete sent[id];
        for (const c of got) if (!mine.has(c.id) && c.messages?.length) sent[c.id] = markOf(c);
        write(sentKey, sent);
        setState('saved');
        push();
      } catch { if (!stop) { setState('waiting'); pulled.current = null; } }
    })();
    return () => { stop = true; if (pulled.current === listKey) pulled.current = null; };
  }, [live, listKey, q, sentKey, goneKey, usedKey, apply, push]);

  // new words: a few seconds after they are said, and again when the network is back
  useEffect(() => { if (!live) return undefined; const t = setTimeout(push, 4000); return () => clearTimeout(t); }, [live, threads, openId, push]);
  useEffect(() => { if (!live) return undefined; const f = () => push(); window.addEventListener('online', f); return () => window.removeEventListener('online', f); }, [live, push]);

  /** Deleted here means deleted there; true once the server says so. */
  const forget = useCallback(async (id = null) => {
    if (!account) return true;
    for (const t of id ? [id] : now.current.threads.threads.map((x) => x.id)) dead.current.add(t);
    if (id) write(goneKey, { ...read(goneKey), [id]: 1 });
    try {
      if (id) await flushGone(id);
      else { await post({ op: 'forget' }); write(sentKey, {}); write(goneKey, saving.current ? { [saving.current]: 1 } : {}); if (!saving.current) write(usedKey, {}); }
      return true;
    } catch { return !read(usedKey).yes && !Object.keys(read(sentKey)).length; } // true only when nothing of this list ever left the phone
  }, [account, post, flushGone, sentKey, goneKey, usedKey]);
  const setOn = useCallback((v) => { setOnState(v); try { v ? localStorage.removeItem(offKey) : localStorage.setItem(offKey, '1'); } catch { /* blocked */ } }, [offKey]);
  return { signedIn: Boolean(account), on, setOn, state, forget, keepDays: KEEP_DAYS };
}
