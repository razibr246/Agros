// Trip messages between the customer (farmer or buyer) and the truck driver, like a ride app's chat: quick messages for
// the usual moments (where are you, I'm at the gate, stuck in traffic), short typed notes, and read marks. Pure and
// tested (tripTalk.test.js); the panel is components/truck/TripTalk.jsx, the transport supply/trackBus.js.
// Rules:
//   TT1_CODE  a message that contains the trip's six-digit delivery code is refused: the code is said face to face at
//             the drop, never sent ahead (anyone holding it could end the trip and release the money).
//   TT2_OPEN  messages open once a driver has the trip and close 24 hours after it ends.
//   TT3_SIZE  1–280 characters; a quick message is sent by its id, so it shows in the reader's own language.
//   TT4_WHO   only the trip's customer and driver write in it.
import { sha256Hex } from './ledgers.js';

export const MAX_CHARS = 280;
export const AFTER_END_H = 24;
const OPEN = new Set(['countered', 'accepted', 'paid', 'at_pickup', 'loaded', 'on_road']);

export const QUICK = {
  customer: [
    { id: 'where', bn: 'আপনি এখন কোথায়?', en: 'Where are you now?' },
    { id: 'ready', bn: 'মাল বস্তায় ভরে তৈরি আছে।', en: 'The crop is bagged and ready.' },
    { id: 'gate', bn: 'বাড়ির পূর্ব পাশের রাস্তা দিয়ে আসুন।', en: 'Come by the road on the east side of the house.' },
    { id: 'wait', bn: 'আমি ১৫ মিনিটের মধ্যে আসছি, একটু অপেক্ষা করুন।', en: 'I am coming in 15 minutes, please wait.' },
    { id: 'receiver', bn: 'নামানোর জায়গায় লোক আছে, কোড তাঁর কাছে।', en: 'Someone is at the drop; they have the code.' },
  ],
  driver: [
    { id: 'coming', bn: 'রওনা দিয়েছি, আসছি।', en: 'I have set off, on my way.' },
    { id: 'at_pickup', bn: 'তোলার জায়গায় পৌঁছেছি।', en: 'I am at the pickup.' },
    { id: 'traffic', bn: 'যানজটে আছি, ৩০ মিনিট দেরি হবে।', en: 'Stuck in traffic, about 30 minutes late.' },
    { id: 'ferry', bn: 'ফেরিঘাটে লাইনে আছি।', en: 'Waiting in the ferry queue.' },
    { id: 'near', bn: '১০ মিনিটের মধ্যে পৌঁছাব।', en: 'Arriving in about 10 minutes.' },
    { id: 'arrived', bn: 'পৌঁছে গেছি — মাল দেখে কোড বলুন।', en: 'I have arrived — check the crop, then tell me the code.' },
  ],
};
export const quickById = (id) => [...QUICK.customer, ...QUICK.driver].find((q) => q.id === id) ?? null;

// The sample drivers answer some quick messages by themselves (simulated; the page says so).
export const SAMPLE_REPLY = { where: 'coming', ready: 'coming', gate: 'coming', wait: 'near', receiver: 'arrived' };

export function talkOpen(b, now) {
  if (!b?.driverId) return false;
  if (OPEN.has(b.state)) return true;
  const end = b.log?.findLast?.((x) => x.to === 'delivered' || x.to === 'cancelled')?.at ?? b.deliveredAt;
  return (b.state === 'delivered' || b.state === 'cancelled') && end != null && Date.parse(now) - Date.parse(end) < AFTER_END_H * 3600e3;
}

// A new message, or an error naming the rule it breaks.
export function makeMessage(b, { from, byId, text, quick, at, id }) {
  if (from !== 'customer' && from !== 'driver') throw new Error('TT4_WHO: only the customer or the driver');
  if ((from === 'customer' && byId !== b.customer?.id) || (from === 'driver' && byId !== b.driverId)) throw new Error('TT4_WHO: not on this trip');
  if (!talkOpen(b, at)) throw new Error('TT2_OPEN: messages are closed for this trip');
  if (quick) {
    if (!QUICK[from].some((q) => q.id === quick)) throw new Error('TT3_SIZE: unknown quick message');
    return { id: id ?? `${at}-${from}`, from, quick, at };
  }
  const t = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (!t || t.length > MAX_CHARS) throw new Error(`TT3_SIZE: 1–${MAX_CHARS} characters`);
  for (const m of t.matchAll(/(?<!\d)\d(?:[\s-]?\d){5}(?!\d)/g)) {
    if (sha256Hex(m[0].replace(/\D/g, '')) === b.codeHash) throw new Error('TT1_CODE: never send the delivery code; say it at the drop');
  }
  return { id: id ?? `${at}-${from}`, from, text: t, at };
}

// Merge messages from storage and the channel: one copy each, in time order.
export function mergeMessages(a, b) {
  const byId = new Map([...(a ?? []), ...(b ?? [])].map((m) => [m.id, m]));
  return [...byId.values()].sort((x, y) => String(x.at).localeCompare(String(y.at)) || String(x.id).localeCompare(String(y.id)));
}

// Messages for `me` written by the other side after `readAt`.
export const unread = (msgs, me, readAt) => (msgs ?? []).filter((m) => m.from !== me && (!readAt || m.at > readAt)).length;

// Turn-by-turn directions in the phone's map app, to the next stop of the trip (pickup until loaded, then the drop).
export function directionsUrl(b) {
  const to = ['paid', 'at_pickup', 'accepted', 'countered'].includes(b.state) ? b.from?.loc : b.to?.loc;
  if (!to) return null;
  return `https://www.google.com/maps/dir/?api=1&destination=${to[0].toFixed(5)},${to[1].toFixed(5)}&travelmode=driving`;
}
