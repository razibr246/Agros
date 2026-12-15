// Check an advice receipt: paste a link, the packed text or a short code, or scan its QR code with the camera
// (BarcodeDetector, where the browser has it). The verdict is only authentic / recalled / invalid: it says whether the
// office sent these exact words, never whether the advice is right for a field.
import { useEffect, useRef, useState } from 'react';
import { ShieldCheck, ShieldAlert, ShieldX, ScanLine, X } from 'lucide-react';
import { useStore } from '../../store';
import { Card, Button, Badge, Note, Tags } from '../ui';
import { readReceiptInput, checkReceipt } from '../../receipts/demoIssuer';
import { fmtDate, num } from '../../engine/dates';

const REASON = {
  'not-a-receipt': { bn: 'এটি Agros-এর পরামর্শ রসিদ নয়।', en: 'This is not an Agros advice receipt.' },
  signature: { bn: 'স্বাক্ষর মেলেনি: লেখা বদলানো হয়েছে, বা অন্য কেউ বানিয়েছে।', en: 'The signature does not match: the words were changed, or someone else made it.' },
  'not-yet-valid': { bn: 'তারিখ ভবিষ্যতের।', en: 'Its date is in the future.' },
  'status-entry': { bn: 'প্রত্যাহার তালিকার তথ্য ভুল।', en: 'Its recall-list entry is malformed.' },
  'status-list': { bn: 'প্রত্যাহার তালিকার স্বাক্ষর মেলেনি।', en: 'The recall list’s signature does not match.' },
  'status-index': { bn: 'প্রত্যাহার তালিকার ঘর ভুল।', en: 'Its recall-list position is out of range.' },
  'unknown-issuer': { bn: 'এটি কোনো চেনা অফিসের চাবিতে সই করা নয়। যে কেউ নিজের চাবি বানাতে পারে, তাই এটি মানবেন না। (ডেমোতে শুধু এই ফোনে তৈরি চাবি চেনা।)', en: 'It is not signed with a known office key. Anyone can make their own key, so do not rely on it. (In the demo, only the key made on this device is known.)' },
  'key-not-issuer': { bn: 'যে চাবিতে সই, তা রসিদে লেখা অফিসের নয়।', en: 'The signing key does not belong to the office the receipt names.' },
  'no-trust-list': { bn: 'চেনা অফিসের তালিকা নেই।', en: 'No list of known offices.' },
  unreadable: { bn: 'পড়া গেল না।', en: 'Could not be read.' },
  'not-found': { bn: 'রসিদ পাওয়া গেল না। ছোট কোড শুধু যে ফোনে পাঠানো হয়েছিল সেখানেই খোঁজা যায়; লিংক বা QR দিন।', en: 'No receipt found. A short code is found only on the device that sent it; use the link or QR code.' },
};

export default function ReceiptVerifier({ initial = '' }) {
  const { T, L, s } = useStore();
  const lang = s.lang;
  const [text, setText] = useState(initial);
  const [res, setRes] = useState(null);
  const [busy, setBusy] = useState(false);
  const [scan, setScan] = useState(false);

  const check = async (input = text) => {
    setBusy(true);
    try {
      const cred = await readReceiptInput(input);
      setRes(cred ? await checkReceipt(cred) : { status: 'invalid', reason: 'not-found' });
    } finally { setBusy(false); }
  };
  useEffect(() => { if (initial) check(initial); }, [initial]); // eslint-disable-line react-hooks/exhaustive-deps

  const canScan = typeof window !== 'undefined' && 'BarcodeDetector' in window && Boolean(navigator.mediaDevices?.getUserMedia);
  const sub = res?.cred?.credentialSubject;
  const tone = res?.status === 'authentic' ? 'green' : res?.status === 'recalled' ? 'amber' : 'red';
  const Icon = res?.status === 'authentic' ? ShieldCheck : res?.status === 'recalled' ? ShieldAlert : ShieldX;

  return (
    <Card className="p-5 sm:p-6">
      <label className="text-[14px] font-semibold" htmlFor="receipt-input">{T('রসিদের লিংক, কোড বা লেখা', 'Receipt link, code or text')}</label>
      <textarea id="receipt-input" value={text} onChange={(e) => setText(e.target.value)} rows={3} placeholder={T('যেমন ABCDE-FGH23, বা …#/verify?r=…', 'e.g. ABCDE-FGH23, or …#/verify?r=…')}
        className="mt-2 w-full rounded-xl border border-border bg-white px-3 py-2 font-mono text-[13px]" />
      <div className="mt-3 flex flex-wrap gap-2">
        <Button onClick={() => check()} disabled={busy || !text.trim()}>{busy ? T('দেখা হচ্ছে…', 'Checking…') : T('যাচাই করুন', 'Check')}</Button>
        {canScan && <Button variant="secondary" onClick={() => setScan(true)}><ScanLine size={16} />{T('QR স্ক্যান', 'Scan QR')}</Button>}
      </div>
      {scan && <Scanner onClose={() => setScan(false)} onCode={(v) => { setScan(false); setText(v); check(v); }} T={T} />}

      {res && (
        <div className={`mt-5 rounded-2xl border p-4 ${tone === 'green' ? 'border-primary-200 bg-primary-50/60' : tone === 'amber' ? 'border-amber-200 bg-amber-50/70' : 'border-red-200 bg-red-50/70'}`} role="status">
          <div className="flex items-center gap-2 text-[16px] font-bold">
            <Icon size={20} />
            {res.status === 'authentic' ? T('আসল: অফিস ঠিক এই কথাগুলোই পাঠিয়েছে', 'Authentic: the office sent exactly these words')
              : res.status === 'recalled' ? T('প্রত্যাহার করা হয়েছে: এই পরামর্শ আর মানবেন না', 'Recalled: do not follow this advice any more')
                : T('বৈধ নয়', 'Not valid')}
          </div>
          {res.status === 'invalid' && <p className="mt-1 text-[14px]">{L(REASON[res.reason] ?? REASON.unreadable)}</p>}
          {sub && res.status !== 'invalid' && (
            <>
              <p className="mt-3 whitespace-pre-line text-[15px] leading-7">{sub.text}</p>
              <div className="mt-3 flex flex-wrap items-center gap-2 text-[12.5px] text-muted">
                <span>{L(sub.office)}</span><span>·</span><span>{fmtDate(res.cred.validFrom.slice(0, 10), lang)}</span>
                {sub.recipients != null && <><span>·</span><span>{T(`${num(sub.recipients, lang)} জন কৃষককে`, `to ${sub.recipients} farmer(s)`)}</span></>}
                {res.expired && <Badge tone="amber">{T('মেয়াদ শেষ', 'Expired')}</Badge>}
                {res.status === 'authentic' && !res.statusChecked && <Badge tone="slate">{T('প্রত্যাহার তালিকা এই ফোনে নেই', 'Recall list not on this device')}</Badge>}
                <Tags list={['RULE', 'DEMO']} />
              </div>
              <p className="mt-2 break-all font-mono text-[11px] text-muted">{res.cred.issuer}</p>
            </>
          )}
        </div>
      )}
      <Note tone="info" className="mt-4">
        {T('“আসল” মানে শুধু এই যে অফিসের চাবি দিয়ে এই লেখা সই করা, আর একটি অক্ষরও বদলায়নি। পরামর্শটি আপনার জমির জন্য ঠিক কি না, তা এটি বলে না। এই ডেমোর চাবি এই ব্রাউজারেই তৈরি, কোনো সরকারি অফিসের নয়।',
          '“Authentic” only means this text was signed with the office’s key and not one character has changed. It does not say the advice is right for your field. In this demo the key is made in this browser; it is not any government office’s key.')}
      </Note>
    </Card>
  );
}

function Scanner({ onCode, onClose, T }) {
  const vid = useRef(null);
  const [err, setErr] = useState(null);
  useEffect(() => {
    let stream, stop = false;
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        if (stop) return;
        vid.current.srcObject = stream; await vid.current.play();
        const det = new window.BarcodeDetector({ formats: ['qr_code'] });
        while (!stop) {
          const found = await det.detect(vid.current).catch(() => []);
          if (found[0]?.rawValue) { onCode(found[0].rawValue); return; }
          await new Promise((r) => setTimeout(r, 250));
        }
      } catch { setErr(true); }
    })();
    return () => { stop = true; stream?.getTracks().forEach((t) => t.stop()); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="mt-3 rounded-xl border border-border p-2">
      <div className="flex justify-end"><button type="button" onClick={onClose} aria-label={T('বন্ধ', 'Close')}><X size={18} /></button></div>
      {err ? <p className="p-3 text-[14px]">{T('ক্যামেরা খোলা গেল না।', 'Could not open the camera.')}</p>
        : <video ref={vid} muted playsInline className="w-full rounded-lg" />}
    </div>
  );
}
