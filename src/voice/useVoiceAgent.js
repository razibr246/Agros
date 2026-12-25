import { useCallback, useEffect, useRef, useState } from 'react';
import { useStore, soilData, demo } from '../store';
import { createSession, greeting, respond } from './brain.js';
import { farmerSnapshot, officerSnapshot } from './snapshot.js';
import { createRecognizer, sttSupported, recorderSupported, createAudioRecorder, transcribeVoiceTurn, ttsSupported, speakNatural, stopSpeaking, loadVoices, pickVoice, voiceSupport } from './speech.js';
import { replyTemplate as template, advisoryText } from '../engine/advice.js';
import { findField, fieldSay } from '../engine/myFields.js';
import { smallTalk } from '../engine/smallTalk.js';
import { useRadar } from '../radar/useRadar';
import { districtOf } from '../radar/aman';

let uid = 0;
const mk = (who, text, extra = {}) => ({ id: `m${++uid}`, who, text, ...extra });

// Ties the pure brain to the app: snapshot in, effects out (applied through the same reducer actions the buttons use),
// and browser speech in both directions.
export function useVoiceAgent(role) {
  const store = useStore();
  const ref = useRef(store);
  ref.current = store;
  const radar = useRadar(role !== 'farmer', districtOf(store.officerUpazila.id), store.officerUpazila.id);
  const radarRef = useRef(radar);
  radarRef.current = radar;

  const sessionRef = useRef(null);
  if (!sessionRef.current || sessionRef.current.role !== role) sessionRef.current = createSession({ role, lang: store.s.lang });

  const [messages, setMessages] = useState([]);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [interim, setInterim] = useState('');
  const [error, setError] = useState(null);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [handsFree, setHandsFree] = useState(false);
  const [bnVoice, setBnVoice] = useState(null); // null = unknown yet
  const recRef = useRef(null);
  const audioRecRef = useRef(null);
  const flags = useRef({});
  flags.current = { autoSpeak, handsFree };

  const snapNow = useCallback(() => {
    const c = ref.current;
    return role === 'farmer'
      ? farmerSnapshot(c, { clim: c.clim, soilData, unions: demo.unions })
      : officerSnapshot(c, role, { clim: c.officerClim, soilData, templateFn: template, advisoryFn: advisoryText, radar: radarRef.current.summary });
  }, [role]);

  useEffect(() => { loadVoices().then((v) => setBnVoice(!!pickVoice(v, 'bn'))); }, []);

  const apply = useCallback((effects) => {
    const c = ref.current;
    for (const e of effects) {
      if (e.type === 'addRequest') { c.dispatch({ type: 'addRequest', req: e.req }); c.toast('অনুরোধ পাঠানো হয়েছে', 'Request sent'); }
      else if (e.type === 'addAdvisory') c.dispatch({ type: 'addAdvisory', adv: e.adv });
      else if (e.type === 'updateRequest') c.dispatch({ type: 'updateRequest', ids: e.ids, patch: e.patch });
      else if (e.type === 'escalate') c.dispatch({ type: 'escalate', esc: e.esc });
      else if (e.type === 'setLang') c.dispatch({ type: 'set', patch: { lang: e.lang } });
      else if (e.type === 'stop') { stopSpeaking(); setSpeaking(false); }
    }
  }, []);

  const startListening = useCallback(() => {
    if (!sttSupported()) {
      if (!recorderSupported()) { setError('no-stt'); return; }
      stopSpeaking(); setSpeaking(false); setError(null); setInterim('');
      const lang = sessionRef.current.lang;
      const ar = createAudioRecorder({
        onStart: () => { setListening(true); setInterim(lang === 'bn' ? 'শুনছি…' : 'Listening…'); },
        onData: async ({ base64, mime }) => {
          audioRecRef.current = null;
          setListening(false);
          setInterim(lang === 'bn' ? 'কথা বুঝছি…' : 'Transcribing…');
          const tr = await transcribeVoiceTurn({ base64, mime, lang });
          setInterim('');
          if (tr.ok && tr.text) sendRef.current(tr.text, { spoken: true });
          else setError('stt-error');
        },
        onError: (code) => {
          audioRecRef.current = null;
          setListening(false);
          setInterim('');
          setError(code === 'not-allowed' ? 'mic-denied' : 'stt-error');
        },
        onEnd: (got) => { if (!got) { audioRecRef.current = null; setListening(false); setInterim(''); } },
      });
      audioRecRef.current = ar;
      ar?.start();
      return;
    }
    stopSpeaking(); setSpeaking(false); setError(null); setInterim('');
    const rec = createRecognizer({
      lang: sessionRef.current.lang,
      onStart: () => setListening(true),
      onInterim: (t) => setInterim(t),
      onFinal: (t) => { setInterim(''); sendRef.current(t, { spoken: true }); },
      onEnd: () => { setListening(false); setInterim(''); },
      onError: (code) => { setListening(false); setError(code === 'not-allowed' || code === 'service-not-allowed' ? 'mic-denied' : code === 'no-speech' ? 'no-speech' : code === 'language-not-supported' ? 'lang-unsupported' : code === 'network' ? 'net-needed' : 'stt-error'); },
    });
    recRef.current = rec;
    try { rec.start(); } catch { setListening(false); }
  }, []);

  const say = useCallback(async (text) => {
    if (!flags.current.autoSpeak || !ttsSupported()) return { ok: false, reason: 'unsupported' };
    setSpeaking(true);
    const r = await speakNatural(text, sessionRef.current.lang, { fast: true, onEnd: () => { setSpeaking(false); if (flags.current.handsFree) startListening(); } });
    if (sessionRef.current.lang === 'bn') setBnVoice(!!r.voice);
    if (!r.ok) {
      setSpeaking(false);
      if (r.reason === 'no-bangla-voice') setBnVoice(false);
      if (flags.current.handsFree) startListening();
    }
    return r;
  }, [startListening]);

  const lastField = useRef(null);
  const send = useCallback(async (text, opts = {}) => {
    const clean = String(text ?? '').trim();
    if (!clean) return;
    const c = ref.current;
    const session = sessionRef.current;
    session.lang = c.s.lang;
    setMessages((m) => [...m, mk('user', clean, { spoken: !!opts.spoken })]);
    // ordinary talk, and the state of one of the farmer's own fields, as in the Chakra chat (useChakra.js); a yes/no being waited for comes first
    if (!session.state) {
      let line = smallTalk(clean);
      if (!line && role === 'farmer') {
        const book = await import('../components/chakra/fieldBook').catch(() => null), fields = book?.fieldBook(c) ?? [];
        const found = fields.length ? findField(clean, fields, { lastId: lastField.current }) : null;
        if (found?.ask === 'one') lastField.current = found.field.id;
        line = (await book?.pastSay(clean, found, fields, c).catch(() => null)) ?? null;
        if (!line && fields.length) { const [bn, en] = await Promise.all(['bn', 'en'].map((l) => book.fertSay(clean, found, fields, c, l).catch(() => null))); if (bn) line = { bn, en }; } // "what was here two years ago"
        if (!line && found?.ask && found.state) line = fieldSay(found);
      }
      if (line) {
        const words = line[/[\u0980-\u09FF]{2,}/.test(clean) ? 'bn' : session.lang];
        setMessages((m) => [...m, mk('bot', words)]);
        say(words);
        return;
      }
    }
    const waiting = session.state;
    const res = respond(clean, snapNow(), session);
    if (role === 'officer' && !waiting && !res.effects.length && !session.state) { // as in the Chakra chat: the upazila's own data, not the nearest passage
      const lang = /[\u0980-\u09FF]{2,}/.test(clean) ? 'bn' : session.lang, h = await import('../components/chakra/officeSource').then((m) => m.officeAnswer(clean, c, lang)).catch(() => null);
      if (h) { setMessages((m) => [...m, mk('bot', h.text)]); say(h.text); return; }
    }
    apply(res.effects);
    setMessages((m) => [...m, mk('bot', res.say, { rows: res.rows, chips: res.chips, nav: res.nav, effects: res.effects.filter((e) => e.type !== 'stop' && e.type !== 'setLang').length })]);
    say(res.say);
  }, [apply, role, say, snapNow]);
  const sendRef = useRef(send);
  sendRef.current = send;

  const stopListening = useCallback(() => {
    if (audioRecRef.current) { audioRecRef.current.stop(); return; }
    try { recRef.current?.stop(); } catch { /* not started */ }
    setListening(false);
  }, []);
  const toggleListen = useCallback(() => { if (listening) stopListening(); else startListening(); }, [listening, startListening, stopListening]);

  const replay = useCallback((text) => say(text), [say]);
  const silence = useCallback(() => { stopSpeaking(); setSpeaking(false); }, []);

  // Greeting appears as text immediately; it is only spoken after the person's first tap (browsers block autoplay audio).
  const reset = useCallback(() => {
    stopSpeaking();
    try { audioRecRef.current?.cancel(); } catch { /* idle */ }
    audioRecRef.current = null;
    stopListening();
    const session = createSession({ role, lang: ref.current.s.lang });
    sessionRef.current = session;
    const g = greeting(snapNow(), session);
    setMessages([mk('bot', g.say, { chips: g.chips })]);
    return g.say;
  }, [role, snapNow, stopListening]);
  useEffect(() => { reset(); return () => { stopSpeaking(); try { audioRecRef.current?.cancel(); } catch { /* idle */ } try { recRef.current?.abort(); } catch { /* idle */ } }; }, [role]); // eslint-disable-line react-hooks/exhaustive-deps

  return {
    messages, listening, speaking, interim, error, autoSpeak, setAutoSpeak, handsFree, setHandsFree, send, toggleListen, replay, silence, reset,
    support: { ...voiceSupport(), bnVoice }, radarStatus: radar.status,
    // What the brain is waiting for (a yes/no, or dictation), so the phone keypad can answer 1 = yes, 2 = no.
    pending: sessionRef.current.state?.kind ?? null, startListening, stopListening,
  };
}
