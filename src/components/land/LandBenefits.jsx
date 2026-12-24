// What the government offers a farmer with these fields: the same matcher and hand-checked records as /farmer/support
// (data/support/bd_support.js). A match is a possibility the office can confirm, never a promise.
import { useMemo } from 'react';
import { HandCoins, ExternalLink } from 'lucide-react';
import { useStore } from '../../store';
import { Card, Tags } from '../ui';
import { BD_SUPPORT, AREA_TYPE, CHECKED } from '../../data/support/bd_support';
import { supportProfile, matchSupport, STATUS } from '../../engine/support';
import { landSummary } from '../../engine/landCase';
import { cropName } from '../../engine/crops';
import { bnDigits } from '../../engine/dates';
import { placeOf } from '../../land/landCtx';

// Whether the field has irrigation is not asked in a land application, so programmes that turn on it are left out here.
const LIST = BD_SUPPORT.filter((p) => !p.rule?.irrigation);

export default function LandBenefits({ apps, office = false }) {
  const { T, L } = useStore();
  const { hits, dec } = useMemo(() => {
    const live = apps.filter((a) => !['withdrawn', 'rejected'].includes(a.status)), sum = landSummary(live), upz = live[0]?.officeUpazila, area = Math.round(sum.declaredDec || sum.drawnDec); // what the farmer wrote; a rough drawing may take in a neighbour's land
    const crops = [...new Set(live.map((a) => a.crop).filter(Boolean))].map((id) => ({ id, name: { bn: cropName(id, 'bn'), en: cropName(id, 'en') } }));
    return { dec: area, hits: matchSupport(LIST, supportProfile({ area_dec: area, crops, area: AREA_TYPE[upz] ?? null, district: placeOf(upz)?.district?.en })).filter((m) => m.fit !== 'no') };
  }, [apps]);
  if (!hits.length) return null;
  return (
    <Card className="p-5">
      <h2 className="flex flex-wrap items-center gap-2 text-[17px] font-bold"><HandCoins size={18} className="text-primary-700" />{office ? T('এই কৃষক কী কী সহায়তা পেতে পারেন', 'Support this farmer may get') : T('এই জমিতে কী কী সহায়তা মিলতে পারে', 'Support these fields may get you')} <Tags list={['RECORD', 'RULE']} /></h2>
      <p className="mt-1 text-[13.5px] text-muted">{T(`মোট ${bnDigits(dec)} শতক জমি ও লেখা ফসল ধরে মেলানো। পাওয়া নিশ্চিত নয়; অফিস তালিকা দেখে জানাবে।`, `Matched on ${dec} decimals in all and the crops given. Not a promise; the office confirms from its lists.`)}</p>
      <ul className="mt-3 divide-y divide-border/60">
        {hits.slice(0, 6).map(({ p, fit, why }) => (
          <li key={p.id} className="py-2.5">
            <p className="flex flex-wrap items-center gap-2 text-[15px] font-bold">{L(p.name)}<span className={`rounded-full px-2 py-0.5 text-[12px] font-semibold ${fit === 'yes' ? 'bg-primary-100 text-primary-900' : 'bg-amber-100 text-amber-900'}`}>{fit === 'yes' ? T('মেলে', 'Fits') : L(STATUS[p.status]?.name ?? STATUS[p.status] ?? { bn: 'জেনে নিন', en: 'Ask first' })}</span></p>
            <p className="text-[13.5px] leading-6">{L(p.benefit)}</p>
            <p className="text-[13px] text-muted">{why.map((w) => L(w)).join(' ')} <a href={p.src} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-primary-800 underline">{T('সূত্র', 'Source')}<ExternalLink size={12} /></a></p>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-[12.5px] text-muted">{T(`সূত্র মেলানো হয়েছে ${bnDigits(CHECKED)}।`, `Sources checked ${CHECKED}.`)}</p>
    </Card>
  );
}
