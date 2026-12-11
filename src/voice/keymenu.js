// The phone keypad menu for the farmer's field assistant (browser phone mode, and the same keys on the phone line).
// Each key asks the assistant what a farmer would say, so a key and the spoken question get the same answer.
import { respond } from './brain.js';
import { smsParts, smsSplit } from '../engine/text.js';

export const IVR_SHORTCODE = '16123';
export const BRIDGE_CHANNELS = ['voice', 'ivr_16123', 'sms'];

export const KEY_MENU = {
  1: { bn: 'কী লাগাব', en: 'What to plant', ask: { bn: 'এই রবিতে কী লাগাব?', en: 'What should I plant this Rabi?' } },
  2: { bn: 'আজ সেচ', en: 'Water today', ask: { bn: 'আজ সেচ লাগবে?', en: 'Do I need to water today?' } },
  3: { bn: 'ফসল তোলা', en: 'Harvest', ask: { bn: 'ফসল কবে উঠবে, কত মণ হবে?', en: 'When is my harvest and how many maund?' } },
  4: { bn: 'সমস্যা জানানো', en: 'Report a problem', ask: { bn: 'সমস্যা জানাতে চাই', en: 'I want to report a problem' } },
  5: { bn: 'কৃষি অফিসার', en: 'Agriculture officer', ask: { bn: 'কৃষি অফিসারের সঙ্গে কথা বলতে চাই', en: 'I want to talk to the agriculture officer' } },
  6: { bn: 'তথ্য কোথা থেকে', en: 'Where data comes from', ask: { bn: 'এই তথ্য কোথা থেকে এল?', en: 'Where does this data come from?' } },
  7: { bn: 'আবহাওয়া', en: 'Weather', ask: { bn: 'আবহাওয়া কেমন?', en: 'How is the weather?' } },
  8: { bn: 'দাম ও বিক্রি', en: 'Prices', ask: { bn: 'সবাই একসঙ্গে লাগালে দাম পড়বে?', en: 'Will prices fall if everyone plants together?' } },
  9: { bn: 'পরের ফসল', en: 'Next crop', ask: { bn: 'এরপর কোন ফসল করব?', en: 'What comes after this crop?' } },
  0: { bn: 'আবার শুনুন', en: 'Hear again', ask: { bn: 'আবার বলুন', en: 'Say that again' } },
  '*': { bn: 'থামান', en: 'Stop', ask: { bn: 'থামুন', en: 'Goodbye' } },
  '#': { bn: 'মেনু', en: 'Menu', ask: { bn: 'মেনু', en: 'Menu' } },
};

export function mapDtmfKey(key, confirmState = false, lang = 'bn') {
  const k = String(key ?? '').trim();
  if (confirmState && (k === '1' || k === '2')) {
    return k === '1'
      ? { key: '1', action: 'confirm_yes', label: lang === 'bn' ? 'হ্যাঁ' : 'Yes', ask: lang === 'bn' ? 'হ্যাঁ' : 'yes' }
      : { key: '2', action: 'confirm_no', label: lang === 'bn' ? 'না' : 'No', ask: lang === 'bn' ? 'না' : 'no' };
  }
  const entry = Object.hasOwn(KEY_MENU, k) ? KEY_MENU[k] : null;
  if (!entry) return null;
  return { key: k, action: `dtmf_${k}`, label: entry[lang] ?? entry.bn, ask: entry.ask[lang] ?? entry.ask.bn };
}

export function buildIvrPrompt(lang = 'bn') {
  const order = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '*', '#'];
  const items = order.map((k) => `${k}: ${KEY_MENU[k][lang] ?? KEY_MENU[k].bn}`);
  return lang === 'bn'
    ? `[নমুনা IVR ১৬১২৩] কৃষি কল সেন্টার মেনু — ${items.join(', ')}।`
    : `[SIMULATED IVR 16123] Krishi Call Centre menu — ${items.join(', ')}.`;
}

// SMS & IVR 16123 parity bridge: executes the exact same voice brain turn and formats channel output,
// transparently marked SIMULATED since this runs locally without live telco/SMPPs gateway.
export function simulateBridgeTurn({ key = null, text = '', snap, session, channel = 'ivr_16123', lang = null } = {}) {
  const activeLang = lang ?? session?.lang ?? 'bn';
  const confirmState = !!(session?.state && String(session.state.kind || '').startsWith('confirm'));
  const mapped = key != null ? mapDtmfKey(key, confirmState, activeLang) : null;
  const query = mapped ? mapped.ask : String(text ?? '').trim();
  const out = respond(query, snap, session);
  const ch = BRIDGE_CHANNELS.includes(channel) ? channel : 'ivr_16123';
  const sms = ch === 'sms' ? { parts: smsSplit(out.say), meta: smsParts(out.say) } : null;
  return {
    ...out,
    channel: ch,
    shortcode: IVR_SHORTCODE,
    dtmfKey: mapped?.key ?? null,
    simulated: true,
    provenance: 'SIMULATED',
    sms,
    ivrMenu: ch === 'ivr_16123' ? buildIvrPrompt(session?.lang ?? activeLang) : null,
  };
}
