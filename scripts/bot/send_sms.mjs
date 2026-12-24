// One test SMS from this computer through the gateway set in .env.local (api/_sms.js has the settings).
//   npm run sms:test -- 01XXXXXXXXX "text"     without a text it sends a short test line
// Set SMS_ALLOW_ONLY in .env.local while testing. The number stays on the command line; it is not written anywhere.
import { smsConfig, smsNumbers, sendSms } from '../../api/_sms.js';

const [to, text = 'Agros পরীক্ষা বার্তা। উত্তর দেওয়ার দরকার নেই।'] = process.argv.slice(2);
const cfg = smsConfig(), n = smsNumbers([to]);
if (!cfg) { console.error('No SMS gateway in .env.local: set SMS_GATE_URL, SMS_GATE_USER and SMS_GATE_PASSWORD (see .env.example).'); process.exit(1); }
if (!n.ok) { console.error(n.why === 'allow_list' ? 'That number is not in SMS_ALLOW_ONLY.' : 'Give one Bangladeshi mobile number.'); process.exit(1); }
const r = await sendSms({ numbers: n.list, text }, cfg);
console.log(r.ok ? `Accepted by the gateway (${cfg.via}). Check the phone for delivery.` : `Refused by the gateway (${cfg.via}): ${r.code}`);
process.exit(r.ok ? 0 : 1);
