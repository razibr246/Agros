// চক্র দল (Chakra team) with its own brain: the crew's specialists as tool-using agents (engine/agentTeam.js), run by
// an open language model on this device (src/ai/localLLM.js, WebGPU) or by the fixed rules when there is no model.
// Nothing typed here leaves the device. Every model answer is checked against what the tools returned (AT1/AT2);
// a failed check gives the rules' answer instead. Agents never act: a proposal goes to চক্র এজেন্ট for approval.
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bot, Cpu, Download, Send, ListTree, ShieldCheck, Gauge, Atom } from 'lucide-react';
import { useStore } from '../../store';
import { Card, Note, PageHeader, Tags } from '../../components/ui';
import { runTeam } from '../../engine/agentTeam';
import { farmerTasks } from '../../engine/chakra';
import { searchRAG, mayRead } from '../../engine/chakraLLM';
import { daysBetween, bnDigits } from '../../engine/dates';
import HARVEST from '../../data/harvest/harvest_records.json';
import { LOCAL_MODELS, hasWebGPU, loadLocalModel, localLLM, localModelLoaded } from '../../ai/localLLM';

// Measured scores, present only once scripts/check/agent_eval.mjs has been run (see the file for how).
const EVAL = Object.values(import.meta.glob('../../data/models/colab/agent_eval_results.json', { eager: true, import: 'default' }))[0] ?? null;
// Next-year yield forecast scores (notebooks/local/run_yield.py), and the FAOSTAT records the market watch forecasts from.
const YF = Object.values(import.meta.glob('../../data/models/colab/yield_forecast_results.json', { eager: true, import: 'default' }))[0] ?? null;
const QR = Object.values(import.meta.glob('../../data/models/colab/quantum_results.json', { eager: true, import: 'default' }))[0] ?? null;

const QUICK = [
  { bn: 'আজ কি সেচ দেব?', en: 'Should I water today?' },
  { bn: 'এখন কি ওষুধ স্প্রে করব?', en: 'Should I spray now?' },
  { bn: 'ফসল কবে বেচব?', en: 'When should I sell?' },
  { bn: 'অফিস থেকে উত্তর এসেছে?', en: 'Did the office reply?' },
  { bn: 'আগামী বছর ধানের ফলন কত হতে পারে?', en: 'What rice yield next year?' },
];

const knowledge = (q) => {
  const r = searchRAG(q, { topK: 3, allow: mayRead() });
  return (r?.results ?? r ?? []).map((x) => x.chunk ?? x).map((c, i) => ({ id: c.id ?? `${i}`, title: c.title, bn: c.bn ?? c.text, en: c.en ?? c.text }));
};

export default function AgentTeam() {
  const store = useStore();
  const { s, T, L } = store;
  const lang = s.lang;
  const [modelId, setModelId] = useState(LOCAL_MODELS[0].id);
  const [load, setLoad] = useState({ state: localModelLoaded() ? 'ready' : 'idle', progress: 0, text: '' });
  const [question, setQuestion] = useState('');
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState(null);
  const [err, setErr] = useState(null);

  // The same context চক্র এজেন্ট's crew reads (components/chakra/useChakra.js).
  const { ctx, tasks } = useMemo(() => {
    const { farmer: f, chosen, weather, water, today, daysAfter, confirmedPlan, upazila, unreadAdvisories } = store;
    const hw = chosen.hw;
    const c = {
      farmer: f, today, officer: upazila.officer, water, alerts: [],
      weather: { rain7: weather?.rain7 ?? null, rainNext3: weather?.rainNext3 ?? null, tmax: weather?.tmax ?? null },
      plan: { crop: { id: chosen.crop.id, ...chosen.crop.name }, confirmed: !!confirmedPlan, daysToPlant: -daysAfter },
      harvest: hw ? { daysTo: daysBetween(today, hw.start), glut: chosen.glut?.level, hold: null, crop: { id: chosen.crop.id, ...chosen.crop.name } } : null,
      requests: s.requests.filter((r) => r.farmerId === f.id), unread: unreadAdvisories,
    };
    return { ctx: c, tasks: farmerTasks(c) };
  }, [store, s.requests]);

  const start = async () => {
    setErr(null); setLoad({ state: 'loading', progress: 0, text: '' });
    try {
      await loadLocalModel(modelId, { onProgress: ({ progress, text }) => setLoad({ state: 'loading', progress, text }) });
      setLoad({ state: 'ready', progress: 1, text: '' });
    } catch (e) { setLoad({ state: 'idle', progress: 0, text: '' }); setErr(String(e?.message ?? e)); }
  };
  const ask = async (q) => {
    const text = (q ?? question).trim();
    setBusy(true); setErr(null);
    try {
      const llm = load.state === 'ready' ? localLLM() : null;
      setRes(await runTeam({ role: 'farmer', ctx, tasks, question: text, llm, lang, knowledge, yields: HARVEST.crops }));
    } catch (e) { setErr(String(e?.message ?? e)); }
    setBusy(false);
  };
  const factOf = (k) => res?.facts?.find((f) => f.key === k);
  const pct = (x) => (x == null ? '–' : `${lang === 'bn' ? bnDigits(Math.round(x * 100)) : Math.round(x * 100)}%`);

  return (
    <div className="space-y-5">
      <PageHeader eyebrow={T('নিজের যন্ত্রে চলা এআই', 'AI that runs on your own device')} title={T('চক্র দল', 'Chakra team')}
        subtitle={T('আবহাওয়া, ডাক্তার, বাজার, পরিকল্পনা আর অফিস: পাঁচ বিশেষজ্ঞ এজেন্ট, প্রত্যেকে শুধু নিজের হাতিয়ার ব্যবহার করে। একজন সমন্বয়ক ঠিক করে কে কাজ করবে। ভাষা-মডেল চলে এই ফোন বা কম্পিউটারেই; ইন্টারনেট বা চাবি লাগে না।', 'Weather, doctor, market, planner and office: five specialist agents, each using only its own tools, and a coordinator that decides who works. The language model runs on this phone or computer; no internet or key needed.')}
        tags={['AI', 'RULE']} />

      <Card className="p-5">
        <h2 className="flex items-center gap-2 text-[18px] font-bold"><Cpu size={19} className="text-primary-700" aria-hidden />{T('মডেল', 'Model')} <Tags list={['AI']} /></h2>
        {!hasWebGPU() && <Note tone="gold" className="mt-2">{T('এই ব্রাউজারে WebGPU নেই, তাই নিজস্ব মডেল চলবে না। দল তখন নির্দিষ্ট নিয়মে উত্তর দেয়।', 'This browser has no WebGPU, so the on-device model cannot run. The team then answers by its fixed rules.')}</Note>}
        <div className="mt-3 flex flex-wrap gap-2" role="radiogroup" aria-label={T('মডেল বাছুন', 'Choose a model')}>
          {LOCAL_MODELS.map((m) => (
            <button key={m.id} type="button" role="radio" aria-checked={modelId === m.id} disabled={load.state === 'loading'} onClick={() => setModelId(m.id)}
              className={`min-h-11 rounded-2xl px-4 text-left text-[14px] ring-1 ${modelId === m.id ? 'bg-primary-800 text-white ring-primary-800' : 'bg-white ring-line'}`}>
              <b>{m.name}</b> · {m.size} · {L(m.note)}
            </button>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          {load.state !== 'ready' ? (
            <button type="button" onClick={start} disabled={!hasWebGPU() || load.state === 'loading'}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary-800 px-4 text-[15px] font-bold text-white disabled:opacity-50">
              <Download size={17} aria-hidden />{load.state === 'loading' ? T('নামছে…', 'Downloading…') : T('নামিয়ে চালু করুন (একবারই)', 'Download and start (once)')}
            </button>
          ) : <span className="text-[14px] font-bold text-emerald-700">{T('মডেল চালু: ', 'Model running: ')}{localModelLoaded()}</span>}
          <span className="text-[13px] text-muted">{T('প্রথমবার ১–১.৫ জিবি নামবে, পরে ফোনেই থাকে। মডেল না চালালেও দল নিয়মে উত্তর দেয়।', 'The first time downloads 1–1.5 GB; it then stays on the device. Without a model the team answers by its rules.')}</span>
        </div>
        {load.state === 'loading' && (
          <div className="mt-3" aria-live="polite">
            <div className="h-2 overflow-hidden rounded bg-line"><div className="h-full bg-primary-700" style={{ width: `${Math.round(load.progress * 100)}%` }} /></div>
            <p className="mt-1 text-[12px] text-muted">{load.text}</p>
          </div>
        )}
        {err && <Note tone="warn" className="mt-3">{err}</Note>}
      </Card>

      <Card className="p-5">
        <h2 className="flex items-center gap-2 text-[18px] font-bold"><Bot size={19} className="text-primary-700" aria-hidden />{T('দলকে জিজ্ঞেস করুন', 'Ask the team')}</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {QUICK.map((q) => <button key={q.en} type="button" disabled={busy} onClick={() => { setQuestion(L(q)); ask(L(q)); }} className="min-h-11 rounded-2xl bg-primary-50 px-3 text-[14px] font-semibold text-primary-800 ring-1 ring-primary-200">{L(q)}</button>)}
        </div>
        <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); ask(); }}>
          <input value={question} onChange={(e) => setQuestion(e.target.value)} placeholder={T('আপনার প্রশ্ন লিখুন', 'Type your question')} aria-label={T('প্রশ্ন', 'Question')}
            className="min-h-11 flex-1 rounded-xl px-3 text-[15px] ring-1 ring-line" />
          <button type="submit" disabled={busy} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-primary-800 px-4 font-bold text-white disabled:opacity-50"><Send size={16} aria-hidden />{busy ? T('ভাবছে…', 'Thinking…') : T('জিজ্ঞেস', 'Ask')}</button>
        </form>
        {res && (
          <div className="mt-4 space-y-3">
            <div className="rounded-2xl bg-primary-50/60 p-4 ring-1 ring-primary-100">
              <div className="mb-1 flex items-center gap-2 text-[12px] font-bold uppercase text-muted">
                {res.mode === 'agents' ? T('এজেন্টদের উত্তর (যাচাই করা)', 'Agents’ answer (checked)') : T('নিয়মের উত্তর', 'Rules’ answer')}
                <Tags list={res.mode === 'agents' ? ['AI', 'RULE'] : ['RULE']} />
              </div>
              <p className="text-[16px] leading-7">{L(res.say) || res.say.bn || res.say.en}</p>
              {res.mode.startsWith('rules (') && <p className="mt-1 text-[12px] text-muted">{T('মডেলের উত্তর যাচাইয়ে টেকেনি, তাই নিয়মের উত্তর দেখানো হলো।', 'The model’s answer failed the checks, so the rules’ answer is shown.')}</p>}
            </div>
            {res.cites.length > 0 && (
              <div>
                <h3 className="text-[14px] font-bold">{T('উত্তর যে তথ্য থেকে', 'Facts the answer rests on')}</h3>
                <ul className="mt-1 space-y-1 text-[13.5px]">{res.cites.map((k) => <li key={k}><code className="rounded bg-line/60 px-1">{k}</code> {factOf(k) ? L(factOf(k).text) : ''}</li>)}</ul>
              </div>
            )}
            {res.proposals.length > 0 && <Note>{T('একটি কাজের প্রস্তাব আছে। দল নিজে কিছু করে না; চক্র এজেন্টে আপনার সম্মতি দিলে তবেই হবে।', 'There is a proposed action. The team does nothing itself; it happens only when you agree in the Chakra agent.')}</Note>}
            <details className="rounded-xl p-3 ring-1 ring-line">
              <summary className="flex cursor-pointer items-center gap-2 text-[14px] font-bold"><ListTree size={16} aria-hidden />{T('কে কী করল (ট্রেস)', 'Who did what (trace)')}</summary>
              <pre className="mt-2 max-h-80 overflow-auto whitespace-pre-wrap text-[12px]">{JSON.stringify({ trace: res.trace, checks: res.checks }, null, 1)}</pre>
            </details>
          </div>
        )}
      </Card>

      <Card className="p-5">
        <h2 className="flex items-center gap-2 text-[18px] font-bold"><Gauge size={19} className="text-primary-700" aria-hidden />{T('মাপা ফল', 'Measured scores')} <Tags list={['AI']} /></h2>
        {!EVAL ? <p className="mt-1 text-[14px] text-muted">{T('এখনো মাপা হয়নি।', 'Not measured yet.')}</p> : (
          <>
            <p className="mt-1 text-[13px] text-muted">{T(`হাতে লেখা ${bnDigits(Object.values(EVAL.runs)[0]?.cases ?? 0)}টি প্রশ্ন (ছয় পরিস্থিতি, বাংলা ও ইংরেজি), মডেল চালানোর আগে লেবেল করা। "ঠিক" = যাচাই পেরিয়েছে আর ঠিক তথ্য উদ্ধৃত করেছে।`, `${Object.values(EVAL.runs)[0]?.cases ?? 0} hand-written questions (six situations, Bangla and English), labelled before any model ran. "Right" = passed the checks and cited the right fact.`)}</p>
            <table className="mt-2 w-full text-[13.5px]">
              <thead><tr className="text-left text-muted"><th className="py-1">{T('কে', 'Who')}</th><th>{T('ঠিক', 'Right')}</th><th>{T('বাংলা', 'Bangla')}</th><th>{T('সঠিক বিশেষজ্ঞ', 'Right specialist')}</th><th>{T('সেকেন্ড/ধাপ', 's/turn')}</th></tr></thead>
              <tbody>{Object.values(EVAL.runs).map((r) => (
                <tr key={r.name} className="border-t border-line"><td className="py-1">{r.name}</td><td>{pct(r.right)}</td><td>{pct(r.byLang?.bn)}</td><td>{pct(r.routed)}</td><td>{r.secondsPerTurn == null ? '–' : r.secondsPerTurn.toFixed(1)}</td></tr>
              ))}</tbody>
            </table>
            <p className="mt-2 text-[12px] text-muted">{T('মডেল মাপা হয়েছে ম্যাকে (MLX, ৪-বিট); ফোনে WebGPU-তে একই মডেল, গতি যন্ত্রভেদে আলাদা।', 'Models measured on a Mac (MLX, 4-bit); the phone runs the same models on WebGPU, at a speed that depends on the device.')}</p>
          </>
        )}
      </Card>

      {YF && (
        <Card className="p-5">
          <h2 className="flex items-center gap-2 text-[18px] font-bold"><Gauge size={19} className="text-primary-700" aria-hidden />{T('ফলনের পূর্বাভাস: মাপা ফল', 'Yield forecast: measured')} <Tags list={['RECORD', 'MODEL']} /></h2>
          <p className="mt-1 text-[13px] text-muted">{T(
            `দেশের প্রতিটি ফসলের পরের বছরের গড় ফলন (FAOSTAT ১৯৬১–২০২৪), প্রতি বছর শুধু আগের বছরগুলো দেখে। পদ্ধতি বাছা হয়েছে ২০০১–২০১২ দিয়ে, মাপা হয়েছে ২০১৩–২০২৪-এ (${bnDigits(YF.test_n)}টি পূর্বাভাস)।`,
            `Next year's national yield of each crop (FAOSTAT 1961–2024), each year from earlier years only. Method chosen on 2001–2012, measured on 2013–2024 (${YF.test_n} forecasts).`)}</p>
          <ul className="mt-2 space-y-1 text-[14px]">
            <li>{T(`৯৫% সীমার ভেতরে আসল ফলন: ${pct(YF.range95?.test_coverage)} (লক্ষ্য ৯৫%)`, `Real yield inside the 95% range: ${pct(YF.range95?.test_coverage)} (goal 95%)`)}</li>
            <li>{T(`নিশ্চিত হলে একটি সংখ্যা: ${pct(YF.selective?.test_answered)} পূর্বাভাসে দেওয়া, তার ${pct(YF.selective?.test_hit_when_answered)} ±১০%-এর মধ্যে (লক্ষ্য ৯৫%)`, `One number only when sure: given for ${pct(YF.selective?.test_answered)} of forecasts, ${pct(YF.selective?.test_hit_when_answered)} of those within ±10% (goal 95%)`)}</li>
            <li>{T(`সব পূর্বাভাস একটি সংখ্যা হিসেবে: ${pct(YF.test_hit)} ±১০%-এর মধ্যে (৯৫% হয়নি)`, `Every forecast as one number: ${pct(YF.test_hit)} within ±10% (not 95%)`)}</li>
          </ul>
          <p className="mt-2 text-[12px] text-muted">{T('এটি দেশের গড়, আপনার জমির নয়।', 'This is the national average, not your field.')}</p>
        </Card>
      )}

      {QR && (
        <Card className="p-5">
          <h2 className="flex items-center gap-2 text-[18px] font-bold"><Atom size={19} className="text-violet-700" aria-hidden />{T('কোয়ান্টাম মডেল (সিমুলেশন): মাপা ফল', 'Quantum models (simulated): measured')} <Tags list={['MODEL']} /></h2>
          <p className="mt-1 text-[13px] text-muted">{T(
            `টমেটো পাতা সুস্থ না রোগা: ল্যাবের ${bnDigits(QR.data.train)}টি ছবিতে শেখা, মাঠের ${bnDigits(QR.data.test)}টি নতুন ছবিতে মাপা। কোনো কোয়ান্টাম কম্পিউটার ব্যবহার হয়নি; ল্যাপটপে নিখুঁত সিমুলেশন।`,
            `Tomato leaf healthy or diseased: learned on ${QR.data.train} lab photos, measured on ${QR.data.test} unseen field photos. No quantum computer was used; exact simulation on a laptop.`)}</p>
          <table className="mt-2 w-full text-[13.5px]"><thead><tr className="text-left text-muted"><th className="py-1 font-semibold">{T('মডেল', 'Model')}</th><th className="font-semibold">{T('সুষম নির্ভুলতা', 'Balanced accuracy')}</th><th className="font-semibold">AUC</th></tr></thead>
            <tbody>{[['kernel_quantum_zz', 'কোয়ান্টাম কার্নেল (৬ কিউবিট)', 'Quantum kernel (6 qubits)'], ['kernel_classical_rbf', 'সাধারণ RBF কার্নেল', 'Classical RBF kernel'], ['vision_quanvolution_logistic', 'কোয়ান্টাম কনভোলিউশন (ছবি)', 'Quanvolution (image)'], ['vision_pixels_logistic', 'সাধারণ পিক্সেল (ছবি)', 'Raw pixels (image)'], ['dl_vqc_reuploading', 'ভ্যারিয়েশনাল কোয়ান্টাম নেট', 'Variational quantum net'], ['dl_classical_logistic', 'সাধারণ লজিস্টিক', 'Classical logistic']].filter(([k]) => QR.results[k]).map(([k, bn, en]) => (
              <tr key={k} className="border-t border-border"><td className="py-1">{T(bn, en)}</td><td className="tabular">{pct(QR.results[k].balancedAccuracy)}</td><td className="tabular">{QR.results[k].auc == null ? '–' : (lang === 'bn' ? bnDigits(QR.results[k].auc.toFixed(2)) : QR.results[k].auc.toFixed(2))}</td></tr>))}</tbody></table>
          <p className="mt-2 text-[12px] text-muted">{T('শুধু ল্যাবের ছবিতে শিখলে মাঠের ছবিতে কোনো মডেলই ভালো নয় (৫০% মানে আন্দাজ)।', 'Learned on lab photos only, no model is good on field photos (50% is a guess).')}</p>
          {QR.fieldCv?.quantum_kernel_zz8 && (<>
            <h3 className="mt-4 text-[15px] font-bold">{T('মাঠের ছবিতে শেখা: DINOv2 বৈশিষ্ট্য থেকে ৮টি সংখ্যা', 'Learned on field photos: 8 numbers from DINOv2 features')}</h3>
            <p className="mt-1 text-[13px] text-muted">{T(
              `PlantDoc-এর ${bnDigits(QR.fieldCv.data.photos)}টি মাঠের টমেটো-ছবি (সুস্থ ${bnDigits(QR.fieldCv.data.healthy)}টি), ৫ ভাগে ক্রস-ভ্যালিডেশন; প্রায় একই ছবি একই ভাগে, সেটিং বাছা শুধু শেখার ছবিতে।`,
              `${QR.fieldCv.data.photos} PlantDoc field tomato photos (${QR.fieldCv.data.healthy} healthy), 5-fold cross-validation; near-duplicate photos kept in one fold, settings chosen on training photos only.`)}</p>
            <table className="mt-2 w-full text-[13.5px]"><thead><tr className="text-left text-muted"><th className="py-1 font-semibold">{T('মডেল', 'Model')}</th><th className="font-semibold">{T('নির্ভুলতা', 'Accuracy')}</th><th className="font-semibold">{T('সুষম', 'Balanced')}</th><th className="font-semibold">AUC</th></tr></thead>
              <tbody>{[['quantum_kernel_zz8', 'কোয়ান্টাম কার্নেল (৮ কিউবিট)', 'Quantum kernel (8 qubits)'], ['classical_rbf8', 'সাধারণ RBF কার্নেল', 'Classical RBF kernel'], ['vqc_reuploading8', 'ভ্যারিয়েশনাল কোয়ান্টাম নেট (৮ কিউবিট)', 'Variational quantum net (8 qubits)'], ['classical_logistic8', 'সাধারণ লজিস্টিক (৮ সংখ্যা)', 'Classical logistic (8 numbers)'], ['classical_logistic768', 'সাধারণ লজিস্টিক (৭৬৮ সংখ্যা)', 'Classical logistic (all 768 numbers)']].filter(([k]) => QR.fieldCv[k]).map(([k, bn, en]) => (
                <tr key={k} className="border-t border-border"><td className="py-1">{T(bn, en)}</td><td className="tabular">{pct(QR.fieldCv[k].accuracy)}</td><td className="tabular">{pct(QR.fieldCv[k].balancedAccuracy)}</td><td className="tabular">{lang === 'bn' ? bnDigits(QR.fieldCv[k].auc.toFixed(2)) : QR.fieldCv[k].auc.toFixed(2)}</td></tr>))}</tbody></table>
          </>)}
          <p className="mt-2 text-[12px] text-muted">{T('ভালো বৈশিষ্ট্য আর মাঠের ছবিতে শিখলে কোয়ান্টাম কার্নেল অনেক ভালো করে, তবু সাধারণ মডেলকে হারায়নি। তাই অ্যাপের সিদ্ধান্তে কোয়ান্টাম মডেল ব্যবহার হয় না।', 'With good features and field photos the quantum kernel does much better, but it still does not beat the classical models. So no quantum model is used for advice in the app.')}</p>
        </Card>
      )}

      <Card className="p-5">
        <h2 className="flex items-center gap-2 text-[18px] font-bold"><ShieldCheck size={19} className="text-primary-700" aria-hidden />{T('যা দল করতে পারে না', 'What the team cannot do')}</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-[14px]">
          <li>{T('কোনো কাজ নিজে করতে পারে না; শুধু প্রস্তাব দেয়, অফিসের নামে কিছু গেলে কর্মকর্তার অনুমোদন লাগে।', 'It cannot act; it only proposes, and anything in the office’s name needs an officer’s approval.')}</li>
          <li>{T('নিজের হাতিয়ারের বাইরে কিছু ডাকতে পারে না; চেষ্টা করলে তা ট্রেসে লেখা থাকে।', 'It cannot call anything outside its own tools; an attempt is written in the trace.')}</li>
          <li>{T('মডেলগুলো অন্যদের খোলা মডেল (Qwen, Gemma), এই প্রকল্পে প্রশিক্ষিত নয়।', 'The models are other people’s open models (Qwen, Gemma), not trained by this project.')}</li>
        </ul>
        <Link to="/farmer/guardian" className="mt-3 inline-block text-[14px] font-bold text-primary-800 underline">{T('ফসল প্রহরী', 'Crop Guardian')}</Link>
      </Card>
    </div>
  );
}
