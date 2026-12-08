import { useState } from 'react';
import { MapContainer, TileLayer, CircleMarker, Polyline, Popup } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { ArrowLeftRight, Truck, MessageSquare, Send, CheckCircle2, MapPin, TrendingDown } from 'lucide-react';
import StopOnLeave from '../../components/map/StopOnLeave';
import { useStore } from '../../store';
import { usePostHarvest } from '../../context/PostHarvestContext';
import { num } from '../../engine/dates';
import { PageHeader, Card, Badge, Button } from '../../components/ui';
import type { ExchangeTransfer, UpazilaBalance } from '../../types/postHarvest';

export default function NationalExchange() {
  const { s, T, L, toast, officerUpazila } = useStore();
  const {
    balances,
    transfers,
    claimTransfer,
    sendTransferMessage,
    advanceTransferStatus,
  } = usePostHarvest();
  const lang = s.lang;

  const [selectedSurplusId, setSelectedSurplusId] = useState('godagari');
  const [claimTons, setClaimTons] = useState(5);
  const [msgDrafts, setMsgDrafts] = useState<Record<string, string>>({});

  const surplusList = balances.filter((b: UpazilaBalance) => b.status === 'surplus');
  const deficitList = balances.filter((b: UpazilaBalance) => b.status === 'deficit');
  const chosenSurplus = surplusList.find((b: UpazilaBalance) => b.id === selectedSurplusId) || surplusList[0];

  const handleClaim = (deficit: UpazilaBalance) => {
    if (!chosenSurplus) return;
    const tr = claimTransfer(chosenSurplus, deficit, claimTons);
    toast(
      `${tr.id}: ${chosenSurplus.upazila.bn} → ${deficit.upazila.bn} ট্রান্সফার ম্যাচ হয়েছে`,
      `${tr.id}: ${chosenSurplus.upazila.en} → ${deficit.upazila.en} transfer matched`,
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={T('জাতীয় ফসল বিনিময় কেন্দ্র · অফিসার নেটওয়ার্ক', 'National Harvest Exchange · Officer-to-Officer Network')}
        title={T('উপজেলা-টু-উপজেলা উদ্বৃত্ত বনাম ঘাটতি বিনিময়', 'Upazila-to-Upazila Surplus & Deficit Exchange')}
        subtitle={T(
          'সবুজ উদ্বৃত্ত উপজেলা থেকে লাল ঘাটতি বাজারে সরাসরি ট্রাক রুট, পরিবহন খরচ হিসাব ও অফিসিয়াল চ্যাট সমন্বয়।',
          'Color-coded national surplus vs. deficit map with automated route cost estimation, perishability fit, and officer dispatch coordination.',
        )}
        tags={['MODEL', 'DEMO']}
      />

      {/* National Map + Surplus/Deficit Balance Cards */}
      <div className="grid gap-6 lg:grid-cols-[1.2fr_.8fr]">
        <Card className="overflow-hidden p-0 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3 text-[12.5px]">
            <span className="font-bold text-ink flex items-center gap-1.5">
              <MapPin size={15} className="text-primary-700" />
              {T('বাংলাদেশ উদ্বৃত্ত বনাম ঘাটতি মানচিত্র', 'Bangladesh Surplus vs. Deficit Map')}
            </span>
            <div className="flex items-center gap-3 font-semibold">
              <span className="flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-full bg-emerald-600 inline-block" />{T('উদ্বৃত্ত', 'Surplus')}</span>
              <span className="flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-full bg-red-600 inline-block" />{T('ঘাটতি', 'Deficit')}</span>
              <span className="flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-full bg-amber-500 inline-block" />{T('ভারসাম্য', 'Balanced')}</span>
            </div>
          </div>
          <div className="h-[360px] w-full">
            <MapContainer center={[24.0, 89.8]} zoom={7} className="h-full w-full" scrollWheelZoom={false}>
              <StopOnLeave />
              <TileLayer
                attribution="&copy; OpenStreetMap"
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
              {balances.map((b: UpazilaBalance) => {
                const color = b.status === 'surplus' ? '#15803d' : b.status === 'deficit' ? '#dc2626' : '#d97706';
                return (
                  <CircleMarker
                    key={b.id}
                    center={[b.lat, b.lng]}
                    radius={11}
                    pathOptions={{ color, fillColor: color, fillOpacity: 0.72, weight: 2 }}
                  >
                    <Popup>
                      <div className="text-[12.5px]">
                        <div className="font-bold">{L(b.upazila)}, {L(b.district)}</div>
                        <div>{L(b.crop)}: <b>{b.netTons > 0 ? `+${b.netTons}` : b.netTons} t</b></div>
                        <div>Local price: ৳{b.localPriceTk}/kg</div>
                      </div>
                    </Popup>
                  </CircleMarker>
                );
              })}
              {transfers.map((tr: ExchangeTransfer) => (
                <Polyline
                  key={tr.id}
                  positions={[tr.fromLatLng, tr.toLatLng]}
                  pathOptions={{
                    color: tr.status === 'completed' ? '#047857' : '#0f766e',
                    weight: 3,
                    dashArray: tr.status === 'completed' ? undefined : '7 6',
                  }}
                />
              ))}
            </MapContainer>
          </div>
        </Card>

        {/* Officer-to-Officer Matching Desk */}
        <Card className="p-5 bg-white space-y-4">
          <h2 className="flex items-center gap-2 text-[18px] font-bold text-ink">
            <ArrowLeftRight size={18} className="text-primary-700" />
            {T('উদ্বৃত্ত → ঘাটতি ম্যাচিং ডেস্ক', 'Officer-to-Officer Matching Desk')}
          </h2>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-[12.5px] font-semibold">
              {T('উদ্বৃত্ত উপজেলা (উৎস)', 'Surplus Source')}
              <select
                value={selectedSurplusId}
                onChange={(e) => setSelectedSurplusId(e.target.value)}
                className="mt-1 h-9 w-full rounded-xl border border-border bg-canvas px-2.5 text-[13px] font-bold"
              >
                {surplusList.map((b: UpazilaBalance) => (
                  <option key={b.id} value={b.id}>{L(b.upazila)} (+{b.netTons}t · {L(b.crop)})</option>
                ))}
              </select>
            </label>
            <label className="text-[12.5px] font-semibold">
              {T('পরিমাণ (টন)', 'Transfer Tons')}: <b>{num(claimTons, lang)} t</b>
              <input type="range" min={2} max={20} step={1} value={claimTons} onChange={(e) => setClaimTons(Number(e.target.value))} className="mt-2 w-full accent-primary-700" />
            </label>
          </div>

          <div className="space-y-2.5">
            <div className="text-[12px] font-bold uppercase tracking-wider text-muted">{T('ঘাটতি বাজারসমূহ', 'Deficit Destinations')}</div>
            {deficitList.map((d: UpazilaBalance) => (
              <div key={d.id} className="rounded-xl border border-red-200 bg-red-50/50 p-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-ink">{L(d.upazila)}, {L(d.district)}</div>
                  <div className="text-[12px] text-muted">
                    {L(d.crop)} · {num(d.netTons, lang)}t · ৳{num(d.localPriceTk, lang)}/kg
                  </div>
                </div>
                <Button onClick={() => handleClaim(d)} className="!py-1.5 !px-3 text-[12px]">
                  <Truck size={13} />
                  {T('দাবি ও রুট করুন', 'Claim & Route Transfer')}
                </Button>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Active Exchange Transfers & Officer-to-Officer Chat */}
      <div className="space-y-4">
        <h2 className="text-[20px] font-bold text-ink">{T('সক্রিয় এক্সচেঞ্জ ট্রান্সফার ও অফিসার চ্যাট', 'Active Exchange Transfers & Officer Coordination')}</h2>
        <div className="grid gap-5 lg:grid-cols-2">
          {transfers.map((tr: ExchangeTransfer) => (
            <Card key={tr.id} className="p-5 bg-white space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border/70 pb-3">
                <div>
                  <span className="font-mono text-[11px] font-bold text-primary-700">{tr.id}</span>
                  <h3 className="text-[17px] font-bold text-ink">{L(tr.fromUpazila)} → {L(tr.toUpazila)}</h3>
                  <p className="text-[12.5px] text-muted">{L(tr.crop)} · {num(tr.tons, lang)}t · {num(tr.distanceKm, lang)} km</p>
                </div>
                <Badge tone={tr.status === 'completed' ? 'green' : 'amber'}>{tr.status.toUpperCase()}</Badge>
              </div>

              <dl className="grid grid-cols-3 gap-2 rounded-xl bg-canvas p-3 text-[12.5px]">
                <div><dt className="text-muted">{T('পরিবহন', 'Transport')}</dt><dd className="font-bold">৳{tr.transportCostPerKgTk}/kg</dd></div>
                <div><dt className="text-muted">{T('সতেজতা', 'Shelf life')}</dt><dd className="font-bold">{num(tr.shelfLifeHours, lang)}h</dd></div>
                <div><dt className="text-muted">{T('খুচরা দাম হ্রাস', 'Retail relief')}</dt><dd className="font-bold text-emerald-700 flex items-center gap-1"><TrendingDown size={13} />-{num(tr.projectedRetailDropPct, lang)}%</dd></div>
              </dl>

              {/* Officer-to-Officer Chat Thread */}
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-[12px] font-bold text-muted">
                  <MessageSquare size={13} />{T('অফিসার সমন্বয় চ্যাট', 'Officer-to-Officer Dispatch Thread')}
                </div>
                <div className="max-h-36 overflow-y-auto space-y-1.5 rounded-xl bg-canvas p-2.5 text-[12.5px]">
                  {tr.messages.map((m) => (
                    <div key={m.id} className="rounded-lg bg-white px-2.5 py-1.5 border border-border/60">
                      <span className="font-bold text-primary-900">{m.senderOfficer}</span>{' '}
                      <span className="text-[10.5px] text-muted">({m.at})</span>: {m.text}
                    </div>
                  ))}
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const txt = msgDrafts[tr.id] || '';
                    if (!txt.trim()) return;
                    sendTransferMessage(tr.id, `UAO ${officerUpazila.name.en}`, 'surplus', txt);
                    setMsgDrafts((p) => ({ ...p, [tr.id]: '' }));
                  }}
                  className="flex gap-2"
                >
                  <input
                    value={msgDrafts[tr.id] || ''}
                    onChange={(e) => setMsgDrafts((p) => ({ ...p, [tr.id]: e.target.value }))}
                    placeholder={T('ট্রাক ডিসপ্যাচ বা QR বার্তা লিখুন…', 'Coordinate dispatch or QR handoff…')}
                    className="h-9 flex-1 rounded-xl border border-border px-3 text-[12.5px]"
                  />
                  <Button type="submit" className="!px-3 !py-1.5"><Send size={13} /></Button>
                </form>
              </div>

              {tr.status !== 'completed' && (
                <button
                  type="button"
                  onClick={() => {
                    advanceTransferStatus(tr.id);
                    toast('ট্রান্সফার ধাপ হালনাগাদ হয়েছে', 'Transfer status updated');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-primary-700 px-3.5 py-2 text-[12.5px] font-bold text-white hover:bg-primary-800 cursor-pointer"
                >
                  <CheckCircle2 size={14} />
                  {T('পরবর্তী ধাপ নিশ্চিত করুন (QR হ্যান্ডঅফ)', 'Advance Dispatch / QR Handoff')}
                </button>
              )}
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
