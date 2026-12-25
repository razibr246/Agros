// The chat list beside the conversation (like ChatGPT or Claude): new chat, search, chats grouped by day, open, rename,
// delete. A side column on wide screens; a drawer over the chat on a phone. Data and rules: engine/chatThreads.js.
import { useMemo, useState } from 'react';
import { MessageSquare, Pencil, Search, SquarePen, Trash2, X, Check } from 'lucide-react';
import { useStore } from '../../store';
import { groupThreads, searchThreads } from '../../engine/chatThreads';
import { num } from '../../engine/dates';

export default function ChakraHistory({ c, onPick, onClose, drawer = false }) {
  const { s, T, L } = useStore();
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState(null);
  const [name, setName] = useState('');
  const groups = useMemo(() => groupThreads(searchThreads(c.threads, q)), [c.threads, q]);
  const pick = (id) => { c.quiet(); c.openThread(id); onPick?.(); };
  return (
    <aside className={`flex min-h-0 flex-col border-white/10 bg-black/20 ${drawer ? 'absolute inset-y-0 left-0 z-30 w-[86%] max-w-[320px] border-r shadow-2xl backdrop-blur-xl' : 'w-[250px] shrink-0 border-r'}`} aria-label={T('আগের কথা', 'Chat history')}>
      <div className="flex items-center gap-2 px-3 pb-2 pt-3">
        <button type="button" onClick={() => { c.quiet(); c.newChat(); setTimeout(() => c.start(), 30); onPick?.(); }}
          className="flex flex-1 items-center gap-2 rounded-xl border border-white/15 bg-white/[.08] px-3 py-2 text-[14px] font-semibold text-white hover:bg-white/15">
          <SquarePen size={16} />{T('নতুন কথা', 'New chat')}
        </button>
        {drawer && <button type="button" onClick={onClose} className="grid h-9 w-9 place-items-center rounded-full hover:bg-white/10" aria-label={T('বন্ধ', 'Close')}><X size={18} /></button>}
      </div>
      <label className="mx-3 mb-2 flex items-center gap-2 rounded-xl bg-white/[.07] px-3">
        <Search size={14} className="text-white/50" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={T('কথা খুঁজুন', 'Search chats')} className="h-9 min-w-0 flex-1 bg-transparent text-[14px] text-white outline-none placeholder:text-white/40" aria-label={T('কথা খুঁজুন', 'Search chats')} />
      </label>
      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        {!c.threads.length && <p className="px-3 py-6 text-center text-[13.5px] leading-6 text-white/55">{T('এখনো কোনো আগের কথা নেই। প্রশ্ন করলে এখানে জমা থাকবে, এই ফোনেই।', 'No chats yet. Your questions are kept here, on this phone.')}</p>}
        {c.threads.length > 0 && !groups.length && <p className="px-3 py-4 text-[13.5px] text-white/55">{T('মিল পাওয়া যায়নি।', 'No match.')}</p>}
        {groups.map((g) => (
          <div key={g.key} className="mt-2">
            <div className="px-3 pb-1 text-[11.5px] font-bold uppercase tracking-wide text-white/45">{L(g)}</div>
            <ul className="space-y-0.5">
              {g.threads.map((t) => {
                const active = t.id === c.threadId;
                return (
                  <li key={t.id} className={`group flex items-center gap-1 rounded-xl ${active ? 'bg-white/15' : 'hover:bg-white/[.08]'}`}>
                    {editing === t.id ? (
                      <form className="flex flex-1 items-center gap-1 px-2 py-1" onSubmit={(e) => { e.preventDefault(); c.renameThread(t.id, name); setEditing(null); }}>
                        <input autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={120} className="h-8 min-w-0 flex-1 rounded-lg bg-white/10 px-2 text-[13.5px] text-white outline-none" aria-label={T('নতুন নাম', 'New name')} />
                        <button type="submit" className="grid h-8 w-8 place-items-center rounded-lg hover:bg-white/15" aria-label={T('রাখুন', 'Save')}><Check size={15} /></button>
                      </form>
                    ) : (
                      <>
                        <button type="button" onClick={() => pick(t.id)} aria-current={active ? 'true' : undefined} className="flex min-w-0 flex-1 items-start gap-2 px-3 py-2 text-left">
                          <MessageSquare size={15} className="mt-0.5 shrink-0 text-white/45" />
                          <span className="min-w-0">
                            <span className="block truncate text-[14px] text-white/90">{t.title}</span>
                            <span className="block text-[11.5px] text-white/40">{T(`${num(t.messages.length, 'bn')}টি বার্তা`, `${t.messages.length} messages`)}</span>
                            {t.summary?.text && <span className="mt-0.5 line-clamp-2 text-[12px] leading-[1.45] text-white/55">{t.summary.text}</span>}
                          </span>
                        </button>
                        <button type="button" onClick={() => { setEditing(t.id); setName(t.title); }} className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-white/50 opacity-100 hover:bg-white/15 hover:text-white sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100" aria-label={T('নাম বদলান', 'Rename')}><Pencil size={14} /></button>
                        <button type="button" onClick={() => { if (window.confirm(s.lang === 'en' ? `Delete “${t.title}”?` : `“${t.title}” মুছবেন?`)) c.deleteThread(t.id); }} className="mr-1 grid h-8 w-8 shrink-0 place-items-center rounded-lg text-white/50 opacity-100 hover:bg-red-400/20 hover:text-red-200 sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100" aria-label={T('মুছুন', 'Delete')}><Trash2 size={14} /></button>
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
      <p className="border-t border-white/10 px-4 py-2 text-[11.5px] leading-5 text-white/45">{c.cloud.signedIn && c.cloud.on ? T('আপনার কথা এই ফোনে আর আপনার অ্যাকাউন্টে থাকে, ৪ মাস।', 'Your chats are on this phone and in your account, for 4 months.') : T('সব কথা এই ব্রাউজারেই থাকে। সেটিংস থেকে এক্সেল/ফোল্ডারে রাখুন বা ফিরিয়ে আনুন।', 'Chats stay in this browser. Save to Excel or a folder, or bring them back, in Settings.')}</p>
    </aside>
  );
}
