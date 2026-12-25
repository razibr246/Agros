// The home page in the Nakshi Field (নকশি মাঠ) look: shown at "/" only when the person has switched the look on
// (useLook). The original Home stays the default. Same promises as Home, sewn in kantha stitch, alpana and gamchha;
// every link goes to a real page, and anything not built wears the red PROPOSAL thread.
import { Link } from 'react-router-dom';
import { useStore } from '../../store';
import { PROJECT_EVENT } from '../../config/brand';
import { Motif, ThreadTag, GamchhaBand } from '../../components/nakshi/Nakshi';
import SeasonWheel from '../../components/nakshi/SeasonWheel';
import { useLook } from '../../components/nakshi/useLook';
import { ROLES, PROBLEMS } from './NakshiDesign';

const BLEND = 'linear-gradient(108deg, #5b3524 0%, #a0522d 22%, #d7263d 44%, #c9517a 58%, #1e2a5a 80%, #006a4e 100%)';
const dyed = { background: BLEND, WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent', WebkitTextFillColor: 'transparent' };
const shell = { width: '100%', maxWidth: 1240, margin: '0 auto', padding: '0 clamp(16px, 4vw, 40px)' };

// The four steps of a season plan, in the order the farmer does them.
const STEPS = [
  { role: 'farmer', bn: 'জমি বুঝে নিন', en: 'Know your field', bnText: '২৫ মৌসুমের নাসার আবহাওয়া, দেশের স্টেশনের সঙ্গে মিলিয়ে।', enText: '25 seasons of NASA weather, matched to Bangladesh’s stations.' },
  { role: 'bank', bn: 'মাটি বুঝে নিন', en: 'Know your soil', bnText: 'মাটি টক না ক্ষারীয়, জৈব পদার্থ কতটা, পানি নামে কিনা।', enText: 'How acidic it is, how much organic matter, how it drains.' },
  { role: 'officer', bn: 'আপনার চাওয়া বলুন', en: 'Say what matters', bnText: 'কম সেচ, বেশি আয়, কম ঝুঁকি, নাকি আগাম ফসল।', enText: 'Less water, more income, less risk or an early harvest.' },
  { role: 'driver', bn: 'সুপারিশ আর কারণ', en: 'Get the answer', bnText: 'একই ফসল, সময় বদল, না অন্য ফসল — হিসাব সহ।', enText: 'Keep, adjust or shift — with the working behind it.' },
];
const TOOLS = [
  ['farmer', 'আজকের কাজ', 'Today’s jobs', '/farmer/today'],
  ['buyer', 'ন্যায্য দামে বিক্রি', 'Sell at a fair price', '/farmer/sell'],
  ['bank', 'ঋণের পাসপোর্ট', 'Credit passport', '/farmer/credit'],
  ['coldstore', 'ফসলের ডাক্তার', 'Crop doctor', '/farmer/doctor'],
  ['driver', 'ট্রাক বুক', 'Book a truck', '/farmer/truck'],
  ['officer', 'পরামর্শ যাচাই', 'Check signed advice', '/verify'],
];

// Hero art, all decoration (aria-hidden): two doyel crossing the sky, kantha flowers and an alpana ring of rice-paste
// dots turning behind the wheel. They hold still when the device asks for less motion.
function Doyel({ top, t, dl, scale = 1, color = '#fffdf6' }) {
  return (
    <svg className="nk-art nk-doyel" aria-hidden="true" viewBox="0 0 60 30" width={60 * scale} height={30 * scale} style={{ top, left: 0, '--nk-t': t, '--nk-dl': dl }}>
      <path d="M8 18 C18 14 30 14 42 17 L54 13 L48 19 C40 23 22 24 8 18 Z" fill={color} />
      <path d="M44 15 L56 10" stroke={color} strokeWidth="2" strokeLinecap="round" />
      <path className="nk-wing" d="M20 17 C24 6 32 3 36 4 C32 10 30 14 30 17 Z" fill={color} opacity=".85" />
      <circle cx="46" cy="15.5" r="1.1" fill="#131b3d" />
    </svg>
  );
}
function KanthaFlower({ style, color, dl }) {
  return (
    <svg className="nk-art nk-bloom" aria-hidden="true" viewBox="0 0 40 40" width="40" height="40" style={{ ...style, '--nk-dl': dl }}>
      {[0, 60, 120, 180, 240, 300].map((a) => (
        <ellipse key={a} cx="20" cy="9" rx="4.5" ry="8" fill="none" stroke={color} strokeWidth="1.4" strokeDasharray="2 2.4" transform={`rotate(${a} 20 20)`} />
      ))}
      <circle cx="20" cy="20" r="3" fill={color} />
    </svg>
  );
}
function AlpanaRing() {
  return (
    <svg className="nk-art nk-alpana" aria-hidden="true" viewBox="0 0 200 200" style={{ left: '50%', top: '50%', width: '128%', aspectRatio: '1', translate: '-50% -50%' }}>
      {Array.from({ length: 36 }, (_, i) => {
        const a = (i * 10 * Math.PI) / 180;
        return <circle key={i} cx={100 + 96 * Math.cos(a)} cy={100 + 96 * Math.sin(a)} r={i % 3 ? 1.2 : 2.4} fill="#f6d98b" opacity=".75" />;
      })}
      {Array.from({ length: 12 }, (_, i) => (
        <path key={i} d="M100 6 C104 12 104 16 100 20 C96 16 96 12 100 6 Z" fill="none" stroke="#f08aa3" strokeWidth=".9" transform={`rotate(${i * 30} 100 100)`} />
      ))}
    </svg>
  );
}

function Section({ id, title, sub, children }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} style={{ ...shell, display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <GamchhaBand style={{ width: 120, background: BLEND }} />
        <h2 id={`${id}-h`} className="nk-display" style={{ margin: 0, fontSize: 'clamp(28px, 3.4vw, 42px)' }}>{title}</h2>
        {sub && <p style={{ margin: 0, maxWidth: 680, fontSize: 16.5, lineHeight: 1.55, color: 'var(--nk-muted)' }}>{sub}</p>}
      </div>
      {children}
    </section>
  );
}

export default function NakshiHome() {
  const { T } = useStore();
  const [, setLook] = useLook();
  return (
    <div className="nk nk-cloth" style={{
      minHeight: '100vh', paddingTop: 'calc(var(--ag-bar-h, 0px) + 112px)', paddingBottom: 48, display: 'flex', flexDirection: 'column', gap: 'clamp(48px, 7vw, 88px)',
      backgroundImage: 'radial-gradient(rgba(160,82,45,.08) 1px, transparent 1.4px), radial-gradient(60% 40% at 8% 6%, rgba(215,38,61,.12), transparent 70%), radial-gradient(50% 40% at 95% 30%, rgba(30,42,90,.12), transparent 70%)',
      backgroundSize: '14px 14px, auto, auto',
    }}>
      {/* Hero: indigo cloth, a haldi running stitch, the dyed headline and today's place on the season wheel */}
      <section aria-labelledby="nk-home-h" style={shell}>
        <div className="nk-hero" style={{ position: 'relative', overflow: 'hidden', padding: 'clamp(24px, 5vw, 56px)', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 380px), 1fr))', gap: 'clamp(24px, 4vw, 48px)', alignItems: 'center',
          backgroundImage: 'radial-gradient(70% 60% at 0% 0%, rgba(215,38,61,.28), transparent 70%), radial-gradient(60% 60% at 100% 100%, rgba(0,106,78,.35), transparent 70%)' }}>
          <Doyel top="10%" t="26s" dl="0s" />
          <Doyel top="22%" t="34s" dl="-14s" scale={0.7} color="#f6d98b" />
          <KanthaFlower style={{ right: '3%', top: '6%' }} color="#f08aa3" dl="0s" />
          <KanthaFlower style={{ left: '2%', bottom: '5%' }} color="#f6d98b" dl="-2s" />
          <KanthaFlower style={{ left: '46%', bottom: '3%' }} color="#9fd8c0" dl="-3.5s" />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14, minWidth: 0, position: 'relative' }}>
            <span className="nk-tag" style={{ alignSelf: 'flex-start', '--nk-thread': 'var(--nk-haldi)', background: 'transparent' }}>{T(PROJECT_EVENT.bn, PROJECT_EVENT.en)}</span>
            <p className="nk-bn-display nk-rise" style={{ margin: 0, fontSize: 'clamp(40px, 6.4vw, 78px)', color: 'var(--nk-haldi)', '--nk-dl': '.1s' }}>ঠিক বীজ, ন্যায্য দাম</p>
            <h1 id="nk-home-h" className="nk-display nk-rise" style={{ '--nk-dl': '.3s', margin: 0, fontSize: 'clamp(34px, 4.6vw, 60px)' }}>
              {T('মাঠ থেকে বাজার পর্যন্ত।', 'Sow right. Sell fair.')}{' '}
              <span style={{ background: 'linear-gradient(100deg, #f6d27a, #f08aa3 50%, #9fd8c0)', WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent', WebkitTextFillColor: 'transparent' }}>
                {T('কৃষকের পাশে।', 'From field to market.')}
              </span>
            </h1>
            <p style={{ margin: 0, maxWidth: 560, fontSize: 17, lineHeight: 1.6, color: 'var(--nk-haldi-soft)' }}>
              {T('Agros আপনার জমি পড়ে ২৫ মৌসুমের নাসার আবহাওয়া আর জমির মাটি দিয়ে। কী বুনবেন, কোন সপ্তাহে, কবে সেচ — আর তাপপ্রবাহ বা নদীর পানি বাড়ার আগেই সতর্ক করে। ফসল উঠলে ক্রেতা, হিমাগার আর ট্রাক — উপজেলা অফিসের যাচাই করা পাতায়।',
                'Agros reads your field against 25 seasons of NASA weather and the local soil. It says what to sow, which week and when to water, and warns you before a heatwave or a rising river. After harvest: buyers, cold stores and trucks, checked by your upazila office.')}
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 6 }}>
              <Link to="/farmer/plan" className="nk-btn" style={{ background: 'var(--nk-haldi)', color: 'var(--nk-neel-deep)', outlineColor: 'var(--nk-neel-deep)' }}>{T('আমার জমির পরিকল্পনা', 'Plan my field')}</Link>
              <Link to="/market" className="nk-btn" style={{ background: 'transparent', outlineColor: 'var(--nk-haldi-soft)', border: '1.5px solid rgba(246,217,139,.5)' }}>{T('সরাসরি ক্রেতা বাজার', 'Direct buyer market')}</Link>
              <Link to="/login" className="nk-btn" style={{ background: 'transparent', outlineColor: 'transparent', textDecoration: 'underline', textUnderlineOffset: 4 }}>{T('সাইন ইন', 'Sign in')}</Link>
            </div>
          </div>
          <div style={{ position: 'relative', minWidth: 0 }}>
            <AlpanaRing />
            <div className="nk-rise" style={{ '--nk-dl': '.2s', position: 'relative', background: 'var(--nk-paper)', color: 'var(--nk-ink)', borderRadius: 24, padding: 'clamp(12px, 2vw, 20px)', outline: '2px dashed var(--nk-kusum)', outlineOffset: -8, boxShadow: '0 30px 60px -30px rgba(0,0,0,.6)' }}>
              <SeasonWheel size={380} compact />
            </div>
          </div>
        </div>
      </section>

      <Section id="nk-how" title={T('এক মৌসুমের পরিকল্পনা, চার ধাপে', 'One season’s plan, in four steps')}
        sub={T('একটি জমির জন্য একটি প্রশ্নের উত্তর: এই মৌসুমে কী, কবে, আর তার পরে কী।', 'One question, answered for one field: what to plant this season, when, and what comes after it.')}>
        <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))', gap: 16 }}>
          {STEPS.map((s, k) => (
            <li key={s.en} className={`nk-card nk-role-${s.role}`} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <span className="nk-display" style={{ fontSize: 40, lineHeight: 1, color: 'var(--nk-thread)' }}>{T(['১', '২', '৩', '৪'][k], String(k + 1))}</span>
              <strong className="nk-bn" style={{ fontSize: 19 }}>{T(s.bn, s.en)}</strong>
              <span style={{ fontSize: 14.5, lineHeight: 1.55, color: 'var(--nk-muted)' }}>{T(s.bnText, s.enText)}</span>
            </li>
          ))}
        </ol>
        <Link to="/farmer/plan" className="nk-btn" style={{ alignSelf: 'flex-start' }}>{T('পরিকল্পনা শুরু করুন', 'Start the plan')}</Link>
      </Section>

      <Section id="nk-problems-home" title={<>{T('তিন সমস্যা, ', 'Three problems, ')}<span style={dyed}>{T('Agros-এর উত্তর', 'and what Agros does')}</span></>}
        sub={T('প্রতিটি উত্তর একটি চালু পাতা; সীমাবদ্ধতাও লেখা আছে।', 'Every answer is a working page, and its limits are written beside it.')}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))', gap: 16 }}>
          {PROBLEMS.map((p) => (
            <div key={p.id} className={`nk-card nk-role-${p.role}`} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <Motif role={p.role} size={44} color="var(--nk-thread)" />
                <strong className="nk-bn" style={{ fontSize: 19, lineHeight: 1.3 }}>{T(p.bn, p.en)}</strong>
              </div>
              <p style={{ margin: 0, fontSize: 14.5, lineHeight: 1.5, color: 'var(--nk-muted)' }}>{p.problem}</p>
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: 14.5, lineHeight: 1.65 }}>
                {p.answers.map(([txt, to]) => <li key={txt}><Link to={to} style={{ color: 'var(--nk-thread)', textUnderlineOffset: 3 }}>{txt}</Link></li>)}
              </ul>
              <span style={{ marginTop: 'auto', fontSize: 12.5, color: 'var(--nk-muted)', borderTop: '1.5px dashed var(--nk-hair)', paddingTop: 8 }}>{p.honest}</span>
            </div>
          ))}
        </div>
      </Section>

      <Section id="nk-tools" title={T('আজই খুলুন', 'Open today')}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 180px), 1fr))', gap: 12 }}>
          {TOOLS.map(([role, bn, en, to]) => (
            <Link key={to} to={to} className={`nk-card nk-role-${role}`} style={{ display: 'flex', alignItems: 'center', gap: 10, textDecoration: 'none', color: 'var(--nk-ink)' }}>
              <Motif role={role} size={34} color="var(--nk-thread)" />
              <span className="nk-bn" style={{ fontWeight: 600, fontSize: 15.5 }}>{T(bn, en)}</span>
            </Link>
          ))}
        </div>
      </Section>

      <Section id="nk-doors" title={<>{T('প্রতিটি মানুষের ', 'A door for ')}<span style={dyed}>{T('নিজের দরজা', 'every role')}</span></>}
        sub={T('কৃষক, অফিসার, ক্রেতা, হিমাগার, চালক আর ব্যাংক — প্রত্যেকের নিজের সুতোর রং।', 'Farmer, officer, buyer, cold store, driver and bank — each sews in its own thread colour.')}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 250px), 1fr))', gap: 16 }}>
          {ROLES.map((r) => (
            <div key={r.id} className={`nk-card nk-role-${r.id}`} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <Motif role={r.id} size={50} color="var(--nk-thread)" />
                <div>
                  <div className="nk-bn" style={{ fontWeight: 600, fontSize: 20, lineHeight: 1.2 }}>{T(r.bn, r.en)}</div>
                  <div style={{ fontSize: 13, color: 'var(--nk-muted)' }}>{T(r.en, r.motif)}</div>
                </div>
              </div>
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: 14, lineHeight: 1.6 }}>{r.holds.map((h) => <li key={h}>{h}</li>)}</ul>
              {r.to ? <Link to={r.to} className="nk-btn nk-btn-plain" style={{ marginTop: 'auto', alignSelf: 'flex-start', minHeight: 40 }}>{T('খুলুন', 'Open')}</Link>
                : <span style={{ marginTop: 'auto' }}><ThreadTag kind="PROPOSAL">{T('এখনো তৈরি হয়নি', 'not built')}</ThreadTag></span>}
            </div>
          ))}
        </div>
      </Section>

      <section aria-label={T('তথ্যের উৎস', 'Where the numbers come from')} style={shell}>
        <div className="nk-card nk-role-officer" style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center', justifyContent: 'space-between' }}>
          <p style={{ margin: 0, maxWidth: 760, fontSize: 14.5, lineHeight: 1.6 }}>
            {T('আবহাওয়া, বৃষ্টি, রাডার, মাটি, দাম আর ফলন আসল তথ্য; কৃষক, অনুরোধ আর মালিকেরা নমুনা। প্রতিটি সংখ্যার পাশে লেখা থাকে সেটি কোথা থেকে এসেছে।',
              'Climate, rain, radar, soil, prices and yields are real data; farmers, requests and owners are samples. Every number says where it came from.')}
          </p>
          <span style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Link to="/team" className="nk-btn nk-btn-plain">{T('দল ও মাঠের প্রমাণ', 'Team and field proof')}</Link>
            <Link to="/design" className="nk-btn nk-btn-plain">{T('নকশার ভাষা', 'The design language')}</Link>
          </span>
        </div>
      </section>

      <footer style={{ ...shell, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="nk-gamchha" style={{ background: BLEND, height: 12 }} />
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center', justifyContent: 'space-between', fontSize: 14 }}>
          <span style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
            <Link to="/docs" style={{ color: 'var(--nk-ink)' }}>{T('ডক', 'Docs')}</Link>
            <Link to="/whitepaper" style={{ color: 'var(--nk-ink)' }}>{T('হোয়াইটপেপার', 'Whitepaper')}</Link>
            <Link to="/credits" style={{ color: 'var(--nk-ink)' }}>{T('ছবির কৃতিত্ব', 'Photo credits')}</Link>
            <Link to="/verify" style={{ color: 'var(--nk-ink)' }}>{T('পরামর্শ যাচাই', 'Verify advice')}</Link>
          </span>
          <button type="button" className="nk-btn nk-btn-plain" onClick={() => setLook('classic')}>{T('আসল নকশায় ফিরুন', 'Back to the original design')}</button>
        </div>
      </footer>
    </div>
  );
}
