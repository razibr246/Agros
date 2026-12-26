// The farmer only gives a photo: this says which crop it is. The phone's own crop check and, when the farmer allows it, the online
// look are asked at the same moment (engine/cropFinder.js joins them). A crop that is found opens the answer by itself; an
// uncertain one too, marked as a guess with the other names beside it. The farmer is asked only when nobody saw a crop.
import { useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useStore } from '../../store';
import { Button } from '../ui';
import { findCrop } from '../../engine/cropFinder';
import { firstUseful } from '../../engine/firstUseful';
import { cropRead } from '../../ai/phoneDoctor';
import { findOnline } from '../../ai/askDoctor';

// how long one waits for the other: the first photo also downloads the crop check (34 MB), minutes on a slow village line
const WAIT_PHONE = 4_000, WAIT_PHONE_UNSURE = 10_000, WAIT_ONLINE = 10_000;

export default function CropFinder({ img, online, onFound, onOther }) {
  const { T } = useStore();
  const [res, setRes] = useState(null), [run, setRun] = useState(0), tell = useRef(onFound);
  tell.current = onFound;
  useEffect(() => {
    let alive = true;
    const ctl = new AbortController(), stop = setTimeout(() => ctl.abort(), 45_000);
    setRes(null);
    const phoneP = cropRead(img).catch(() => null), onlineP = online ? findOnline(img, ctl.signal).catch(() => null) : Promise.resolve(null);
    (async () => {
      const { a, b } = await firstUseful(phoneP, onlineP, { waitA: (o) => (o.sure ? WAIT_PHONE : WAIT_PHONE_UNSURE), waitB: WAIT_ONLINE });
      const r = findCrop(a, b);
      if (!alive) return;
      if (r.state === 'found') tell.current(r.crop, r.how, r.choices); else setRes(r);
    })().finally(() => clearTimeout(stop));
    return () => { alive = false; clearTimeout(stop); ctl.abort(); };
  }, [img, online, run]);

  if (!res) return (
    <div className="grid min-h-48 place-items-center rounded-2xl border border-border bg-white p-6 text-center" role="status">
      <p className="flex items-center gap-2 text-[16px] font-semibold text-ink"><Loader2 size={20} className="animate-spin text-primary-700" />{T('ছবি দেখে ফসল চিনছি…', 'Finding out which crop this is…')}</p>
    </div>
  );
  const none = res.state === 'no_plant', nobody = res.state === 'nobody';
  return (
    <section className="rounded-2xl border border-border bg-white p-4 sm:p-5" role="status">
      <h2 className="text-[19px] font-bold leading-7 text-ink">{none ? T('ছবিতে কোনো গাছ পাওয়া গেল না', 'No plant was found in the photo') : nobody ? T('ফসল চেনা গেল না', 'The crop could not be checked') : T('কোন ফসল, নিশ্চিত নই', 'Not certain which crop this is')}</h2>
      <p className="mt-1 text-[15px] leading-6 text-ink">{none ? T('দিনের আলোয় পাতা বা ফলের কাছ থেকে আবার ছবি দিন।', 'Take another photo close to a leaf or fruit, in daylight.')
        : nobody ? T('মডেল নামেনি বা ইন্টারনেট নেই। আবার চেষ্টা করুন, বা ফসলটা নিজে বেছে দিন।', 'The model did not load or there is no internet. Try again, or choose the crop yourself.')
        : T('ফসলটা নিজে বেছে দিন।', 'Please choose the crop yourself.')}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {nobody && <Button className="min-h-[48px]" onClick={() => setRun(run + 1)}>{T('আবার চেষ্টা করুন', 'Try again')}</Button>}
        {!none && <Button variant="secondary" className="min-h-[48px]" onClick={onOther}>{T('অন্য ফসল, নিজে বাছব', 'Another crop, I will choose')}</Button>}
      </div>
    </section>
  );
}
