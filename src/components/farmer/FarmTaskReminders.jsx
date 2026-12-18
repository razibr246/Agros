// Personal Farm Task & Reminder Widget (localStorage + cross-tab CustomEvent sync).
// Inspired by Harvestia's Crop Calendar reminders.
import { useEffect, useMemo, useState } from 'react';
import { CalendarCheck2, Plus, Trash2, CheckCircle2, Circle } from 'lucide-react';
import { useStore } from '../../store';
import { STORAGE_PREFIX } from '../../config/brand';
import { createFarmTask, toggleFarmTask, removeFarmTask, sortFarmTasks } from '../../engine/farmTasks';

const EV = 'agros:tasks-updated';
const readTasks = (k) => {
  try { return JSON.parse(localStorage.getItem(k)) || []; } catch { return []; }
};

export default function FarmTaskReminders() {
  const { T, farmer } = useStore();
  const key = `${STORAGE_PREFIX}:tasks:${farmer?.id || 'demo'}`;
  const [tasks, setTasks] = useState(() => readTasks(key));
  const [title, setTitle] = useState('');
  const [dueDate, setDueDate] = useState(() => new Date().toISOString().slice(0, 10));

  useEffect(() => {
    const sync = () => setTasks(readTasks(key));
    sync();
    window.addEventListener(EV, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(EV, sync);
      window.removeEventListener('storage', sync);
    };
  }, [key]);

  const persist = (next) => {
    setTasks(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
      window.dispatchEvent(new CustomEvent(EV, { detail: { key } }));
    } catch { /* ignore */ }
  };

  const add = (e) => {
    e.preventDefault();
    const res = createFarmTask({ title, dueDate });
    if (!res.valid) return;
    persist([res.task, ...tasks]);
    setTitle('');
  };

  const sorted = useMemo(() => sortFarmTasks(tasks), [tasks]);
  const openCount = sorted.filter((t) => !t.done).length;

  return (
    <div className="rounded-2xl border border-primary-900/10 bg-white/88 p-4 shadow-[0_8px_24px_-16px_rgba(11,31,20,0.2)]">
      <div className="flex items-center justify-between gap-2">
        <p className="inline-flex items-center gap-1.5 text-[11.5px] font-bold uppercase tracking-wide text-primary-800">
          <CalendarCheck2 size={14} /> {T('আমার জমির কাজের তালিকা', 'My Farm Reminders')}
        </p>
        <span className="rounded-full bg-primary-100 px-2 py-0.5 text-[11px] font-bold text-primary-900">
          {openCount} {T('বাকি', 'open')}
        </span>
      </div>

      <form onSubmit={add} className="mt-2.5 flex flex-wrap gap-2">
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={T('যেমন: সকালে সেচ দেওয়া বা পাতা দেখা', 'e.g. Morning irrigation or scout leaves')}
          className="min-w-[180px] flex-1 rounded-xl border border-line bg-white px-3 py-1.5 text-[13px] text-ink"
        />
        <input
          type="date"
          value={dueDate}
          onChange={(e) => setDueDate(e.target.value)}
          className="rounded-xl border border-line bg-white px-2.5 py-1.5 font-mono text-[12.5px] text-ink"
        />
        <button type="submit" disabled={!title.trim()} className="btn-primary !rounded-xl px-3 py-1.5 text-[13px] disabled:opacity-50">
          <Plus size={14} /> {T('যোগ করুন', 'Add')}
        </button>
      </form>

      {sorted.length > 0 && (
        <ul className="mt-3 space-y-1.5">
          {sorted.map((t) => (
            <li key={t.id} className="flex items-center gap-2 rounded-xl bg-soft/70 px-2.5 py-1.5 text-[13px]">
              <button type="button" onClick={() => persist(toggleFarmTask(tasks, t.id))} className="text-primary-800" aria-label={T('সম্পন্ন চিহ্ন দিন', 'Toggle done')}>
                {t.done ? <CheckCircle2 size={16} className="text-emerald-600" /> : <Circle size={16} />}
              </button>
              <span className={`min-w-0 flex-1 truncate ${t.done ? 'line-through text-muted' : 'font-medium text-ink'}`}>{t.title}</span>
              <span className="font-mono text-[11px] text-muted">{t.dueDate}</span>
              <button type="button" onClick={() => persist(removeFarmTask(tasks, t.id))} className="text-muted hover:text-rose-600" aria-label={T('মুছুন', 'Delete')}>
                <Trash2 size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
