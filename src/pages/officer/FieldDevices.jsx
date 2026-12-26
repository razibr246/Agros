// Officer catalogue of Agros's 8 field-device designs (/officer/devices).
// Honest scope: every item is clearly marked as a DESIGN / SIMULATION — NOT a tested or shipped hardware product.

import { Link } from 'react-router-dom';
import {
  Cpu, Radio, ExternalLink, ShieldAlert, ArrowLeft, Wrench, Gauge,
} from 'lucide-react';
import { useStore } from '../../store';
import { PageHeader, Card, Badge, Note } from '../../components/ui';
import { FIELD_DEVICES } from '../../engine/fieldDevices';

const STATUS_TONE = {
  sim: 'gold',
  firmware: 'sky',
  design: 'muted',
};

export default function FieldDevices() {
  const { T, L } = useStore();
  return (
    <div className="space-y-6 pb-10">
      <PageHeader
        eyebrow={T('মাঠের যন্ত্র · ডিজাইন ক্যাটালগ', 'Field devices · Design catalogue')}
        title={T('৮টি মাঠের যন্ত্রের নকশা (পণ্য নয়)', 'Eight field-device designs (not products)')}
        subtitle={T(
          'স্যাটেলাইটের পাশাপাশি নিজের জমির তথ্য নেওয়ার জন্য আমাদের নকশা ও রেফারেন্স ফার্মওয়্যার। ২৬ ডিসেম্বর ২০২৬ পর্যন্ত কোনো যন্ত্রই হার্ডওয়্যারে তৈরি বা পরীক্ষা করা হয়নি।',
          'Designs and reference firmware so Agros does not rely on satellites alone. As of 26 December 2026, nothing here has been built or tested on hardware.'
        )}
      />

      <Note tone="gold">
        <div>
          <strong>{T('জরুরি নিরাপত্তা সতর্কতা (অফিস গেটওয়ে):', 'Power-safety warning (office gateway):')}</strong>{' '}
          {T(
            '২৬ ডিসেম্বর ২০২৬-এর ডিজাইন রিভিউয়ে খোলা লিথিয়াম ব্যাকআপ সেলে অগ্নিঝুঁকি ধরা পড়েছে। তাই ডিফল্ট বিল্ডে HAS_BATTERY 0 রাখা হয়েছে — কোনো খোলা সেল যুক্ত করবেন না; সার্টিফায়েড ৫V মিনি-UPS ব্যবহার করুন।',
            'A 26 December 2026 design review flagged fire risk in the loose lithium backup cell as drawn. The firmware defaults to HAS_BATTERY 0 — do not power a loose cell; use a certified 5 V mini-UPS instead.'
          )}
        </div>
      </Note>

      <div className="grid gap-4 md:grid-cols-2">
        {FIELD_DEVICES.map((d) => (
          <Card key={d.id} className="flex h-full min-w-0 flex-col justify-between gap-4 p-5">
            <div className="space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="flex items-center gap-2 text-[17px] font-bold text-ink">
                    {d.status === 'design' ? <Wrench size={17} className="text-muted" aria-hidden /> : d.id === 'office-gateway' ? <Radio size={17} className="text-primary-700" aria-hidden /> : <Cpu size={17} className="text-primary-700" aria-hidden />}
                    {L(d.name)}
                  </h2>
                  <p className="mt-0.5 text-[12.5px] font-medium text-muted">{T('ব্যবহারকারী:', 'For:')} {L(d.audience)}</p>
                </div>
                <Badge tone={STATUS_TONE[d.status] ?? 'muted'}>{L(d.statusLabel)}</Badge>
              </div>

              <p className="text-[14px] leading-6 text-ink/90">{L(d.desc)}</p>

              {d.warning && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[12.5px] leading-5 text-red-900">
                  <ShieldAlert size={14} className="mr-1.5 inline -mt-0.5 text-red-700" aria-hidden />
                  {L(d.warning)}
                </div>
              )}

              <p className="rounded-xl bg-canvas px-3 py-2 text-[12.5px] leading-5 text-muted">
                <Gauge size={13} className="mr-1.5 inline -mt-0.5" aria-hidden />
                {L(d.note)}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-[13px]">
              <span className="font-mono text-[11.5px] text-muted">
                {d.firmware ? d.firmware : T('কোনো ফার্মওয়্যার নেই', 'No firmware yet')}
              </span>
              <a
                href={d.designUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-[36px] items-center gap-1 font-semibold text-primary-800 hover:underline"
              >
                {T('৩ডি নকশা', '3D design')}<ExternalLink size={13} aria-hidden />
              </a>
            </div>
          </Card>
        ))}
      </div>

      <Card className="space-y-2 p-5">
        <h2 className="text-[16px] font-bold text-ink">{T('খোলাখুলি সীমাবদ্ধতা', 'Limits to state openly')}</h2>
        <ul className="list-disc space-y-1 pl-5 text-[13.5px] leading-6 text-muted">
          <li>{T('কম দামের NPK প্রোব ল্যাব পরীক্ষার সাথে মেলে না (CGIAR/CUNORI R² 0.00006–0.25); তাই কোনো NPK রিডিং দেখানো হয় না।', 'Low-cost NPK probes do not match lab tests (CGIAR/CUNORI R² 0.00006–0.25); no NPK reading is claimed.')}</li>
          <li>{T('৪৩৩ MHz LoRa বাইরে চালানোর আগে BTRC-র লাইসেন্স নিয়ম যাচাই করতে হবে।', 'No BTRC exemption was found for outdoor 433 MHz LoRa; check with BTRC before transmitting outdoors.')}</li>
          <li>{T('শস্য গুদামের EMC সীমা (FSA-1074) মার্কিন লম্বা-দানার ধানের জন্য — বাংলাদেশি জাতে এখনো যাচাই করা হয়নি।', 'Grain EMC safe-moisture limits (FSA-1074) are for US long-grain rough rice, not yet measured on BD varieties.')}</li>
          <li>{T('বীজের জাত ও বপনের তারিখ সেন্সর মাপতে পারে না; কৃষক অ্যাপে তা নিজে দেন।', 'Seed variety and sowing date cannot be sensed; farmers enter them in the app.')}</li>
        </ul>
      </Card>

      <div className="flex flex-wrap gap-4 text-[14px] font-semibold text-primary-800">
        <Link to="/officer/iot" className="inline-flex min-h-[44px] items-center gap-1.5 hover:underline">
          <ArrowLeft size={15} aria-hidden />{T('মাঠের IoT সেন্সর কনসোল', 'Field IoT sensors console')}
        </Link>
      </div>
    </div>
  );
}
