// Chakra's settings, one screen instead of buttons above the chat: who acts (manual / agent), the thinking and search
// options, text size, memory of past chats, and keeping the chats: Excel (CSV) or JSON download, the phone's share
// sheet (Google Drive, Files…), a folder on a computer (pick the Google Drive folder to keep them in Drive), and
// bringing an exported file back. Files: ./historyFiles.js; contents: engine/chatThreads.js.
import { useEffect, useState } from 'react';
import { Brain, Cpu, Download, FileSpreadsheet, FolderOpen, Mic, Search, Share2, Trash2, Upload, ArrowLeft } from 'lucide-react';
import { useStore } from '../../store';
import { STORAGE_PREFIX } from '../../config/brand.js';
import { bnDigits, num } from '../../engine/dates';
import { downloadText, canShareFiles, shareFiles, canPickFolder, chooseFolderAndSave, rememberedFolder, saveToRememberedFolder, forgetFolder, pickTextFile } from './historyFiles';

const AUTO_KEY = `${STORAGE_PREFIX}.chakra-folder-auto`;
export const TEXT_SIZES = [['m', 'মাঝারি', 'Medium'], ['l', 'বড়', 'Large'], ['xl', 'খুব বড়', 'Extra large']];

function Row({ title, note, children }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[.05] p-3.5">
      <div className="text-[15px] font-bold">{title}</div>
      {note && <p className="mt-0.5 text-[13px] leading-5 text-white/60">{note}</p>}
      <div className="mt-2.5 flex flex-wrap gap-2">{children}</div>
    </div>
  );
}
const btn = (on) => `inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[13.5px] font-semibold ${on ? 'bg-paddy-300 text-primary-950' : 'chakra-chip text-white/85'}`;

export default function ChakraSettings({ c, textSize, setTextSize, onBack }) {
  const { s, T, toast } = useStore();
  const [folder, setFolder] = useState(null);
  const [auto, setAuto] = useState(() => { try { return localStorage.getItem(AUTO_KEY) === '1'; } catch { return false; } });
  useEffect(() => { rememberedFolder().then(setFolder); }, []);
  const chats = c.threads.length;
  const messages = c.threads.reduce((n, t) => n + t.messages.length, 0);
  const files = () => c.exportFiles();
  const fail = () => toast('রাখা যায়নি; আবার চেষ্টা করুন', 'Could not save; try again');
  const setAutoOn = (on) => { setAuto(on); try { on ? localStorage.setItem(AUTO_KEY, '1') : localStorage.removeItem(AUTO_KEY); } catch { /* blocked */ } };

  return (
    <div className="space-y-3 text-[14px]">
      <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-white/80 hover:text-white"><ArrowLeft size={16} />{T('কথায় ফিরুন', 'Back to chat')}</button>

      <Row title={T('কে কাজ করবে', 'Who acts')} note={c.mode === 'agent'
        ? (c.role === 'farmer' ? T('এজেন্ট নিজে থেকে সমস্যা অফিসে পাঠাবে, উত্তর না এলে মনে করাবে।', 'The agent reports problems to the office and chases late replies on its own.') : T('এজেন্ট খসড়া করবে; পাঠানোর আগে আপনার অনুমোদন চাইবে।', 'The agent drafts; it asks your approval before anything goes out.'))
        : T('এজেন্ট শুধু পরামর্শ দেবে; প্রতিটি কাজ আপনি নিজে করবেন।', 'The agent only suggests; you do every step yourself.')}>
        {[['manual', T('ম্যানুয়াল', 'Manual')], ['agent', T('এজেন্ট', 'Agent')]].map(([m, label]) => (
          <button key={m} type="button" aria-pressed={c.mode === m} onClick={() => c.setMode(m)} className={btn(c.mode === m)}>{label}</button>
        ))}
      </Row>

      <Row title={T('ভাবনা ও খোঁজ', 'Thinking and search')}>
        <button type="button" aria-pressed={c.deepOn} onClick={() => c.setDeepOn(!c.deepOn)} className={btn(c.deepOn)}><Brain size={14} />{c.deepOn ? T('গভীর ভাবনা চালু', 'Deep thinking on') : T('গভীর ভাবনা', 'Deep thinking')}</button>
        <button type="button" aria-pressed={c.smart !== 'off'} onClick={() => c.setSmart(c.smart === 'off' || c.smart === 'failed')} className={btn(c.smart === 'on')}
          title={T('একবার প্রায় ১১৮ MB নামাবে।', 'Downloads about 118 MB once.')}>
          <Search size={14} />{c.smart === 'on' ? T('ভালো খোঁজ চালু', 'Better search on') : c.smart === 'loading' ? T(`নামছে ${bnDigits(String(c.smartPct))}%`, `Downloading ${c.smartPct}%`) : c.smart === 'failed' ? T('আবার চেষ্টা করুন', 'Try again') : T('ভালো খোঁজ (১১৮ MB)', 'Better search (118 MB)')}
        </button>
        {c.role === 'farmer' && (
          <button type="button" aria-pressed={c.onDevice === 'on'} onClick={() => c.setOnDevice(c.onDevice !== 'on' && c.onDevice !== 'loading')} className={btn(c.onDevice === 'on')}
            title={T('প্রথমবার প্রায় ১.৫ GB নামাবে, WebGPU লাগে।', 'Downloads about 1.5 GB the first time; needs WebGPU.')}>
            <Cpu size={14} />{c.onDevice === 'on' ? T('এই যন্ত্রে AI চালু', 'On-device AI on') : c.onDevice === 'loading' ? T(`নামছে ${bnDigits(String(c.onDevicePct))}%`, `Downloading ${c.onDevicePct}%`) : c.onDevice === 'nogpu' ? T('WebGPU নেই', 'No WebGPU') : T('এই যন্ত্রে AI (১.৫ GB)', 'On-device AI (1.5 GB)')}
          </button>
        )}
      </Row>

      <Row title={T('কথা শোনা (মাইক্রোফোন)', 'Voice input (microphone)')} note={T('আঞ্চলিক বাংলা (সিলেটি, রংপুরি, বরিশাল, চট্টগ্রাম) বা আইফোন/ফায়ারফক্সে জেমিনি দিয়ে কথা শুনতে চালু করুন।', 'Use Gemini audio transcription for regional Bangla dialects (Sylheti, Rangpuri, Barishal, Chittagonian) or browsers without built-in speech recognition.')}>
        <button type="button" aria-pressed={c.geminiMic} onClick={() => c.setGeminiMic(!c.geminiMic)} className={btn(c.geminiMic)}><Mic size={14} />{c.geminiMic ? T('জেমিনি আঞ্চলিক মাইক চালু', 'Gemini dialect mic on') : T('জেমিনি আঞ্চলিক মাইক', 'Gemini dialect mic')}</button>
      </Row>

      <Row title={T('লেখার আকার', 'Text size')}>
        {TEXT_SIZES.map(([k, bn, en]) => <button key={k} type="button" aria-pressed={textSize === k} onClick={() => setTextSize(k)} className={btn(textSize === k)}>{T(bn, en)}</button>)}
      </Row>

      <Row title={T('আগের কথা মনে রাখা', 'Remember past chats')} note={T('চালু থাকলে প্রতিটি প্রশ্নের সঙ্গে আপনার আগের প্রশ্নগুলোর ছোট সারাংশ যায়, যাতে চক্র আপনার ফসল ও সমস্যা মনে রাখে। খোলা কথাটি পুরোটাই যায় (প্রায় ৫ লাখ টোকেন পর্যন্ত)।', 'When on, a short summary of your earlier questions goes with each one, so Chakra remembers your crops and problems. The open chat goes in full (up to about 500K tokens).')}>
        <button type="button" aria-pressed={c.memoryOn} onClick={() => c.setMemoryOn(!c.memoryOn)} className={btn(c.memoryOn)}>{c.memoryOn ? T('চালু', 'On') : T('বন্ধ', 'Off')}</button>
      </Row>

      <Row title={T('ক্লাউডে মনে রাখা', 'Remember in the cloud')} note={c.cloud.signedIn
        ? T('আপনার কথা নিজে থেকেই অ্যাকাউন্টে জমা হয়, অন্য ফোনেও পাবেন। বার্তা থাকে ৪ মাস, তারপর শুধু ছোট সারাংশ। সারাংশটি গুগলের এআই লেখে। ফোন, এনআইডি ও পাসওয়ার্ড ঢেকে রাখা হয়। কৃষি অফিসও এগুলো দেখতে পায় না।', 'Your chats are saved to your account by themselves, so another phone has them too. Messages stay 4 months, then only a short summary. Google’s AI writes the summary. Phone, NID and passwords are hidden. Nobody else can read them, the agriculture office included.')
        : T('সাইন ইন করলে আপনার কথা ৪ মাস অ্যাকাউন্টে থাকবে, অন্য ফোনেও পাবেন। এখন কথা শুধু এই ফোনে থাকে।', 'Sign in and your chats stay in your account for 4 months, on another phone too. For now they are on this phone only.')}>
        {c.cloud.signedIn && <button type="button" aria-pressed={c.cloud.on} onClick={() => c.cloud.setOn(!c.cloud.on)} className={btn(c.cloud.on)}>{c.cloud.on ? T('চালু', 'On') : T('বন্ধ', 'Off')}</button>}
        {c.guestChats > 0 && c.cloud.on && <button type="button" onClick={c.bringGuestChats} className={btn(false)}><Upload size={14} />{T(`সাইন ইনের আগের ${num(c.guestChats, 'bn')}টি কথা আনুন`, `Bring ${c.guestChats} chats from before signing in`)}</button>}
      </Row>

      <Row title={T('কথা রাখা ও ফিরিয়ে আনা', 'Keep and restore chats')}
        note={T(`এই ব্রাউজারে ${num(chats, 'bn')}টি কথা, ${num(messages, 'bn')}টি বার্তা। ছবি রাখা হয় না, শুধু তার ফলাফল।`, `${chats} chats, ${messages} messages in this browser. Photos are not kept, only their result.`)}>
        <button type="button" disabled={!chats} onClick={() => { const f = files()[0]; downloadText(f.name, f.text, f.type); }} className={btn(false)}><FileSpreadsheet size={14} />{T('এক্সেলে (CSV)', 'Excel (CSV)')}</button>
        <button type="button" disabled={!chats} onClick={() => { const f = files()[1]; downloadText(f.name, f.text, f.type); }} className={btn(false)}><Download size={14} />{T('ফাইল (JSON)', 'File (JSON)')}</button>
        {canShareFiles() && <button type="button" disabled={!chats} onClick={() => shareFiles(files()).catch(() => {})} className={btn(false)}><Share2 size={14} />{T('শেয়ার / গুগল ড্রাইভে', 'Share / Google Drive')}</button>}
        {canPickFolder() && <button type="button" disabled={!chats} onClick={async () => { try { setFolder(await chooseFolderAndSave(files())); toast('ফোল্ডারে রাখা হয়েছে', 'Saved to the folder'); } catch (e) { if (e?.name !== 'AbortError') fail(); } }} className={btn(false)}><FolderOpen size={14} />{folder ? T('অন্য ফোল্ডার', 'Another folder') : T('ফোল্ডারে রাখুন', 'Save to a folder')}</button>}
        {folder && <button type="button" onClick={async () => { const ok = await saveToRememberedFolder(files(), { ask: true }).catch(() => false); ok ? toast('ফোল্ডারে রাখা হয়েছে', 'Saved to the folder') : fail(); }} className={btn(false)}><FolderOpen size={14} />{T(`"${folder}"-এ এখন রাখুন`, `Save to “${folder}” now`)}</button>}
        <button type="button" onClick={async () => {
          const text = await pickTextFile(); if (text == null) return;
          const r = c.importHistory(text);
          if (r.error) toast('ফাইলটি পড়া যায়নি (চক্রের CSV বা JSON দিন)', 'Could not read that file (use a Chakra CSV or JSON export)');
          else toast(`${num(r.chats, 'bn')}টি নতুন কথা, ${num(r.messages, 'bn')}টি বার্তা যোগ হয়েছে`, `Added ${r.chats} chats, ${r.messages} messages`);
        }} className={btn(false)}><Upload size={14} />{T('ফাইল থেকে ফিরিয়ে আনুন', 'Restore from a file')}</button>
      </Row>
      {folder && (
        <Row title={T('প্রতিটি উত্তরের পর ফোল্ডারে রাখুন', 'Save to the folder after every answer')} note={T(`"${folder}" ফোল্ডারে নিজে থেকেই হালনাগাদ হবে, যতক্ষণ ব্রাউজার অনুমতি রাখে। গুগল ড্রাইভ (কম্পিউটারের) ফোল্ডার বাছলে সেটি ড্রাইভেও যাবে।`, `Kept up to date in “${folder}” while the browser keeps the permission. Pick the Google Drive for desktop folder and it goes to Drive too.`)}>
          <button type="button" aria-pressed={auto} onClick={() => setAutoOn(!auto)} className={btn(auto)}>{auto ? T('চালু', 'On') : T('বন্ধ', 'Off')}</button>
          <button type="button" onClick={async () => { await forgetFolder(); setFolder(null); setAutoOn(false); }} className={btn(false)}>{T('ফোল্ডার ভুলে যান', 'Forget folder')}</button>
        </Row>
      )}
      <Row title={T('সব কথা মুছুন', 'Delete all chats')} note={c.cloud.signedIn ? T('এই ফোন আর ক্লাউড, দুই জায়গা থেকেই মুছে যাবে। আগে এক্সেলে রেখে নিতে পারেন।', 'Removes every chat from this phone and from the cloud. Save to Excel first if you want a copy.') : T('এই ব্রাউজার থেকে সব কথা মুছে যাবে। আগে এক্সেলে রেখে নিতে পারেন।', 'Removes every chat from this browser. Save to Excel first if you want a copy.')}>
        <button type="button" disabled={!chats} onClick={() => { if (window.confirm(s.lang === 'en' ? (c.cloud.signedIn ? 'Delete all chats, the ones in the cloud too?' : 'Delete all chats from this browser?') : c.cloud.signedIn ? 'ক্লাউডেরগুলোসহ সব কথা মুছবেন?' : 'এই ব্রাউজার থেকে সব কথা মুছবেন?')) { c.stopAll(); c.clearHistory().then((ok) => ok && toast('সব কথা মুছে ফেলা হয়েছে', 'All chats deleted')); } }} className="inline-flex items-center gap-1.5 rounded-full bg-red-500/80 px-3.5 py-2 text-[13.5px] font-semibold text-white disabled:opacity-50"><Trash2 size={14} />{T('সব মুছুন', 'Delete all')}</button>
      </Row>
    </div>
  );
}
