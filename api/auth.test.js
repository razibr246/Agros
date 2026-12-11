import { test } from 'node:test';
import assert from 'node:assert/strict';
import handler, { _resetAuthMemory, isValidBdPhone, isValidBdNid, maskPhone, maskNid } from './auth.js';

function mockRes() {
  const headers = {};
  let statusCode = 200;
  let body = null;
  return {
    setHeader(k, v) { headers[k] = v; },
    status(code) { statusCode = code; return this; },
    json(data) { body = data; return this; },
    get statusCode() { return statusCode; },
    get headers() { return headers; },
    get body() { return body; },
  };
}

test('BD phone/NID normalization and masking protect raw PII', () => {
  assert.equal(isValidBdPhone('০১৭১২-৩৪৫৬৭৮'), '01712345678');
  assert.equal(isValidBdPhone('+8801819332211'), '01819332211');
  assert.equal(maskPhone('01712345678'), '017••••5678');
  assert.equal(isValidBdNid('1234567890'), '1234567890');
  assert.equal(maskNid('1234567890'), 'NID …7890');
});

test('api/auth activates farmer/buyer/driver immediately and prevents duplicate NID/phone', async () => {
  _resetAuthMemory();
  const res1 = mockRes();
  await handler({
    method: 'POST',
    headers: {},
    body: {
      action: 'register',
      role: 'buyer',
      name: 'Nadia Rahman',
      phone: '01711004422',
      nid: '1990123456789',
      password: 'agros-password-2026',
      payoutProvider: 'bkash',
      payoutAccount: '01711004422',
      division: 'Dhaka',
      district: 'Dhaka',
      upazila: 'Dhamrai',
      consent: true,
    },
  }, res1);
  assert.equal(res1.statusCode, 201);
  assert.equal(res1.body.needsAdminApproval, false);
  assert.ok(res1.body.token);
  assert.equal(res1.body.user.phoneMasked, '017••••4422');
  assert.equal(res1.body.user.nidMasked, 'NID …6789');

  const resDup = mockRes();
  await handler({
    method: 'POST',
    headers: {},
    body: {
      action: 'register',
      role: 'farmer',
      name: 'Duplicate',
      phone: '01711004422',
      nid: '1990123456789',
      password: 'agros-password-2026',
      consent: true,
    },
  }, resDup);
  assert.equal(resDup.statusCode, 409);
});

test('api/auth holds bank/coop/storage accounts in PENDING_REVIEW until admin approval', async () => {
  _resetAuthMemory();
  const reg = mockRes();
  await handler({
    method: 'POST',
    headers: {},
    body: {
      action: 'register',
      role: 'bank',
      name: 'UCB Agri Desk',
      organization: 'UCB Bank PLC',
      phone: '01819332211',
      nid: '19881234567890123',
      password: 'bank-secure-password',
      payoutProvider: 'ucb_agri',
      payoutAccount: '110022334455',
      consent: true,
    },
  }, reg);
  assert.equal(reg.statusCode, 201);
  assert.equal(reg.body.needsAdminApproval, true);
  assert.equal(reg.body.user.status, 'PENDING_REVIEW');
  assert.equal(reg.body.token, undefined);

  const loginPending = mockRes();
  await handler({
    method: 'POST',
    headers: {},
    body: { action: 'login', identifier: reg.body.user.id, password: 'bank-secure-password' },
  }, loginPending);
  assert.equal(loginPending.statusCode, 403);

  const approve = mockRes();
  await handler({
    method: 'POST',
    headers: {},
    body: { action: 'approve', userId: reg.body.user.id },
  }, approve);
  assert.equal(approve.statusCode, 200);
  assert.equal(approve.body.user.status, 'ACTIVE');

  const loginOk = mockRes();
  await handler({
    method: 'POST',
    headers: {},
    body: { action: 'login', identifier: '01819332211', password: 'bank-secure-password' },
  }, loginOk);
  assert.equal(loginOk.statusCode, 200);
  assert.ok(loginOk.body.token);
});
