// Business and impact on one page: what an answer costs (measured), what a season costs to serve, who pays, how it
// grows, what travels abroad, the KPIs fixed before the pilot, and where the service is not yet equal.
// Measured numbers come from docs/evidence/*.json (npm run evidence -- --live, npm run eval:fairness).
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Coins, Users, Globe2, Target, Scale, Route as RouteIcon, CheckCircle2, CircleDashed, ArrowRight } from 'lucide-react';
import { useStore } from '../../store';
import { Card, Note, PageHeader, Tags } from '../../components/ui';
import { num, bnDigits } from '../../engine/dates';
import { seasonCost, farmersCovered, SMS_TK } from '../../engine/costToServe';
import { TK_PER_USD } from '../../engine/exchange';
import { IMPACT_KPIS, PORTABILITY, ROLLOUT } from '../../data/impactKpis';
import { GATE_NAMES } from '../../engine/cropModels';
import cost from '../../../docs/evidence/ai_cost.json';
import fair from '../../../docs/evidence/fairness.json';

const MODELS = [['gemini-3.5-flash-lite', 'Gemini 3.5 Flash-Lite'], ['gemini-4-hydrogen', 'Gemini 4 Hydrogen']];

function Head({ icon: Icon, children, tags }) {
  return <h2 className="flex flex-wrap items-center gap-2.5 text-[20px] font-bold text-ink"><Icon size={20} className="text-primary-700" aria-hidden />{children}{tags && <Tags list={tags} />}</h2>;
}
function Slider({ label, value, set, min, max, step, show }) {
  return (
    <label className="block text-[14px] font-semibold">
      <span className="flex justify-between gap-3"><span>{label}</span><span className="tabular text-primary-800">{show}</span></span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => set(Number(e.target.value))} className="mt-2 h-6 w-full accent-primary-700" />
    </label>
  );
}

export default function Business() {
  const { s, T, L } = useStore();
  const lang = s.lang, n = (v, dp = 0) => num(v, lang, { dp });
  const [model, setModel] = useState(MODELS[1][0]);
  const [answers, setAnswers] = useState(20);
  const [parts, setParts] = useState(12);
  const [fee, setFee] = useState(150000);
  const usd = cost.usdOnModel[model];
  const c = useMemo(() => seasonCost({ usdPerAnswer: usd, answers, smsParts: parts }), [usd, answers, parts]);
  const covered = farmersCovered({ feeTk: fee, perFarmerTk: c.totalTk });
  const crops = Object.entries(fair.photos?.crops ?? {}).map(([id, x]) => ({ id, ...x, pct: Math.round((100 * x.right) / x.n) })).sort((a, b) => b.pct - a.pct);

  return (
    <div className="page-shell mx-auto max-w-5xl space-y-10 overflow-x-hidden px-4 pb-12 pt-28 sm:px-6">
      <PageHeader eyebrow={T('ব্যবসা ও প্রভাব', 'Business and impact')}
        title={T('কৃষকের জন্য ফ্রি। খরচ কত, কে দেবে, কীভাবে বাড়বে।', 'Free for farmers. What it costs, who pays, how it grows.')}
        subtitle={T('মাপা সংখ্যা আর এখনো পরীক্ষা বাকি এমন ধারণা এখানে আলাদা করা আছে। Agros-এর এখনো কোনো টাকা দেওয়া গ্রাহক নেই।', 'Measured numbers and untested ideas are kept apart here. Agros has no paying customer yet.')} />

      <section className="space-y-4" aria-labelledby="cost">
        <div id="cost"><Head icon={Coins}>{T('একজন কৃষকের এক মৌসুমের খরচ', 'One farmer, one season: the cost')}</Head></div>
        <div className="grid gap-4 lg:grid-cols-[1.05fr_1fr]">
          <Card className="space-y-5 p-5">
            <fieldset>
              <legend className="mb-2 text-[14px] font-semibold">{T('কোন AI মডেল', 'Which AI model')}</legend>
              <div className="flex flex-wrap gap-2">
                {MODELS.map(([id, name]) => (
                  <button key={id} type="button" aria-pressed={model === id} onClick={() => setModel(id)} className={`min-h-[44px] rounded-xl border px-3.5 text-[14px] font-semibold ${model === id ? 'border-primary-700 bg-primary-700 text-white' : 'border-border bg-white text-ink hover:bg-canvas'}`}>{name}</button>
                ))}
              </div>
            </fieldset>
            <Slider label={T('AI উত্তর, এক মৌসুমে', 'AI answers in a season')} value={answers} set={setAnswers} min={0} max={100} step={5} show={n(answers)} />
            <Slider label={T('এসএমএস (ভাগ), এক মৌসুমে', 'SMS parts in a season')} value={parts} set={setParts} min={0} max={60} step={2} show={n(parts)} />
            <p className="text-[13px] leading-6 text-muted">{T(
              `প্রতি উত্তরে গড়ে ${n(cost.perAnswer.input)} টোকেন যায়, ${n(cost.perAnswer.output)} আসে: ${n(cost.answers)}টি আসল প্রশ্নে মাপা, ${bnDigits(cost.run.slice(0, 10))}। দাম Google-এর প্রকাশিত। এসএমএস প্রতি ভাগ ৳${n(SMS_TK.high, 2)}, এক বিক্রেতার দরতালিকা। কত উত্তর আর এসএমএস লাগবে, সেটা ধারণা।`,
              `An answer uses ${n(cost.perAnswer.input)} tokens in and ${n(cost.perAnswer.output)} out: measured on ${n(cost.answers)} real questions, ${cost.run.slice(0, 10)}. Prices are Google’s published ones. SMS is Tk ${n(SMS_TK.high, 2)} a part, from one seller’s price list. How many of each a farmer needs is an assumption.`)}</p>
          </Card>
          <Card className="flex flex-col justify-between gap-5 p-5">
            <div aria-live="polite">
              <p className="text-[14px] text-muted">{T('একজন কৃষক, এক মৌসুম', 'One farmer, one season')}</p>
              <p className="font-display text-[44px] font-bold leading-tight tabular text-ink">৳{n(c.totalTk, 1)}</p>
              <p className="text-[14px] text-muted">{T(`AI ৳${n(c.aiTk, 1)} + এসএমএস ৳${n(c.smsTk, 1)}; প্রতি উত্তর ৳${n(usd * TK_PER_USD, 2)}`, `AI Tk ${n(c.aiTk, 1)} + SMS Tk ${n(c.smsTk, 1)}; one answer Tk ${n(usd * TK_PER_USD, 2)}`)}</p>
            </div>
            <div className="border-t border-border pt-4">
              <Slider label={T('ধরা যাক অফিস বা কর্মসূচি মৌসুমে দেয়', 'Say an office or programme pays, a season')} value={fee} set={setFee} min={25000} max={500000} step={25000} show={`৳${n(fee)}`} />
              <p className="mt-2 text-[15px]">{covered == null || covered === Infinity ? T('খরচ শূন্য ধরা হয়েছে।', 'The cost is set to zero.') : <>{T('তাতে চলে ', 'That runs ')}<b className="tabular">{n(covered)}</b>{T(' জন কৃষকের AI ও এসএমএস।', ' farmers’ AI and SMS.')}</>}</p>
              <p className="mt-1 text-[13px] leading-6 text-muted">{T('ফি একটা উদাহরণ, প্রস্তাবিত দাম নয়। মাঠকর্মী, প্রশিক্ষণ, সার্ভার আর ভয়েস এতে নেই।', 'The fee is an example, not a quoted price. Field staff, training, servers and voice are not in it.')}</p>
            </div>
          </Card>
        </div>
      </section>

      <section className="space-y-4">
        <Head icon={Users}>{T('কে কী পায়, কে দেয়', 'Who gets what, who pays')}</Head>
        <Card className="divide-y divide-border p-0">
          {[
            [T('কৃষক', 'Farmer'), T('মৌসুমের পরিকল্পনা, সেচের দিন, রোগের পরামর্শ, বাংলায়', 'Season plan, watering days, crop problems, in Bangla'), T('সব সময় ফ্রি', 'Always free')],
            [T('উপজেলা কৃষি অফিস', 'Upazila agriculture office'), T('কোন জমি আগে দেখতে হবে, অনুমোদন করা এসএমএস, সই করা পরামর্শ', 'Which farms to see first, approved SMS, signed advice'), T('পরীক্ষা বাকি: উপজেলা-ভিত্তিক ফি', 'To test: a fee per upazila')],
            [T('জলবায়ু কর্মসূচি, এনজিও', 'Climate programmes, NGOs'), T('নিজেদের ইউনিয়নে একই সেবা আর প্রভাবের হিসাব', 'The same service in their unions, with an impact log'), T('পরীক্ষা বাকি: প্রকল্পের চুক্তি', 'To test: a project contract')],
            [T('ব্যাংক, বীমা', 'Banks, insurers'), T('জমির ঝুঁকির তথ্য, শুধু কৃষকের সম্মতিতে', 'Field risk data, only with the farmer’s consent'), T('পরীক্ষা বাকি: API-র দাম', 'To test: a priced API')],
          ].map(([who, what, pay]) => (
            <div key={who} className="grid gap-1 px-5 py-4 sm:grid-cols-[1fr_1.8fr_1.2fr] sm:gap-4">
              <p className="font-bold">{who}</p><p className="text-[14.5px] leading-6 text-ink/85">{what}</p><p className="text-[14px] font-semibold text-primary-800">{pay}</p>
            </div>
          ))}
        </Card>
      </section>

      <section className="space-y-4">
        <Head icon={RouteIcon}>{T('কীভাবে বাড়বে', 'How it grows')}</Head>
        <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {ROLLOUT.map((r, i) => (
            <li key={r.id}><Card className="h-full p-4">
              <p className="text-[17px] font-bold">{L(r.name)}</p>
              <p className="mt-1.5 text-[13.5px] leading-6 text-muted"><b className="text-ink">{i ? T('আগে চাই: ', 'Needs first: ') : T('শুরু হবে: ', 'Starts with: ')}</b>{L(r.gate)}</p>
            </Card></li>
          ))}
        </ol>
      </section>

      <section className="space-y-4">
        <Head icon={Globe2}>{T('অন্য দেশে কী লাগবে', 'What another country needs')}</Head>
        <div className="grid gap-3 sm:grid-cols-2">
          {PORTABILITY.map((p) => (
            <div key={p.id} className="flex gap-3 rounded-2xl border border-border bg-white p-4">
              {p.ready ? <CheckCircle2 size={20} className="mt-0.5 shrink-0 text-emerald-700" aria-hidden /> : <CircleDashed size={20} className="mt-0.5 shrink-0 text-amber-700" aria-hidden />}
              <div><p className="font-bold">{L(p.name)} <span className={`text-[13px] font-semibold ${p.ready ? 'text-emerald-800' : 'text-amber-800'}`}>{p.ready ? T('যেমন আছে চলে', 'works as it is') : T('নতুন কাজ লাগবে', 'needs local work')}</span></p><p className="text-[14px] leading-6 text-muted">{L(p.note)}</p></div>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-4">
        <Head icon={Target}>{T('সাফল্য মাপার সংখ্যা, পাইলটের আগেই ঠিক করা', 'How success is measured, fixed before the pilot')}</Head>
        <Card className="divide-y divide-border p-0">
          {IMPACT_KPIS.map((k) => (
            <div key={k.id} className="grid gap-1 px-5 py-4 md:grid-cols-[1.3fr_1.7fr_1.4fr] md:gap-4">
              <div><p className="font-bold">{L(k.name)}</p><p className={`text-[13px] font-semibold ${k.state === 'measured' ? 'text-emerald-800' : 'text-amber-800'}`}>
                {k.id === 'answers' ? T(`মাপা: ${n(fair.agent.bn.right + fair.agent.en.right)}/${n(fair.agent.bn.n + fair.agent.en.n)}`, `Measured: ${fair.agent.bn.right + fair.agent.en.right} of ${fair.agent.bn.n + fair.agent.en.n}`)
                  : k.id === 'cost' ? T(`মাপা: ৳${n(cost.usdOnModel[MODELS[0][0]] * TK_PER_USD, 2)}–${n(cost.usdOnModel[MODELS[1][0]] * TK_PER_USD, 2)}`, `Measured: Tk ${n(cost.usdOnModel[MODELS[0][0]] * TK_PER_USD, 2)}–${n(cost.usdOnModel[MODELS[1][0]] * TK_PER_USD, 2)}`)
                    : T('পাইলটে মাপা হবে', 'To be measured in the pilot')}</p></div>
              <p className="text-[14px] leading-6 text-ink/85">{L(k.how)}</p>
              <p className="text-[14px] leading-6 text-muted"><b className="text-ink">{T('সীমা: ', 'Limit: ')}</b>{L(k.stop)}</p>
            </div>
          ))}
        </Card>
      </section>

      <section className="space-y-4">
        <Head icon={Scale}>{T('সেবা কি সবার জন্য সমান?', 'Is the service equal for everyone?')}</Head>
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="space-y-3 p-5">
            <h3 className="text-[16px] font-bold">{T('ভাষা: বাংলা ও ইংরেজিতে সমান', 'Language: Bangla and English come out equal')}</h3>
            <p className="text-[14.5px] leading-7">{T(
              `যাচাইয়ে পাস: বাংলা ${n(fair.agent.bn.right)}/${n(fair.agent.bn.n)}, ইংরেজি ${n(fair.agent.en.right)}/${n(fair.agent.en.n)}। সময়: ${n(fair.agent.bn.medianMs / 1000, 1)} ও ${n(fair.agent.en.medianMs / 1000, 1)} সেকেন্ড। প্রশ্ন কম (${n(fair.agent.bn.n)}টি করে), তাই ছোট পার্থক্য ধরা পড়বে না।`,
              `Passed the check: Bangla ${fair.agent.bn.right} of ${fair.agent.bn.n}, English ${fair.agent.en.right} of ${fair.agent.en.n}. Time: ${n(fair.agent.bn.medianMs / 1000, 1)} and ${n(fair.agent.en.medianMs / 1000, 1)} seconds. With ${fair.agent.bn.n} questions each, a small gap would not show.`)}</p>
            <h3 className="pt-1 text-[16px] font-bold">{T('এখনো মাপা হয়নি', 'Not measured yet')}</h3>
            <p className="text-[14.5px] leading-7">{T('নারী ও পুরুষ কৃষক, পড়তে না জানা মানুষ, বয়স, জমির মাপ আর আঞ্চলিক উচ্চারণ। ময়মনসিংহ বিভাগের কোনো উপজেলার নিজস্ব তথ্য এখনো নেই।', 'Women and men farmers, people who do not read, age, farm size and regional speech. No upazila in Mymensingh division has its own data yet.')}</p>
          </Card>
          {crops.length > 0 && <Card className="p-5">
            <h3 className="text-[16px] font-bold">{T('ফসল: ছবির মডেল সমান নয়', 'Crop: the photo models are not equal')} <Tags list={['MODEL']} /></h3>
            <p className="mt-1 text-[13.5px] leading-6 text-muted">{T('ওয়েবের যে ছবিগুলো মডেল আগে দেখেনি, তাতে প্রথম উত্তর কতবার ঠিক:', 'How often the first guess was right on web photos the models had never seen:')}</p>
            <ul className="mt-3 space-y-2">
              {crops.map((x) => (
                <li key={x.id} className="grid grid-cols-[88px_1fr_92px] items-center gap-3 text-[14px]">
                  <span className="truncate font-semibold capitalize">{L(GATE_NAMES[x.id] ?? { bn: x.id, en: x.id })}</span>
                  <span className="h-2.5 overflow-hidden rounded-full bg-canvas"><span className="block h-full rounded-full bg-primary-600" style={{ width: `${x.pct}%` }} /></span>
                  <span className="text-right tabular">{n(x.pct)}% <span className="text-muted">({n(x.right)}/{n(x.n)})</span></span>
                </li>
              ))}
            </ul>
          </Card>}
        </div>
        <Note tone="gold">{T('দুর্বল ফসলে অ্যাপ "হতে পারে" বলে, কোনো স্প্রে দেখায় না, আর ছবিটা কৃষি অফিসারের কাছে পাঠাতে বলে।', 'For a weak crop the app says “may be”, shows no spray, and asks to send the photo to the agriculture officer.')}</Note>
      </section>

      <nav className="flex flex-wrap gap-x-6 gap-y-2 text-[15px] font-semibold text-primary-800" aria-label={T('আরও দেখুন', 'See also')}>
        <Link to="/team" className="inline-flex min-h-[44px] items-center gap-1.5 hover:underline">{T('মাঠের প্রমাণ', 'Field proof')}<ArrowRight size={16} aria-hidden /></Link>
        <Link to="/whitepaper" className="inline-flex min-h-[44px] items-center gap-1.5 hover:underline">{T('কারিগরি বিবরণ', 'How it is built')}<ArrowRight size={16} aria-hidden /></Link>
        <Link to="/officer/triage" className="inline-flex min-h-[44px] items-center gap-1.5 hover:underline">{T('অফিসারের পাতা', 'The officer’s page')}<ArrowRight size={16} aria-hidden /></Link>
      </nav>
    </div>
  );
}
