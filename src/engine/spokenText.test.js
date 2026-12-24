import test from 'node:test';
import assert from 'node:assert/strict';
import { sayNumbers, sentenceLines } from './spokenText.js';

test('dates, helpline, mobile numbers, "per" and money ranges are written as they are said', () => {
  const bn = (a, b) => assert.equal(sayNumbers(a, 'bn'), b);
  bn('২৪/১২/২০২৬ তারিখে', '২৪ ডিসেম্বর ২০২৬ তারিখে');
  bn('2026-12-05', '5 ডিসেম্বর 2026');
  bn('ফোন করুন: ১৬১২৩।', 'ফোন করুন: এক ছয় এক দুই তিন।');
  bn('01712-345678', 'শূন্য এক সাত এক দুই তিন চার পাঁচ ছয় সাত আট');
  bn('দাম ৳১,২০০/মণ, ফলন ৫.২ টন/হেক্টর।', 'দাম ১,২০০ টাকা প্রতি মণ, ফলন ৫.২ টন প্রতি হেক্টর।');
  bn('৳৫০০–৬০০।', '৫০০ থেকে ৬০০ টাকা।');
  assert.equal(sayNumbers('Call 16123. ৳1,200/maund on 24/12/2026, 5 t/ha', 'en'), 'Call one six one two three. 1,200 taka per maund on 24 December 2026, 5 t per ha');
});

test('what the voice already says properly, and what only looks like a date or a phone number, is left alone', () => {
  for (const t of ['বৃষ্টির সম্ভাবনা ৮০%, প্রায় ১২ mm।', '৪–৬ দিন পর ২.৫ kg বীজ', '১৬,১২৩ টাকা', '১৬১২৩৪ জন', '৪৫/১৩/২০২৬', '১/২ ভাগ', 'র‍্যাপিড'])
    assert.equal(sayNumbers(t, 'bn'), t);
});

test('a list is spoken with a stop after each line, without its bullets, emoji or web address', () => {
  assert.equal(sentenceLines('আজকের কাজ:\n- জমির পানি দেখুন\n- অফিসে জানান', 'bn'), 'আজকের কাজ: জমির পানি দেখুন। অফিসে জানান।');
  assert.equal(sentenceLines('One line only', 'en'), 'One line only');
  assert.equal(sayNumbers('ভালো আছে ✅ দেখুন https://agros.app/x', 'bn'), 'ভালো আছে দেখুন ওয়েব ঠিকানাটি লেখায় আছে');
});
