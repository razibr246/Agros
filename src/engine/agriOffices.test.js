import test from 'node:test';
import assert from 'node:assert/strict';
import { parseDaeOfficers, phoneOf, km, nearestOffices, findOffices, officeOf, officesData, directionsUrl } from './agriOffices.js';

// The card layout of a DAE upazila officers page (structure copied from the portal; names and numbers made up).
const card = (name, title, phone, mobile, email) => `<div class="widget employee-content-widget"> <div class="list-card-body">
<div class="right-section"> <table> <tbody> <tr> <td>নাম</td> <td>${name}</td> </tr>
<tr> <td>পদবি</td> <td> <rt-renderer encoded-content="x">${title}</rt-renderer> </td> </tr>
<tr> <td>অফিস</td> <td>উপজেলা কৃষি অফিসারের কার্যালয় নমুনা</td> </tr>
<tr> <td>ইমেইল</td> <td>${email.replace('@', '<wbr>@')}</td> </tr> </tbody> </table> </div>
<div class="right-section"> <table> <tbody> <tr> <td>ফোন (অফিস)</td> <td>${phone}</td> </tr>
<tr> <td>ইন্টারকম</td> <td></td> </tr> <tr> <td>মোবাইল</td> <td>${mobile}</td> </tr> </tbody> </table></div></div></div>`;

test('the head officer is read from the page; deputies and field staff are skipped', () => {
  const html = `<html>${card('ক খ', 'অতিরিক্ত কৃষি অফিসার', '০২১১১১১১১১', '০১৭১১১১১১১১', 'a@gmail.com')}
    ${card('নমুনা কর্মকর্তা', 'উপজেলা কৃষি অফিসার', '০২৯৯৬৬৩০০৬৪', '০১৭০০০০০০০০', 'uao.sample@dae.gov.bd')}
    ${card('গ ঘ', 'উপসহকারী কৃষি কর্মকর্তা', '', '০১৮২২২২২২২২', 'b@gmail.com')}</html>`;
  const r = parseDaeOfficers(html);
  assert.equal(r.staff, 3);
  assert.deepEqual(r.head, { name: 'নমুনা কর্মকর্তা', title: 'উপজেলা কৃষি অফিসার', office: 'উপজেলা কৃষি অফিসারের কার্যালয় নমুনা',
    officePhone: '02996630064', mobile: '01700000000', email: 'uao.sample@dae.gov.bd' });
});

test('an email that is not a .gov.bd address is never kept; no cards means null', () => {
  const r = parseDaeOfficers(card('x', 'উপজেলা কৃষি অফিসার', '', '', 'someone@gmail.com'));
  assert.equal(r.head.email, null);
  assert.equal(r.head.officePhone, null);
  assert.equal(parseDaeOfficers('<html>কোনো তথ্য পাওয়া যায়নি</html>'), null);
  assert.equal(parseDaeOfficers(card('x', 'অতিরিক্ত কৃষি অফিসার', '', '', '')).head, null);
});

test('phone numbers: Bangla digits, +880, mobile vs land line, junk refused', () => {
  assert.deepEqual(phoneOf('০১৭০০-০০০০০০'), { kind: 'mobile', number: '01700000000' });
  assert.deepEqual(phoneOf('+8801812345678'), { kind: 'mobile', number: '01812345678' });
  assert.deepEqual(phoneOf('02-9966300'), { kind: 'land', number: '029966300' });
  assert.equal(phoneOf('12345'), null);
  assert.equal(phoneOf(''), null);
});

test('distance is great-circle and nearest offices come in order', () => {
  // Dhaka (Zero Point) to Rajshahi city is about 195 km in a straight line
  const d = km([23.7275, 90.4108], [24.3745, 88.6042]);
  assert.ok(d > 190 && d < 200, `got ${d}`);
  const data = { offices: [{ id: 'a', at: [24, 90] }, { id: 'b', at: [23, 90] }, { id: 'c', at: [23.5, 90] }] };
  assert.deepEqual(nearestOffices([23.1, 90], 2, data).map((o) => o.id), ['b', 'c']);
});

test('every office in the data has a place; contacts come only with their source page', () => {
  const { offices, provenance } = officesData();
  assert.ok(offices.length >= 495, `${offices.length} offices`);
  assert.ok(provenance.retrieved);
  for (const o of offices) {
    assert.ok(Array.isArray(o.at) && o.at[0] > 20 && o.at[0] < 27 && o.at[1] > 88 && o.at[1] < 93, o.id);
    if (o.officer || o.officePhone) assert.match(o.source, /^https:\/\/dae\.[a-z0-9.-]+\.gov\.bd\/pages\/officers$/, o.id);
    if (o.officer?.email) assert.match(o.officer.email, /\.gov\.bd$/);
    if (o.officer?.mobile) assert.match(o.officer.mobile, /^01[3-9]\d{8}$/);
  }
  assert.ok(offices.filter((o) => o.officer?.name).length >= 250, 'most offices should have their officer');
});

test('search finds an upazila by Bangla or English name, and by district', () => {
  assert.ok(findOffices('ধামরাই').some((o) => o.name.en === 'Dhamrai'));
  assert.equal(findOffices('dham')[0].name.en, 'Dhamrai');
  assert.ok(findOffices('Rajshahi').length >= 9);
  assert.deepEqual(findOffices('x'), []);
  assert.ok(officeOf(findOffices('Godagari')[0].id));
  assert.match(directionsUrl([24.4, 88.3]), /destination=24\.4,88\.3$/);
});
