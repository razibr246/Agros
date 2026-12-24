// "Which one looks like yours?": the few problems the photo could be, each with a real example photo and the signs to look
// for (engine/doctorCompare.js). A problem with no example photo is a plain line under the photos, never an empty box. The
// farmer's tap is their own observation, never a diagnosis: it opens the cause and the farming steps, without any spray, and
// goes to the officer with the photo.
import { useStore } from '../../store';
import { num } from '../../engine/dates';
import { farmerMatch } from '../../engine/doctorCompare';

export default function CompareCard({ options, img, picked, onPick, note = null, children }) {
  const { T, L } = useStore();
  if (!options.length) return null;
  const base = import.meta.env.BASE_URL || '/', withPhoto = options.filter((o) => o.photo), plain = options.filter((o) => !o.photo);
  const ring = (on) => (on ? 'border-primary-700 bg-primary-50 ring-1 ring-primary-700' : 'border-border bg-white hover:border-primary-400');
  const tap = (id) => () => onPick(picked?.id === id ? null : farmerMatch(options, id));
  return (
    <section className="text-ink" aria-labelledby="cmp-title">
      <h3 id="cmp-title" className="text-[17px] font-bold">{T('কোনটা আপনার গাছের মতো?', 'Which one looks like yours?')}</h3>
      <p className="mt-0.5 text-[14px] leading-6 text-muted">{T('নিজের গাছের সাথে মিলিয়ে যেটা মেলে সেটায় চাপুন।', 'Compare with your plant and tap the one that matches.')}</p>
      {withPhoto.length > 0 && (
        <ul className="mt-3 grid grid-cols-2 gap-2.5">
          {[{ mine: true }, ...withPhoto].map((o) => (o.mine ? (
            <li key="mine" className="overflow-hidden rounded-xl border border-border bg-canvas">
              <img src={img} alt="" className="aspect-[4/3] w-full object-cover" /><p className="p-2.5 text-[14px] font-bold">{T('আপনার ছবি', 'Your photo')}</p>
            </li>
          ) : (
            <li key={o.id}>
              <button type="button" aria-pressed={picked?.id === o.id} onClick={tap(o.id)} className={`flex h-full w-full flex-col overflow-hidden rounded-xl border text-left transition-colors ${ring(picked?.id === o.id)}`}>
                <img src={`${base}${o.photo.src}`} loading="lazy" alt={T(`${o.bn}: উদাহরণ ছবি`, `${o.en}: example photo`)} title={[o.photo.author, o.photo.licence].filter(Boolean).join(' · ')} className="aspect-[4/3] w-full object-cover" />
                <span className="grid gap-1 p-2.5"><span className="text-[14px] font-bold leading-5">{picked?.id === o.id ? '✓ ' : ''}{L(o)}</span>{o.signs && <span className="text-[13px] leading-5 text-ink/85">{L(o.signs)}</span>}</span>
              </button>
            </li>
          )))}
        </ul>
      )}
      <ul className="mt-2.5 grid gap-2">
        {plain.map((o) => (
          <li key={o.id}>
            <button type="button" aria-pressed={picked?.id === o.id} onClick={tap(o.id)} className={`min-h-[48px] w-full rounded-xl border px-3 py-2 text-left ${ring(picked?.id === o.id)}`}>
              <span className="block text-[14px] font-bold leading-5">{picked?.id === o.id ? '✓ ' : ''}{L(o)}</span>{o.signs && <span className="text-[13px] leading-5 text-ink/85">{L(o.signs)}</span>}
            </button>
          </li>
        ))}
        <li><button type="button" aria-pressed={picked?.id === 'none'} onClick={tap('none')} className={`min-h-[48px] w-full rounded-xl border px-3 text-left text-[14px] font-semibold ${ring(picked?.id === 'none')}`}>{T('কোনোটাই মেলে না, বা বুঝতে পারছি না', 'None matches, or I cannot tell')}</button></li>
      </ul>
      {picked && (
        <div role="status" className="mt-3 rounded-xl bg-canvas p-3.5 text-[14px] leading-6">
          <p className="font-semibold">
            {picked.id === 'none' ? T('ঠিক আছে। আন্দাজে ওষুধ দেবেন না; ছবিটি কর্মকর্তাকে দেখান।', 'That is fine. Do not spray on a guess; show the photo to your officer.')
              : T(`আপনি মিলিয়েছেন: ${picked.bn}। এটি আপনার দেখা, রোগ নির্ণয় নয়।`, `You matched: ${picked.en}. This is what you saw, not a diagnosis.`)}
          </p>
          {children}
        </div>
      )}
      <details className="mt-1 text-[13px] leading-5 text-muted">
        <summary className="flex min-h-[44px] cursor-pointer items-center underline">{T('ছবি ও লক্ষণ কোথা থেকে?', 'Where do the photos and signs come from?')}</summary>
        <p className="pb-1">{note ?? T(`ইন্টারনেটের ${num(123, 'bn')}টি আলাদা রাখা ছবিতে আসল সমস্যাটি এই তালিকায় ছিল ${num(119, 'bn')}টিতে। `, 'On 123 web photos kept aside, the real problem was in this list for 119. ')}
          {T('লক্ষণ: TNAU, ভারতের পাতা থেকে আমাদের ভাষায়, কৃষিবিদ এখনো দেখেননি। ছবির রোগের নাম ছবির নিজের পাতা থেকে। ', 'Signs: our wording of TNAU (India) pages, not yet checked by an agronomist. Each photo’s disease name is from its own page. ')}
          <a href="#/credits" className="underline">{T('ছবির কৃতজ্ঞতা', 'Photo credits')}</a></p>
      </details>
    </section>
  );
}
