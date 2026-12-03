// Published passages behind an action or a number (data/knowledge/passages.js), on a light card: the reference, the
// passage word for word when opened, a link to the source, and whether a person has checked it yet.
import { BookOpen, ExternalLink } from 'lucide-react';
import { useStore } from '../../store';
import { PASSAGES, citeLabel } from '../../data/knowledge/passages';

const BY_ID = Object.fromEntries(PASSAGES.map((p) => [p.id, p]));

export default function CitedPassages({ ids, empty = true }) {
  const { s, T } = useStore();
  const list = (ids ?? []).map((id) => BY_ID[id]).filter(Boolean);
  if (!list.length) return empty ? <p className="text-[13px] text-muted">{T('এই বিষয়ে অ্যাপের গ্রন্থাগারে এখনো কোনো প্রকাশিত উদ্ধৃতি নেই।', 'No published passage on this in the app’s library yet.')}</p> : null;
  const bn = s.lang !== 'en';
  return (
    <ul className="space-y-1.5">
      {list.map((p) => (
        <li key={p.id}>
          <details className="group rounded-xl bg-white/80 px-3 py-2 ring-1 ring-border/70">
            <summary className="flex cursor-pointer list-none items-start gap-2 text-[13px] leading-5 [&::-webkit-details-marker]:hidden">
              <BookOpen size={14} className="mt-0.5 shrink-0 text-primary-700" aria-hidden />
              <span className="min-w-0"><span className="font-semibold text-ink">{citeLabel(p)}</span><span className="text-muted"> · {bn && p.summary_bn ? p.summary_bn : p.topic}</span></span>
            </summary>
            <blockquote className="mt-2 border-l-2 border-primary-300 pl-2.5 text-[13px] leading-6 text-ink">“{bn && p.quote_bn ? p.quote_bn : p.quote}”</blockquote>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-muted">
              <span>{p.authors} ({p.year}). {p.title}</span>
              {!p.reviewedBy && <span>{T('উদ্ধৃতিটি এখনো কোনো মানুষ মূল নথির সঙ্গে মিলিয়ে দেখেননি', 'Not yet checked against the source by a person')}</span>}
              <a href={p.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-primary-700 underline underline-offset-2">{T('মূল নথি', 'Source')}<ExternalLink size={11} aria-hidden /></a>
            </div>
          </details>
        </li>
      ))}
    </ul>
  );
}
