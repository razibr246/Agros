// Public page: check a signed advice receipt from a link, QR code or short code.
import { useLocation } from 'react-router-dom';
import { useStore } from '../../store';
import FieldHero from '../../components/brand/FieldHero';
import { LogCard } from '../../components/accounts/AccountSections';
import ReceiptVerifier from '../../components/receipts/ReceiptVerifier';

export default function Verify() {
  const { T } = useStore();
  const r = new URLSearchParams(useLocation().search).get('r');
  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <FieldHero motif="seal" title={T('বার্তাটি কি সত্যিই অফিসের?', 'Is this message really from the office?')}
        sub={T('কৃষি অফিস থেকে আসা প্রতিটি বার্তা সই করা থাকে। লিংক, QR বা কোড দিয়ে দেখুন লেখাটি বদলানো হয়েছে কি না, আর অফিস পরে তা প্রত্যাহার করেছে কি না।',
          'Every message from the agriculture office is signed. Use its link, QR code or short code to see whether the words were changed, and whether the office later recalled it.')} />
      <div className="mt-5" />
      <ReceiptVerifier initial={r ? `?r=${r}` : ''} />
      <div className="mt-5"><LogCard /></div>
    </div>
  );
}
