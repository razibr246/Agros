// Citation chips under a Chakra answer: one per published passage the answer quoted (checked by replyCheck C1).
// A chip opens the passage word for word, where it is in the document, and a link to the document itself.
import { useState } from 'react';
import { BookOpen, ExternalLink } from 'lucide-react';
import { useStore } from '../../store';
import { Tags } from '../ui';
import { PASSAGES } from '../../data/knowledge/passages';
import { allEntries } from '../../engine/diseaseControl';

// DAE's BAMIS pages are cited the same way: the page's own Bangla text, its link, and not yet checked by a person
const bamisQuote = (e) => [e.weather && `অনুকূল আবহাওয়া: ${e.weather}`, e.control.length && `দমন ব্যবস্থা: ${e.control.map((c) => c.text + (c.trade ? ` (বাণিজ্যিক নাম: ${c.trade})` : '')).join(' ')}`, e.stage && `আক্রমণের ধাপ: ${e.stage}`].filter(Boolean).join(' ');
const BY_ID = Object.fromEntries([
  ...PASSAGES.map((p) => [p.id, p]),
  ...allEntries().map((e) => [e.id, { id: e.id, quote: bamisQuote(e), quote_bn: bamisQuote(e), authors: 'Department of Agricultural Extension (DAE)', year: 2026,
    title: `BAMIS ${e.kind === 'pest' ? 'বালাই তথ্য' : 'রোগ তথ্য'}: ${e.cropBn}, ${e.name}`, page: null, section: e.url, url: e.url, reviewedBy: e.reviewedBy }]),
]);

export default function CiteChips({ cites }) {
  const { T, s } = useStore();
  const [open, setOpen] = useState(null);
  const list = (cites ?? []).filter((c) => BY_ID[c?.id]);
  if (!list.length) return null;
  const p = open ? BY_ID[open] : null;
  const bn = s.lang !== 'en';
  return (
    <div className="mt-1.5">
      <div className="flex flex-wrap gap-1.5">
        {list.map((c) => (
          <button key={c.id} type="button" aria-expanded={open === c.id} onClick={() => setOpen(open === c.id ? null : c.id)}
            className="chakra-chip inline-flex max-w-[240px] items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] text-white/80">
            <BookOpen size={12} aria-hidden /><span className="truncate">{c.label}</span>
          </button>
        ))}
      </div>
      {p && (
        <blockquote className="mt-2 rounded-2xl border border-white/10 bg-white/5 px-3.5 py-3 text-[13px] leading-6 text-white/85">
          <p>“{bn && p.quote_bn ? p.quote_bn : p.quote}”</p>
          <footer className="mt-2 space-y-1 text-[11.5px] text-white/55">
            <div>{p.authors} ({p.year}). {p.title}. {p.page != null ? T(`পৃষ্ঠা ${p.page}`, `p. ${p.page}`) : p.section}</div>
            <div className="flex flex-wrap items-center gap-2 [&_*]:!text-[11px]">
              <Tags list={['RECORD']} />
              {!p.reviewedBy && <span>{T('উদ্ধৃতিটি এখনো কোনো মানুষ মূল নথির সঙ্গে মিলিয়ে দেখেননি', 'Not yet checked against the source by a person')}</span>}
              <a href={p.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline underline-offset-2">{T('মূল নথি', 'Source')}<ExternalLink size={11} aria-hidden /></a>
            </div>
          </footer>
        </blockquote>
      )}
    </div>
  );
}
