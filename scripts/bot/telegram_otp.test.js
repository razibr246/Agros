import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handle, otpFor } from './telegram_bot.mjs';

const now = Date.parse('2026-12-24T06:00:00Z'), ID = 'a'.repeat(22);
const ctx = () => ({ state: { subs: {} }, farmers: [{ farmerId: 'F1', phone: '01811223344', name: 'হালিম' }], now, today: now });
const chat = { id: 7, type: 'private' };
const contact = (over = {}) => ({ chat, from: { id: 70 }, contact: { user_id: 70, phone_number: '+8801811223344', ...over } });

test('the link asks for the person’s own contact, and that contact is for the code only', () => {
  const c = ctx();
  assert.equal(handle({ chat, from: { id: 70 }, text: `/start otp_l${ID}` }, c)[0].reply_markup.keyboard[0][0].request_contact, true);
  assert.equal(handle(contact({ user_id: 71 }), c)[0].otp, undefined, 'someone else’s contact card is refused');
  const [r] = handle(contact(), c);
  assert.deepEqual(r.otp, { where: 'l', id: ID, phone: '+8801811223344' });
  assert.deepEqual(c.state, { subs: {}, otp: {} }, 'nobody is subscribed to reports by it');
  assert.equal(handle(contact(), c)[0].otp, undefined, 'the next contact is an ordinary one');
});

test('an old link gives nothing; a strange start word is not a code link', () => {
  const c = ctx();
  handle({ chat, from: { id: 70 }, text: `/start otp_s${ID}` }, c);
  assert.equal(handle(contact(), { ...c, now: now + 6 * 60e3 })[0].otp, undefined);
  handle({ chat, from: { id: 70 }, text: '/start otp_x' }, c);
  assert.deepEqual(c.state.otp, {});
});

test('the bot asks only its own two servers, and says a code only when the server gives one', async () => {
  const seen = [], env = { AGROS_N8N_BOT_SECRET: 's' };
  const say = (body) => async (url, o) => { seen.push([url, o.headers['x-agros-n8n-secret']]); return { ok: true, json: async () => body }; };
  assert.match(await otpFor({ where: 'l', id: ID, phone: '1' }, { env, fetchFn: say({ ok: true, code: '482913' }) }), /482913/);
  assert.match(await otpFor({ where: 's', id: ID, phone: '1' }, { env, fetchFn: say({ ok: false, why: 'phone' }) }), /এক নয়/);
  assert.deepEqual(seen, [['http://localhost:5173/api/accounts', 's'], ['https://agroscongress.vercel.app/api/accounts', 's']]);
  assert.doesNotMatch(await otpFor({ where: 'l', id: ID, phone: '1' }, { env, fetchFn: say({ ok: true, code: '<b>' }) }), /<b>/);
});
