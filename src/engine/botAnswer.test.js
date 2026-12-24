import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isQuestion, isTrouble, agentRequest, answerText } from './botAnswer.js';

test('questions and trouble are told apart from plain notes', () => {
  for (const t of ['কাল কি সেচ দেব', 'বৃষ্টি হবে?', 'কখন বোরো লাগাব', 'পাতা হলুদ, কী করব']) assert.ok(isQuestion(t), t);
  for (const t of ['ধন্যবাদ ভাই', 'জমিতে কিছু পোকা দেখলাম']) assert.ok(!isQuestion(t), t);
  assert.ok(isTrouble('পাতা হলুদ, কী করব')); assert.ok(!isTrouble('কাল কি সেচ দেব'));
});

test('the agent gets the report and the question, never a phone number', () => {
  const r = agentRequest({ text: 'আমার নম্বর ০১৭১২৩৪৫৬৭৮, 01712-345678, বৃষ্টি কবে?', report: 'ক', history: [{ who: 'user', text: '+8801712345678' }] });
  assert.doesNotMatch(JSON.stringify(r), /[০-৯\d]{6,}/);
  assert.match(r.message, /বৃষ্টি কবে/);
});

test('a dose, a banned product, an unknown source, English or nothing is not sent', () => {
  const req = agentRequest({ text: 'বৃষ্টি হবে?', report: 'আগামী ৭ দিনে বৃষ্টি ০ মিমি' });
  assert.match(answerText({ reply: 'আগামী ৭ দিনে বৃষ্টির সম্ভাবনা নেই।' }, req), /AI/);
  assert.ok(answerText({ reply: 'আগামী ৭ দিনে বৃষ্টি ০ মিলিমিটার, তাই বৃষ্টির ভরসা করবেন না।' }, req));
  for (const reply of ['', null, 'No rain is expected in the next days at all.', 'প্রতি লিটার পানিতে ২ গ্রাম ম্যানকোজেব স্প্রে করুন।', 'প্রতি শতাংশে ৫০০ গ্রাম ইউরিয়া দিন।', 'একরে পাঁচ কেজি দস্তা দিন।', '10 ml মিশিয়ে দিন।', 'প্যারাকোয়াট ব্যবহার করুন।', 'BRRI বলেছে এখন সেচ দিন।']) assert.equal(answerText({ reply }, req), null, String(reply));
});
