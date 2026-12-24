// The member card: code and QR (engine/memberCode.js). The QR holds only the code and the account number.
import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Download, QrCode, UserRound } from 'lucide-react';
import { useStore } from '../../store';
import { ROLES, STATUS } from '../../engine/accounts';
import { memberQrText, readMemberCode } from '../../engine/memberCode';
import { upazilaName } from '../../engine/upazilaIds';
import { PROJECT_NAME } from '../../config/brand';
import { ROLE_ICON } from './roleUi';

export default function MemberCard({ account: a }) {
  const { T, L, s } = useStore();
  const code = a.memberCode;
  const [qr, setQr] = useState(null);
  useEffect(() => { if (code) QRCode.toDataURL(memberQrText(code, a.id), { margin: 1, width: 220, color: { dark: '#0d2614', light: '#ffffff' } }).then(setQr).catch(() => setQr(null)); }, [code, a.id]);
  if (!code) return null;
  const parts = readMemberCode(code), Icon = ROLE_ICON[a.role] ?? UserRound;
  return (
    <div className="rounded-3xl bg-primary-900 p-5 text-white">
      <div className="flex flex-wrap items-center gap-5">
        {qr ? <img src={qr} alt={T('সদস্য কিউআর', 'Member QR')} className="h-32 w-32 rounded-2xl bg-white p-1.5" /> : <span className="grid h-32 w-32 place-items-center rounded-2xl bg-white/10"><QrCode size={40} /></span>}
        <div className="min-w-0 flex-1 basis-52">
          <p className="flex items-center gap-1.5 text-[13.5px] font-semibold text-paddy-300"><Icon size={15} />{T(`${PROJECT_NAME} সদস্য`, `${PROJECT_NAME} member`)}</p>
          <p className="mt-1 text-[20px] font-bold leading-tight">{a.name}</p>
          <p className="mt-2 break-all font-mono text-[17px] font-bold tracking-wide">{code}</p>
          {parts?.ok && <p className="mt-1.5 text-[13.5px] leading-5 text-white/80">{L(ROLES[a.role] ?? { bn: '', en: '' })}, {upazilaName(a.upazila, s.lang)}{a.profile?.union ? `, ${a.profile.union}` : ''}</p>}
          <span className={`mt-2 inline-block rounded-full px-2.5 py-0.5 text-[12.5px] font-bold ${a.status === 'active' ? 'bg-emerald-300 text-emerald-950' : 'bg-amber-300 text-amber-950'}`}>{L(STATUS[a.status] ?? STATUS.pending)}</span>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/20 pt-3 text-[12.5px] leading-5 text-white/75">
        <span className="min-w-0 flex-1 basis-56">{T('কোডটি আপনাকে চেনায়, কিছু প্রমাণ করে না। কিউআরে কোনো ব্যক্তিগত তথ্য নেই।', 'The code identifies you; it proves nothing. The QR holds nothing personal.')}</span>
        {qr && <a href={qr} download={`${code}.png`} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-white/15 px-3 font-semibold text-white hover:bg-white/25"><Download size={14} />{T('কিউআর নামান', 'Download QR')}</a>}
      </div>
    </div>
  );
}
