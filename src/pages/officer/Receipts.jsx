// Officer: every message sent from this office's screen with its signed receipt, and a recall switch for each.
// Recalling sets the message's bit on the signed recall list (W3C Bitstring Status List); nothing is deleted, and any
// copy checked against the list then reads "recalled". In this demo the list lives on this device.
import { useEffect, useState } from 'react';
import { ShieldCheck, Undo2, Ban } from 'lucide-react';
import { useStore } from '../../store';
import { Card, Button, Badge, EmptyState, Tags } from '../../components/ui';
import FieldHero from '../../components/brand/FieldHero';
import ReceiptVerifier from '../../components/receipts/ReceiptVerifier';
import { isRecalled, setRecalled } from '../../receipts/demoIssuer';
import { fmtDate, num } from '../../engine/dates';

export default function Receipts() {
  const { s, T, toast } = useStore();
  const lang = s.lang;
  const signed = s.advisories.filter((a) => a.receipt?.packed);
  const [recalled, setRec] = useState({});
  useEffect(() => {
    let live = true;
    Promise.all(signed.map(async (a) => [a.id, await isRecalled(a.receipt.index)])).then((p) => { if (live) setRec(Object.fromEntries(p)); });
    return () => { live = false; };
  }, [signed.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const flip = async (a) => {
    const on = !recalled[a.id];
    await setRecalled(a.receipt.index, on);
    setRec((r) => ({ ...r, [a.id]: on }));
    toast?.(on ? T('প্রত্যাহার করা হলো', 'Recalled') : T('আবার চালু করা হলো', 'Restored'));
  };
  return (
    <div className="space-y-6">
      <FieldHero motif="seal" title={T('পাঠানো বার্তার রসিদ', 'Receipts for messages sent')}
        sub={T('প্রতিটি বার্তা পাঠানোর আগে সই হয়। ভুল পরামর্শ গেলে এখান থেকে প্রত্যাহার করুন: কৃষক রসিদ যাচাই করলে “প্রত্যাহার করা হয়েছে” দেখবেন।',
          'Each message is signed before it goes. If advice was wrong, recall it here: a farmer who checks the receipt then sees “recalled”.')}
        aside={<>
          <div className="fh-stat"><b>{num(signed.length, lang)}</b><span>{T('সই করা বার্তা', 'signed messages')}</span></div>
          <div className="fh-stat"><b>{num(Object.values(recalled).filter(Boolean).length, lang)}</b><span>{T('প্রত্যাহার করা', 'recalled')}</span></div>
        </>} />
      <Card className="p-5 sm:p-6">
        {signed.length === 0 ? <EmptyState icon={ShieldCheck} title={T('এখনো কোনো সই করা বার্তা নেই', 'No signed messages yet')} text={T('সতর্কতা, অনুরোধের উত্তর বা উপজেলা বার্তা পাঠালে এখানে দেখাবে।', 'Alerts, request replies and upazila messages you send show here.')} /> : (
          <ul className="divide-y divide-border">
            {signed.map((a) => (
              <li key={a.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-muted">
                    <span>{fmtDate(a.at, lang)}</span><span className="font-mono">{a.receipt.code}</span>
                    <span>{T(`${num(a.to.length, lang)} জন`, `${a.to.length} farmer(s)`)}</span>
                    {recalled[a.id] ? <Badge tone="amber">{T('প্রত্যাহার', 'Recalled')}</Badge> : <Badge tone="green">{T('চালু', 'Active')}</Badge>}
                    <Tags list={['DEMO']} />
                  </div>
                  <p className="mt-1 line-clamp-3 whitespace-pre-line text-[14.5px] leading-6">{a.text}</p>
                </div>
                <Button variant={recalled[a.id] ? 'secondary' : 'danger'} onClick={() => flip(a)} className="shrink-0">
                  {recalled[a.id] ? <><Undo2 size={15} />{T('আবার চালু', 'Restore')}</> : <><Ban size={15} />{T('প্রত্যাহার', 'Recall')}</>}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <ReceiptVerifier />
    </div>
  );
}
