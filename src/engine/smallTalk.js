// The ordinary talk between people that needs no farm data: a greeting, thanks, "how are you", "who are you", goodbye. Chakra
// used to send these to an AI model (5-10 s, and quota) or answer "I do not know this". Pure and tested (smallTalk.test.js).
//
// Only a short line that is nothing but small talk is answered here; anything with a farming word goes on to the real answer.
// The lines hold no numbers and no farm facts, and never claim to be a person. Their voice is recorded once and ships with the
// app (scripts/build/voice_clips.mjs), so they are spoken at once, offline too: after changing a line, run that script.
const both = (bn, en) => ({ bn, en });
// said while an answer is being found; it promises nothing about the answer
export const LOOKING = both('আচ্ছা, দেখে বলছি।', 'Right, let me have a look.');
export const TALK = {
  salam: { rx: /^(?:আস?সালামু?\s*আলাইকুম|সালাম|আসসালামু|assalamu?\s*alaikum|salam)/i, say: [both('ওয়ালাইকুম আসসালাম। বলুন, আজ কী নিয়ে কথা বলব?', 'Wa alaikum assalam. What shall we talk about today?')] },
  hello: { rx: /^(?:হ্যালো|হেলো|হাই|নমস্কার|আদাব|শুভ\s*(?:সকাল|দুপুর|বিকাল|সন্ধ্যা|রাত্রি)|hello|hi|hey|good\s*(?:morning|afternoon|evening))(?=\s|$)/i, say: [both('জি, শুনছি। বলুন, কী জানতে চান?', 'Hello, I am listening. What would you like to know?')] },
  how: { rx: /(?:কেমন আছ(?:েন|ো|িস)?|ভালো আছেন|ভাল আছেন|কেমন চলছে|how are you|how(?:'s| is) it going|kemon acho|kemon achen)/i, say: [both('আমি ভালো আছি, জিজ্ঞেস করলেন বলে ভালো লাগল। আপনি কেমন আছেন? জমির কাজ কেমন চলছে?', 'I am well, thank you for asking. How are you, and how is the work in the field?')] },
  fine: { rx: /^(?:আমি\s*)?(?:ভালো|ভাল|আলহামদুলিল্লাহ|মোটামুটি)(?:\s*(?:আছি|আলহামদুলিল্লাহ))?$|^(?:i am |i'm )?(?:fine|good|well|okay)(?: thanks| thank you)?$/i, say: [both('শুনে ভালো লাগল। আজ কোনো জমির খবর নেব, নাকি অন্য কিছু জানতে চান?', 'Glad to hear it. Shall I check on one of your fields, or is there something else?')] },
  thanks: { rx: /(?:ধন্যবাদ|শুকরিয়া|অনেক উপকার|thank you|thanks|dhonnobad)/i, say: [both('আপনাকেও ধন্যবাদ। আর কিছু লাগলে যখন ইচ্ছা ডাকবেন।', 'You are welcome. Call me whenever you need something.')] },
  bye: { rx: /^(?:আল্লাহ হাফেজ|আল্লাহ হাফিজ|খোদা হাফেজ|বিদায়|আচ্ছা রাখি|রাখি|আসি|bye|goodbye|good night|শুভ রাত্রি)/i, say: [both('আল্লাহ হাফেজ। ভালো থাকবেন, দরকার হলে আবার ডাকবেন।', 'Goodbye, and take care. Call me again when you need me.')], end: true },
  who: { rx: /(?:তুমি কে|আপনি কে|তোমার নাম|আপনার নাম|তুমি কি মানুষ|আপনি কি মানুষ|who are you|your name|are you (?:a )?(?:human|person|robot|real))/i, say: [both('আমি চক্র, আগ্রোসের এআই সহকারী। মানুষ নই, তবে আপনার জমি, আবহাওয়া আর ফসলের তথ্য দেখে সাহায্য করি। যা নিশ্চিত নই, তা কৃষি কর্মকর্তাকে দেখাতে বলি।', 'I am Chakra, the AI helper in Agros. I am not a person, but I look at your fields, the weather and your crop to help you. When I am not sure, I send you to the agriculture officer.')] },
  can: { rx: /(?:কী কী (?:করতে )?পার|কি কি (?:করতে )?পার|কী করতে পার|কীভাবে সাহায্য|কী সাহায্য|what can you do|how can you help|help me with what)/i, say: [both('আপনার যেকোনো জমির নাম বললে তার অবস্থা বলতে পারি। পাতার ছবি দিলে ফসল, সমস্যা আর কী করবেন, তা বলি। পানি, আবহাওয়া, দাম, ঋণ বা সরকারি সহায়তার কথাও জিজ্ঞেস করতে পারেন।', 'Name any of your fields and I will tell you how it is. Send me a leaf photo and I will tell you the crop, the problem and what to do. You can also ask about water, weather, prices, loans or government support.')] },
  sad: { rx: /(?:মন(?:টা)?\s*(?:খুব\s*)?(?:খারাপ|(?:ভালো|ভাল) (?:নেই|নাই|না|লাগছে না))(?=\s|$)|(?:ভালো|ভাল) (?:নেই|নাই)(?=\s|$)|(?:ভালো|ভাল) না$|চিন্তায় আছি|দুশ্চিন্তা|খুব কষ্টে|i am sad|i'm sad|worried|feeling (?:low|bad))/i, say: [both('শুনে খারাপ লাগল। কী হয়েছে, খুলে বলুন। ফসল বা জমির ব্যাপার হলে আমরা একসঙ্গে দেখি।', 'I am sorry to hear that. Tell me what happened. If it is about the crop or the field, let us look at it together.')] },
  praise: { rx: /^(?:খুব ভালো|খুব সুন্দর|দারুণ|চমৎকার|সাবাশ|বাহ|great|very good|well done|nice|excellent)$/i, say: [both('শুনে ভালো লাগল। আর কিছু দেখব?', 'I am glad. Is there anything else to look at?')] },
  sorry: { rx: /^(?:দুঃখিত|সরি|মাফ করবেন|sorry)/i, say: [both('কোনো অসুবিধা নেই। আবার বলুন, আমি শুনছি।', 'No trouble at all. Say it again, I am listening.')] },
};
// a word of farming, money or an order means there is a real question in the line
const REAL = /জমি|ক্ষেত|খেত|মাঠ|ফসল|ধান|গম|আলু|টমেটো|সরিষা|মসুর|পাট|সবজি|বীজ|সার|সেচ|পানি|বৃষ্টি|আবহাওয়া|পোকা|রোগ|দাগ|পাতা|দাম|বাজার|বেচ|বিক্রি|ঋণ|ট্রাক|হিমাগার|ছবি|অফিস|কর্মকর্তা|কৃষক|অনুরোধ|সাপ|বিষ|আগুন|\b(?:fields?|crops?|rice|wheat|potato|tomato|mustard|seeds?|fertili[sz]er|irrigat\w*|water|rain|weather|pests?|disease|leaf|prices?|market|sell|loan|truck|photo|officer|farmers?|requests?|snake|poison|fire)\b/i;

/** { kind, bn, en, end } for a line that is only small talk, else null. */
export function smallTalk(text) {
  const t = String(text ?? '').normalize('NFC').replace(/[।?!.,…'"]+/g, (m) => (m === "'" ? m : ' ')).replace(/\s+/g, ' ').trim();
  if (!t || t.split(' ').length > 9 || (REAL.test(t) && !/(?:করতে|সাহায্য|help|can you)/i.test(t))) return null;
  const found = Object.entries(TALK).filter(([, k]) => k.rx.test(t)).map(([kind]) => kind);
  if (!found.length) return null;
  // "salam, how are you?": the question is the one to answer
  const kind = ['sad', 'who', 'can', 'how', 'thanks', 'bye', 'fine', 'praise', 'sorry', 'salam', 'hello'].find((k) => found.includes(k));
  if (REAL.test(t) && kind !== 'can') return null;
  return { kind, ...TALK[kind].say[0], end: !!TALK[kind].end };
}
