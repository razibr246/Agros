// The saved conversation, as a line above the chat box: how much Chakra remembers on this phone, and a button to
// delete it (asks once). Storage and memory rules: engine/chatMemory.js, hook: useChakra.js.
import { useState } from 'react';
import { History, Trash2 } from 'lucide-react';
import { useStore } from '../../store';

export default function ChakraMemory({ c }) {
  const { T, s } = useStore();
  const [ask, setAsk] = useState(false);
  const n = c.history?.length ?? 0;
  if (!n) return null;
  const inCloud = c.cloud.signedIn && c.cloud.on, wait = c.cloud.state === 'waiting';
  const shown = s.lang === 'en' ? n : n.toLocaleString('bn-BD');
  return (
    <div className="mx-auto mb-1.5 w-[calc(100%-2rem)] max-w-3xl flex items-center justify-between gap-2 text-[11.5px] text-white/55">
      <span className="inline-flex items-center gap-1.5"><History size={13} aria-hidden />{inCloud
        ? wait ? T(`${shown}টি বার্তা এই ফোনে আছে; ইন্টারনেট এলে ক্লাউডে যাবে`, `${shown} messages on this phone; they go to the cloud when it can be reached`) : T(`আগের কথা মনে আছে: ${shown}টি বার্তা, ক্লাউডেও রাখা (৪ মাস)`, `Earlier chat kept: ${shown} messages, in the cloud too (4 months)`)
        : T(`আগের কথা এই ফোনে মনে আছে: ${shown}টি বার্তা`, `Earlier chat kept on this phone: ${shown} messages`)}</span>
      {ask ? (
        <span className="inline-flex gap-2">
          <button type="button" onClick={() => { c.clearHistory(); setAsk(false); }} className="font-semibold text-amber-200 underline">{T('হ্যাঁ, মুছুন', 'Yes, delete')}</button>
          <button type="button" onClick={() => setAsk(false)} className="underline">{T('না', 'No')}</button>
        </span>
      ) : (
        <button type="button" onClick={() => setAsk(true)} className="inline-flex items-center gap-1 underline hover:text-white"><Trash2 size={12} aria-hidden />{T('মুছুন', 'Delete')}</button>
      )}
    </div>
  );
}
