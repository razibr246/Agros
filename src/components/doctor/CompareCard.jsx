// "Which one looks like yours?": the few problems the photo could be, each with a real example photo and the signs to look
// for (engine/doctorCompare.js). The farmer's tap is their own observation, never a diagnosis: it opens the cause and the
// farming steps, without any spray, and goes to the officer with the photo.
import { useStore } from '../../store';
import { Tags } from '../ui';
import { num } from '../../engine/dates';
import { farmerMatch } from '../../engine/doctorCompare';

export default function CompareCard({ options, img, picked, onPick, note = null, children }) {
  const { T, L } = useStore();
  if (!options.length) return null;
  const base = import.meta.env.BASE_URL || '/';
  return (
    <section className="mt-3 rounded-xl border border-line bg-white p-3 text-ink" aria-labelledby="cmp-title">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 id="cmp-title" className="text-[15px] font-bold">{T('কোনটা আপনার গাছের মতো?', 'Which one looks like yours?')}</h3>
        <Tags list={['MODEL', 'RECORD']} />
      </div>
      <div className="mt-1.5 flex items-center gap-3">
        <img src={img} alt={T('আপনার তোলা ছবি', 'Your photo')} className="size-16 shrink-0 rounded-lg object-cover" />
        <p className="text-[13px] leading-5 text-muted">
          {T('ছবি থেকে মডেল নিশ্চিত হতে পারেনি। নিজের গাছের সাথে নিচের ছবি আর লক্ষণ মিলিয়ে যেটা মেলে সেটায় চাপুন।',
            'The model could not be sure from the photo. Compare your plant with the photos and signs below, and tap the one that matches.')}
        </p>
      </div>
      <ul className="mt-3 grid grid-cols-1 gap-2.5 min-[420px]:grid-cols-2">
        {options.map((o) => {
          const on = picked?.id === o.id;
          return (
            <li key={o.id}>
              <button type="button" aria-pressed={on} onClick={() => onPick(on ? null : farmerMatch(options, o.id))}
                className={`flex h-full w-full flex-col overflow-hidden rounded-xl border text-left transition-colors ${on ? 'border-primary-600 bg-primary-50 ring-2 ring-primary-600' : 'border-primary-200 bg-white hover:border-primary-400'}`}>
                {o.photo
                  ? <img src={`${base}${o.photo.src}`} loading="lazy" alt={T(`${o.bn}: উদাহরণ ছবি`, `${o.en}: example photo`)}
                      title={[o.photo.author, o.photo.licence].filter(Boolean).join(' · ')} className="aspect-[4/3] w-full object-cover" />
                  : <span className="flex aspect-[4/3] w-full items-center justify-center bg-canvas px-3 text-center text-[12.5px] text-muted">{o.signs ? T('ছবি এখনো নেই; নিচের লক্ষণ মিলিয়ে দেখুন', 'No example photo yet; compare the signs below') : T('ছবি এখনো নেই', 'No example photo yet')}</span>}
                <span className="flex flex-1 flex-col gap-1 p-2.5">
                  <span className="text-[14px] font-bold leading-5">{on ? '✓ ' : ''}{L(o)}</span>
                  {o.signs && <span className="text-[13px] leading-5">{L(o.signs)}</span>}
                  {!o.signs && !o.photo && <span className="text-[13px] leading-5 text-muted">{T('যাচাই করা লক্ষণ অ্যাপে নেই', 'No checked signs in the app')}</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <button type="button" aria-pressed={picked?.id === 'none'} onClick={() => onPick(picked?.id === 'none' ? null : farmerMatch(options, 'none'))}
        className={`mt-2.5 min-h-[44px] w-full rounded-xl border px-3 text-[14px] font-semibold ${picked?.id === 'none' ? 'border-primary-600 bg-primary-50 ring-2 ring-primary-600' : 'border-primary-200 hover:border-primary-400'}`}>
        {T('কোনোটাই মেলে না, বা বুঝতে পারছি না', 'None matches, or I cannot tell')}
      </button>
      {picked && (
        <div role="status" className="mt-3 rounded-lg bg-canvas p-2.5 text-[13px] leading-5">
          <p className="font-semibold">
            {picked.id === 'none'
              ? T('ঠিক আছে। আন্দাজে ওষুধ দেবেন না; ছবিটি কর্মকর্তাকে দেখান।', 'That is fine. Do not spray on a guess; show the photo to your officer.')
              : T(`আপনি মিলিয়েছেন: ${picked.bn}। এটি আপনার দেখা, রোগ নির্ণয় নয়। ওষুধের আগে কর্মকর্তাকে দেখান।`,
                `You matched: ${picked.en}. This is what you saw, not a diagnosis. Show your officer before any spray.`)}
          </p>
          {children}
        </div>
      )}
      <p className="mt-2.5 text-[12px] leading-5 text-muted">
        {note ?? T(`ইন্টারনেটের ${num(100, 'bn')}টি আলাদা রাখা ছবিতে আসল সমস্যাটি এই তালিকায় ছিল ${num(96, 'bn')}টিতে। লক্ষণ: TNAU, ভারতের পাতা থেকে আমাদের ভাষায়, কৃষিবিদ এখনো দেখেননি। ছবির রোগের নাম ছবির নিজের পাতা থেকে। `,
          'On 100 web photos kept aside, the real problem was in this list for 96. Signs: our wording of TNAU (India) pages, not yet checked by an agronomist. Each photo’s disease name is from its own page. ')}
        <a href="#/credits" className="underline">{T('ছবির কৃতজ্ঞতা', 'Photo credits')}</a>
      </p>
    </section>
  );
}
