// Anti-Hallucination Symptom Triage & Deterministic Agronomic Reasoning Box.
// Adapted from agro-ai/Onkur's nlp_intake.py + agronomic_reasoning.py for Agros.
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ShieldAlert, ScanLine, Sparkles } from 'lucide-react';
import { useStore } from '../../store';
import { triageSymptomText } from '../../engine/symptomTriage';
import { buildAgronomicReasoning } from '../../engine/agronomicReasoning';

export default function SymptomTriageWidget({ weather }) {
  const { T, L } = useStore();
  const [text, setText] = useState('');

  const triage = useMemo(() => triageSymptomText(text), [text]);
  const reasoning = useMemo(() => {
    if (!triage.needsPhotoScan) return null;
    return buildAgronomicReasoning({
      cropName: triage.crop?.label || { bn: 'ফসল', en: 'crop' },
      pathogenName: { bn: 'লক্ষণ (অনিশ্চিত)', en: 'unconfirmed symptom' },
      damagePct: 15,
      weather: weather || {},
    });
  }, [triage, weather]);

  return (
    <div className="rounded-2xl border border-primary-900/10 bg-white/88 p-4 shadow-[0_8px_24px_-16px_rgba(11,31,20,0.2)]">
      <p className="inline-flex items-center gap-1.5 text-[11.5px] font-bold uppercase tracking-wide text-primary-800">
        <Sparkles size={13} /> {T('নিরাপদ লক্ষণ যাচাই (কীটনাশক অনুমান বন্ধ)', 'Safe Symptom Triage (No Chemical Guessing)')}
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={T('যেমন: alu patai daag বা ধানের পাতায় দাগ', 'e.g. alu patai daag or spots on rice leaf')}
          className="min-w-[200px] flex-1 rounded-xl border border-line bg-white px-3 py-2 text-[13.5px] text-ink"
        />
        <button
          type="button"
          onClick={() => setText('alu patai daag')}
          className="rounded-xl border border-line bg-soft px-3 py-2 text-[12px] font-semibold text-ink hover:bg-primary-100"
        >
          {T('উদাহরণ দিন', 'Try sample')}
        </button>
      </div>

      {triage.needsPhotoScan && (
        <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50/85 p-3">
          <div className="flex flex-wrap items-center gap-1.5 text-[12.5px] font-bold text-amber-950">
            <ShieldAlert size={14} className="text-amber-700" />
            {triage.crop && <span>{L(triage.crop.label)}</span>}
            {triage.part && <span>· {L(triage.part.label)}</span>}
            <span className="rounded-full bg-amber-200/80 px-2 py-0.5 text-[11px]">{T('ছবি দিয়ে নিশ্চিত করুন', 'Photo scan required')}</span>
          </div>
          <p className="mt-1.5 text-[12.5px] leading-relaxed text-amber-950">{L(triage.advisory)}</p>

          {reasoning && (
            <p className="mt-1.5 text-[12px] text-ink">
              <strong>{T('স্প্রে নিরাপত্তা:', 'Spray window:')}</strong> {L(reasoning.spraySafety)}
            </p>
          )}

          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {triage.clarifyChips.map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => setText((prev) => (prev.includes(L(chip)) ? prev : `${prev} · ${L(chip)}`))}
                className="rounded-full bg-white px-2.5 py-0.5 text-[11.5px] font-semibold text-ink ring-1 ring-amber-300/80 hover:bg-amber-100"
              >
                + {L(chip)}
              </button>
            ))}
          </div>

          <div className="mt-2.5">
            <Link to="/farmer/doctor" className="inline-flex items-center gap-1.5 rounded-full bg-primary-800 px-3 py-1 text-[12px] font-bold text-white hover:bg-primary-900">
              <ScanLine size={12} /> {T('ক্রপ ডক্টরে ছবি স্ক্যান করুন', 'Open Crop Doctor Scanner')}
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
