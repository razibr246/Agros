// Under a message from the office: its signed receipt, a short code to read out on a call, a QR code and a link
// anyone can check at /verify. Nothing shows for a message that carries no receipt.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import QRCode from 'qrcode';
import { ShieldCheck, QrCode } from 'lucide-react';
import { useStore } from '../../store';

export default function ReceiptBadge({ receipt }) {
  const { T } = useStore();
  const [open, setOpen] = useState(false);
  const [svg, setSvg] = useState('');
  const href = receipt?.packed ? `/verify?r=${receipt.packed}` : null;
  useEffect(() => {
    if (!open || !href || svg) return;
    QRCode.toDataURL(`${location.origin}${location.pathname}#${href}`, { margin: 1, width: 220, errorCorrectionLevel: 'L' })
      .then(setSvg).catch(() => setSvg(''));
  }, [open, href, svg]);
  if (!href) return null;
  return (
    <div className="mt-2 text-[12.5px]">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-primary-800">
        <span className="inline-flex items-center gap-1 font-semibold"><ShieldCheck size={14} />{T('সই করা রসিদ', 'Signed receipt')}</span>
        <span className="font-mono tracking-wide">{receipt.code}</span>
        <Link to={href} className="underline underline-offset-2">{T('যাচাই করুন', 'Check it')}</Link>
        <button type="button" onClick={() => setOpen((v) => !v)} className="inline-flex items-center gap-1 underline underline-offset-2"><QrCode size={13} />{open ? T('QR লুকান', 'Hide QR') : T('QR দেখান', 'Show QR')}</button>
        {receipt.demo && <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-600">DEMO</span>}
      </div>
      {open && svg && <img src={svg} alt={T('রসিদের QR কোড', 'QR code of the receipt')} width={180} height={180} className="mt-2 rounded-lg bg-white p-1 ring-1 ring-border" />}
    </div>
  );
}
