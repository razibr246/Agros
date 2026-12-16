// /design — the Nakshi Field (নকশি মাঠ) design language, live: roles and their threads, the season
// wheel, the building blocks and the feature map. Red-thread items are proposals, not built.
import { Link } from 'react-router-dom';
import { useStore } from '../../store';
import { Motif, StitchCard, ThreadTag, KanthaProgress, GamchhaBand } from '../../components/nakshi/Nakshi';
import SeasonWheel from '../../components/nakshi/SeasonWheel';
import { useLook } from '../../components/nakshi/useLook';

export const ROLES = [
  { id: 'farmer', bn: 'কৃষক', en: 'Farmer', motif: 'paddy sheaf', to: '/farmer', holds: ['Season wheel and four phases', 'Before sowing, growing, harvest, sell'] },
  { id: 'officer', bn: 'কৃষি অফিসার', en: 'Agriculture officer', motif: 'shapla lotus', to: '/officer/triage', holds: ['Triage of planned farms', 'Weekly brief, signed advice'] },
  { id: 'buyer', bn: 'ক্রেতা ও ভোক্তা', en: 'Buyer and customer', motif: 'river fish', to: '/buyer', holds: ['Lots by district', 'Passport scan, escrow'] },
  { id: 'coldstore', bn: 'হিমাগার', en: 'Cold store', motif: 'alpana star', to: '/coldstore', holds: ['Stock by crop and farmer', 'Licence and receipt loans'] },
  { id: 'driver', bn: 'ট্রাক চালক', en: 'Truck driver', motif: 'wheel', to: '/driver', holds: ['Requests with cited fare', 'Live track, delivery code'] },
  { id: 'bank', bn: 'ব্যাংক', en: 'Bank', motif: 'kolka paisley', to: '/bank', holds: ['Escrow', 'Ledger by union and month'] },
  { id: 'post', bn: 'ডাকঘর', en: 'Post office', motif: 'dak letter', to: null, holds: ['A proposed new role', 'Printed slips, sealed samples'] },
  { id: 'games', bn: 'খেলা', en: 'Games', motif: 'ghuri kite', to: '/farm', holds: ['Harvest Horizon', 'Tara and the Dream Fields'] },
];
// The three agritech problems the challenge names, and what is built in Agros for each (every link is a real page).
export const PROBLEMS = [
  { id: 'middlemen', role: 'buyer', bn: 'ফড়িয়া ও হারানো লাভ', en: 'Middlemen and lost profit',
    problem: 'Farmers lose much of the price to middlemen, and big buyers sit in the cities.',
    answers: [['Gate offer vs carrying it to the hat, with the cited truck fare', '/farmer/sell'], ['Lots listed straight to buyers', '/buyer'], ['Truck booking, escrow and live delivery tracking', '/farmer/truck'], ['National exchange: surplus upazilas matched to short ones', '/officer/exchange']],
    honest: 'Prices typed by the farmer; tracking works between tabs of one browser until a server route exists.' },
  { id: 'loans', role: 'bank', bn: 'ছোট কৃষকের ঋণ', en: 'Loans for small farmers',
    problem: 'Most small farmers have no land deed to pledge, so banks say no or charge too much.',
    answers: [['Credit passport: an explainable score from the farmer’s own records', '/farmer/credit'], ['The bank’s queue: approve, field visit, or decline with a reason', '/bank/loans'], ['Loans on a hash-checked cold-store receipt', '/bank/loans'], ['Office view of passports, counts only', '/officer/finance']],
    honest: 'Rule of thumb, not a validated credit model; no gender, religion, NID or phone is ever used; the bank decides.' },
  { id: 'doctor', role: 'farmer', bn: 'রোগ আর আবহাওয়ার পরামর্শ', en: 'Crop disease and weather advice',
    problem: 'Experts are far away, so sick crops get guessed sprays and too many chemicals.',
    answers: [['Crop doctor: photo of a leaf, answered on the phone for tomato', '/farmer/doctor'], ['Spray check against the live forecast', '/farmer/today'], ['Chakra agent: voice answers checked against app data', '/farmer/voice'], ['Signed advice from the officer, checkable by anyone', '/verify']],
    honest: 'The tomato model answers only when sure; other crops go to the office with the photo.' },
];

const THREAD = { farmer: '#006a4e', officer: '#1e2a5a', buyer: '#8a5d00', coldstore: '#2f5f88', driver: '#d7263d', bank: '#a0522d', post: '#a63a60', games: '#4e8f3a' };

const PHASES = ['Before sowing', 'While it grows', 'Harvest', 'Sell and after'];
// [built pages per phase], [proposal per phase]. Built = exists in Agros now; proposals are ideas only.
const MAP = [
  ['farmer', [['Soil test', 'Support matcher', 'Rain-onset radar'], ['Two-week water plan', 'Crop doctor', 'Farmer update'], ['Cut-dry check', 'Safe-harvest passport', 'Machine hire'], ['District prices', 'Book a truck', 'Impact log']], ['Seed-swap circle', 'Pest bell', 'Straw to mushroom', 'Price-floor alert']],
  ['officer', [['Land applications', 'Account approvals'], ['Triage', 'Weekly brief', 'Visit planner'], ['Call notes with consent'], ['Signed advice receipts', 'National exchange']], ['Seed-lot germination log', 'Visit loop by boat and bike', 'Harvest-day quorum', 'Union price board print']],
  ['buyer', [[], [], ['Passport scan'], ['Lots by district', 'Book a truck', 'Escrow']], ['Pre-book next season', 'Field watch from the satellite', 'Grade on arrival photo', 'Shopper trace tag']],
  ['coldstore', [['Licence papers'], [], ['Stock-in'], ['Lots by farmer', 'Loans on receipts']], ['Space booking before harvest', 'Chamber temperature thread', 'Arrival slot queue', 'Release reminder']],
  ['driver', [[], [], ['Requests with cited fare'], ['Live track', 'Trip messages', 'Earnings']], ['Season route calendar', 'Input delivery runs', 'Return-load match', 'Fuel-cost log']],
  ['bank', [['Branch papers'], [], [], ['Escrow', 'Receipt loans', 'Ledger by union']], ['Input credit on a season plan', 'Weather-index cover', 'Harvest-day advance', 'Savings nudge after sale']],
  ['post', [[], [], [], []], ['Printed season wheel', 'Sealed sample to the lab', 'Printed weekly brief', 'Cash-out and verify counter']],
];

const chip = (c, proposal) => ({
  fontSize: 12.5, border: `1.5px dashed ${proposal ? '#d7263d' : c}`, color: proposal ? '#9e1426' : 'var(--nk-ink)',
  background: proposal ? '#fbe7c4' : 'var(--nk-paper)', borderRadius: 999, padding: '3px 10px', display: 'inline-block',
});

export default function NakshiDesign() {
  const { T } = useStore();
  const [look, setLook] = useLook();
  const roleOf = (id) => ROLES.find((r) => r.id === id);
  return (
    <div className="nk nk-cloth" style={{ padding: 'clamp(16px, 4vw, 48px)', paddingTop: 'clamp(88px, 9vw, 112px)', display: 'flex', flexDirection: 'column', gap: 40 }}>
      <div role="note" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '12px 16px', borderRadius: 16, background: 'var(--nk-paper)', border: '1.5px dashed var(--nk-neel)' }}>
        <span style={{ fontSize: 14.5, lineHeight: 1.5 }}>
          {T('এই পাতা সবসময় নকশি মাঠ দেখায় (নকশার নমুনা)। অ্যাপের বাকি পাতায় এখন: ', 'This page always shows Nakshi Field (it is the design showcase). The rest of the app is now: ')}
          <b>{look === 'nakshi' ? T('নকশি চেহারা', 'the Nakshi look') : T('আসল নকশা', 'the original design')}</b>.
        </span>
        <span style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {look === 'nakshi' && <button type="button" className="nk-btn nk-btn-plain" onClick={() => setLook('classic')}>{T('আসল নকশায় ফিরুন', 'Back to the original design')}</button>}
          <Link to="/" className="nk-btn" onClick={() => {}}>{T('হোম পাতায় যান', 'Go to the home page')}</Link>
        </span>
      </div>
      <header className="nk-hero" style={{ padding: 'clamp(28px, 5vw, 56px)', display: 'flex', flexWrap: 'wrap', gap: 32, alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ flex: '1 1 420px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <p className="nk-bn-display" style={{ margin: 0, fontSize: 'clamp(48px, 8vw, 96px)', color: 'var(--nk-haldi)' }}>নকশি মাঠ</p>
          <h1 className="nk-display" style={{ margin: 0, fontSize: 'clamp(32px, 4.5vw, 56px)' }}>Nakshi Field</h1>
          <p style={{ margin: '8px 0 0', maxWidth: 680, fontSize: 17, lineHeight: 1.55, color: 'var(--nk-haldi-soft)' }}>
            {T('কাঁথার ফোঁড়, আলপনা আর গামছার চেক দিয়ে বোনা Agros-এর নকশা। সেলাই মানে হয়ে গেছে, পেনসিল মানে পরিকল্পনা, লাল সুতো মানে প্রস্তাব।',
              'The Agros design language, sewn from the running stitch of nakshi kantha, the rice-paste lines of alpana and the woven gamchha check. Sewn means done, pencil means planned, red thread means a proposal not yet built.')}
          </p>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
          <Motif role="sun" size={130} color="var(--nk-haldi)" label="Sun over the field, sewn" />
          <button type="button" className="nk-btn" style={{ background: 'var(--nk-haldi)', color: 'var(--nk-neel-deep)', outlineColor: 'var(--nk-neel-deep)' }}
            aria-pressed={look === 'nakshi'} onClick={() => setLook(look === 'nakshi' ? 'classic' : 'nakshi')}>
            {look === 'nakshi' ? T('চালু আছে · বন্ধ করুন', 'On · switch off') : T('এই চেহারা চালু করুন', 'Use this look')}
          </button>
          <span style={{ fontSize: 12.5, color: 'var(--nk-haldi-soft)', maxWidth: 220, textAlign: 'center' }}>
            {T('ঐচ্ছিক। চালু করলে কৃষকের হোমে ঋতুচক্র আসে; এই ফোনে মনে থাকে।', 'Optional. When on, the farmer home shows the season wheel; this phone remembers it.')}
          </span>
        </div>
      </header>

      <section aria-labelledby="nk-problems" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <h2 id="nk-problems" className="nk-display" style={{ margin: 0, fontSize: 32 }}>{T('তিন সমস্যা, Agros-এর উত্তর', 'Three problems, and what Agros does')}</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 16 }}>
          {PROBLEMS.map((p) => (
            <div key={p.id} className={`nk-card nk-role-${p.role}`} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <Motif role={p.role} size={40} color="var(--nk-thread)" />
                <strong className="nk-bn" style={{ fontSize: 18, lineHeight: 1.3 }}>{T(p.bn, p.en)}</strong>
              </div>
              <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5, color: 'var(--nk-muted)' }}>{p.problem}</p>
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: 14, lineHeight: 1.6 }}>
                {p.answers.map(([txt, to]) => <li key={txt}><Link to={to} style={{ color: 'var(--nk-thread)' }}>{txt}</Link></li>)}
              </ul>
              <span style={{ fontSize: 12.5, color: 'var(--nk-muted)' }}>{p.honest}</span>
            </div>
          ))}
        </div>
      </section>

      <section aria-labelledby="nk-roles" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <h2 id="nk-roles" className="nk-display" style={{ margin: 0, fontSize: 32 }}>{T('প্রতিটি ভূমিকার সুতো', 'A thread for every role')}</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 16 }}>
          {ROLES.map((r) => (
            <div key={r.id} className={`nk-card nk-role-${r.id}`} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <Motif role={r.id} size={52} color="var(--nk-thread)" />
                <div>
                  <div className="nk-bn" style={{ fontWeight: 600, fontSize: 21, lineHeight: 1.2 }}>{r.bn}</div>
                  <div style={{ fontSize: 13.5, color: 'var(--nk-muted)' }}>{r.en} · {r.motif}</div>
                </div>
              </div>
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: 14, lineHeight: 1.6 }}>{r.holds.map((h) => <li key={h}>{h}</li>)}</ul>
              {r.to ? <Link to={r.to} style={{ fontSize: 14, color: 'var(--nk-thread)', marginTop: 'auto' }}>{T('খুলুন', 'Open')} {r.en}</Link>
                : <span style={{ marginTop: 'auto' }}><ThreadTag kind="PROPOSAL">not built</ThreadTag></span>}
            </div>
          ))}
        </div>
      </section>

      <section aria-labelledby="nk-wheel" className="nk-card" style={{ display: 'flex', flexDirection: 'column', gap: 12, padding: 'clamp(16px, 3vw, 32px)' }}>
        <GamchhaBand />
        <h2 id="nk-wheel" className="nk-display" style={{ margin: 0, fontSize: 32 }}>{T('ঋতুচক্র', 'The season wheel')}</h2>
        <SeasonWheel size={420} />
      </section>

      <section aria-labelledby="nk-blocks" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <h2 id="nk-blocks" className="nk-display" style={{ margin: 0, fontSize: 32 }}>{T('নকশার উপাদান', 'Building blocks')}</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 16 }}>
          <StitchCard title="সবুজের সুতো · Greenness thread" tag="SAT" tagText="Sentinel-2">
            {T('কার্ডের সীমানা সেলাই; প্রতিটি সংখ্যার সাথে উৎসের ট্যাগ।', 'A stitched card: every number on it wears a source tag.')}
          </StitchCard>
          <StitchCard title="পোকার ঘণ্টা · Pest bell" proposal>
            {T('তিন প্রতিবেশী একই পোকা জানালে ২ কিমির সবাই একবার ঘণ্টা শুনবে।', 'When three neighbours report the same pest, every field within 2 km hears one bell.')}
          </StitchCard>
          <div className="nk-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <strong className="nk-bn" style={{ fontSize: 16 }}>{T('মৌসুমের অগ্রগতি', 'Season progress')}</strong>
            <KanthaProgress value={0.6} label={T('৬০% পার হয়েছে', '60% through')} />
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {['SAT', 'STATION', 'MODEL', 'RECORD', 'RULE', 'AI', 'DEMO', 'OWN'].map((k) => <ThreadTag key={k} kind={k} />)}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              <button type="button" className="nk-btn">{T('পরিকল্পনা সেলাই করুন', 'Sew the plan')}</button>
              <button type="button" className="nk-btn nk-btn-plain">{T('পরে', 'Later')}</button>
            </div>
          </div>
        </div>
      </section>

      <section aria-labelledby="nk-map" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h2 id="nk-map" className="nk-display" style={{ margin: 0, fontSize: 32 }}>{T('কে, কখন, কী', 'Feature map by role and phase')}</h2>
        <p style={{ margin: 0, maxWidth: 820, fontSize: 15, lineHeight: 1.55, color: 'var(--nk-muted)' }}>
          {T('রঙিন সুতোর চিপ এখন অ্যাপে আছে। লাল সুতোর চিপ প্রস্তাব, এখনো তৈরি হয়নি।', 'Thread-coloured chips are pages in Agros today. Red-thread chips are proposals from this design pass; none is built.')}
        </p>
        <div style={{ overflowX: 'auto', background: 'var(--nk-thread-white)', border: '2px dashed var(--nk-neel)', borderRadius: 20, padding: '6px 10px' }}>
          <table style={{ width: '100%', minWidth: 900, borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                <th scope="col" style={{ textAlign: 'left', padding: 12, fontSize: 13, color: 'var(--nk-muted)', borderBottom: '2px dashed var(--nk-neel)' }}>Role</th>
                {PHASES.map((p) => <th key={p} scope="col" style={{ textAlign: 'left', padding: 12, fontSize: 15, borderBottom: '2px dashed var(--nk-neel)' }}>{p}</th>)}
              </tr>
            </thead>
            <tbody>
              {MAP.map(([id, built, prop]) => (
                <tr key={id}>
                  <th scope="row" className="nk-bn" style={{ textAlign: 'left', verticalAlign: 'top', padding: 12, fontSize: 16, borderLeft: `6px solid ${THREAD[id]}`, borderBottom: '1.5px dashed var(--nk-hair)', width: 150 }}>
                    {roleOf(id).bn} <span style={{ fontWeight: 400, fontSize: 13, color: 'var(--nk-muted)' }}>{roleOf(id).en}</span>
                  </th>
                  {built.map((cell, i) => (
                    <td key={i} style={{ verticalAlign: 'top', padding: 12, borderBottom: '1.5px dashed var(--nk-hair)' }}>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        {cell.map((x) => <span key={x} style={chip(THREAD[id], false)}>{x}</span>)}
                        <span style={chip(THREAD[id], true)}>{prop[i]}</span>
                      </div>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <footer style={{ fontSize: 13, color: 'var(--nk-muted)', lineHeight: 1.6 }}>
        {T('পুরো নকশা বোর্ড: ', 'Full design boards: ')}
        <a href="https://www.figma.com/design/QHvQcHmpSB8sN02Tm9IGhM" style={{ color: 'var(--nk-neel)' }}>Figma</a>
        {T('। এখানকার কিছুই সরকারি নয়।', '. Nothing here is official or government-issued.')}
      </footer>
    </div>
  );
}
