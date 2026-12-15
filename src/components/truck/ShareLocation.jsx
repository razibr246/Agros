// The driver's switch for sharing the phone's live location with the customer during a trip. Off until the driver turns
// it on; it turns itself off when the trip is no longer live (delivered or cancelled) or the page closes.
// Transport and limits: supply/trackBus.js. Rule: engine/truckTracking.js mayShare.
import { useEffect, useRef, useState } from 'react';
import { Radio, RadioTower, MapPinOff } from 'lucide-react';
import { useStore } from '../../store';
import { useFmt } from '../../supply/useFmt';
import { shareLocation, clearFixes } from '../../supply/trackBus';
import { mayShare } from '../../engine/truckTracking';

export default function ShareLocation({ b }) {
  const { T } = useStore();
  const f = useFmt();
  const [on, setOn] = useState(false);
  const [last, setLast] = useState(null);
  const [err, setErr] = useState(null);
  const stop = useRef(null);
  const allowed = mayShare(b);
  useEffect(() => {
    if (on && allowed) { setErr(null); stop.current = shareLocation(b.id, { onFix: setLast, onError: (e) => { setErr(e); setOn(false); } }); }
    return () => { stop.current?.(); stop.current = null; };
  }, [on, allowed, b.id]);
  useEffect(() => { if (!allowed) { setOn(false); if (b.state === 'delivered' || b.state === 'cancelled') clearFixes(b.id); } }, [allowed, b.state, b.id]);
  if (!allowed) return null;
  const ERR = {
    denied: T('ফোন অবস্থান দেওয়ার অনুমতি দেয়নি। ব্রাউজারের সেটিংসে অনুমতি দিন।', 'The phone refused location access. Allow it in the browser settings.'),
    timeout: T('জিপিএস সাড়া দিচ্ছে না। খোলা জায়গায় গিয়ে আবার চালু করুন।', 'GPS is not answering. Move into the open and turn it on again.'),
    unavailable: T('এখন অবস্থান পাওয়া যাচ্ছে না।', 'No location available right now.'),
    'no-gps': T('এই ব্রাউজারে জিপিএস নেই।', 'This browser has no GPS.'),
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" role="switch" aria-checked={on} onClick={() => setOn((v) => !v)}
        className={`inline-flex h-9 items-center gap-2 rounded-full px-3 text-[13px] font-semibold ring-1 transition ${on ? 'bg-emerald-600 text-white ring-emerald-600' : 'bg-white text-ink ring-border hover:bg-black/[.03]'}`}>
        {on ? <RadioTower size={15} className="animate-pulse motion-reduce:animate-none" /> : <Radio size={15} />}
        {on ? T('সরাসরি অবস্থান যাচ্ছে', 'Sharing live location') : T('সরাসরি অবস্থান দিন', 'Share live location')}
      </button>
      {on && last && <span className="text-[12px] tabular text-muted">±{f.n(last.accuracyM)} m · {new Date(last.at).toLocaleTimeString(f.lang === 'bn' ? 'bn-BD' : 'en-GB', { timeZone: 'Asia/Dhaka' })}</span>}
      {on && !last && <span className="text-[12px] text-muted">{T('জিপিএস খুঁজছে…', 'Finding GPS…')}</span>}
      {err && <span className="inline-flex items-center gap-1 text-[12px] text-red-700"><MapPinOff size={13} />{ERR[err]}</span>}
      {!on && <span className="text-[11.5px] text-muted">{T('শুধু এই ট্রিপ চলার সময়, গ্রাহক দেখবেন; পৌঁছালে নিজেই বন্ধ হবে।', 'Only during this trip, seen by the customer; stops by itself on delivery.')}</span>}
    </div>
  );
}
