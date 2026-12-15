import test from 'node:test';
import assert from 'node:assert/strict';
import {
  jcs, b58encode, b58decode, multikeyOf, rawFromMultikey, keyFromDidKey, seedFromSecretMultikey, importPrivateSeed, publicRawOf,
  bytesToHex, signDocument, verifyDocument, issuerFromSeed, newIssuerSeed, issueReceipt, verifyReceipt, receiptBody,
  emptyBits, setBit, getBit, encodeBits, decodeBits, statusEntry, statusListCredential, packReceipt, unpackReceipt, shortCode,
  didWebDocument, STATUS_BITS,
} from './receipts.js';

// W3C Data Integrity EdDSA Cryptosuites v1.0, Appendix B.3 "Representation: eddsa-jcs-2022" (Examples 29–39)
const PUB = 'z6MkrJVnaZkeFzdQyMZu1cgjg7k1pZZ6pvBQ7XJPt4swbTQ2';
const SECRET = 'z3u2en7t5LR2WtQH5PfFqMqwVHBeXouLzo6haApm8XHqvjxq';
const VM = `did:key:${PUB}#${PUB}`;
const CTX = ['https://www.w3.org/ns/credentials/v2', 'https://www.w3.org/ns/credentials/examples/v2'];
const UNSIGNED = {
  '@context': CTX, id: 'urn:uuid:58172aac-d8ba-11ed-83dd-0b3aef56cc33', type: ['VerifiableCredential', 'AlumniCredential'],
  name: 'Alumni Credential', description: 'A minimum viable example of an Alumni Credential.', issuer: 'https://vc.example/issuers/5678',
  validFrom: '2023-01-01T00:00:00Z', credentialSubject: { id: 'did:example:abcdefgh', alumniOf: 'The School of Examples' },
};
const SPEC_SIG = 'z2HnFSSPPBzR36zdDgK8PbEHeXbR56YF24jwMpt3R1eHXQzJDMWS93FCzpvJpwTWd3GAVFuUfjoJdcnTMuVor51aX';
const sha = async (s) => bytesToHex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))));

test('JCS matches the spec: canonical credential and its hash (Examples 31, 32, 34, 35)', async () => {
  const canon = jcs(UNSIGNED);
  assert.equal(canon, '{"@context":["https://www.w3.org/ns/credentials/v2","https://www.w3.org/ns/credentials/examples/v2"],"credentialSubject":{"alumniOf":"The School of Examples","id":"did:example:abcdefgh"},"description":"A minimum viable example of an Alumni Credential.","id":"urn:uuid:58172aac-d8ba-11ed-83dd-0b3aef56cc33","issuer":"https://vc.example/issuers/5678","name":"Alumni Credential","type":["VerifiableCredential","AlumniCredential"],"validFrom":"2023-01-01T00:00:00Z"}');
  assert.equal(await sha(canon), '59b7cb6251b8991add1ce0bc83107e3db9dbbab5bd2c28f687db1a03abc92f19');
  const opts = { type: 'DataIntegrityProof', cryptosuite: 'eddsa-jcs-2022', created: '2023-02-24T23:36:38Z', verificationMethod: VM, proofPurpose: 'assertionMethod', '@context': CTX };
  assert.equal(await sha(jcs(opts)), '66ab154f5c2890a140cb8388a22a160454f80575f6eae09e5a097cabe539a1db');
});

test('JCS: RFC 8785 number and string forms, key order by UTF-16 units, refuses non-finite numbers', () => {
  assert.equal(jcs({ b: 1e21, a: [0.1, -0, 1e-7, 100] }), '{"a":[0.1,0,1e-7,100],"b":1e+21}');
  assert.equal(jcs({ '€': 1, '\r': 2, '১': 3, a: 4 }), '{"\\r":2,"a":4,"১":3,"€":1}');
  assert.equal(jcs('ধান "১০"\n'), '"ধান \\"১০\\"\\n"');
  assert.throws(() => jcs({ x: NaN }));
});

test('base58btc and multikey round-trip; the spec key decodes; wrong prefixes are refused', async () => {
  for (const b of [new Uint8Array([0, 0, 1, 2, 255]), new Uint8Array(32).fill(7), new Uint8Array([])]) assert.deepEqual(b58decode(b58encode(b)), b);
  const raw = rawFromMultikey(PUB);
  assert.equal(multikeyOf(raw), PUB);
  const pk = await importPrivateSeed(seedFromSecretMultikey(SECRET));
  assert.equal(multikeyOf(await publicRawOf(pk)), PUB, 'the secret key belongs to the public key');
  assert.throws(() => rawFromMultikey(SECRET), /not an Ed25519 multikey/);
  assert.deepEqual(keyFromDidKey(VM), raw);
  assert.throws(() => keyFromDidKey(`did:key:${PUB}#z6Mkother`));
});

test('signing reproduces the spec signature byte for byte, and it verifies (Examples 38, 39)', async () => {
  const issuer = { verificationMethod: VM, privateKey: await importPrivateSeed(seedFromSecretMultikey(SECRET)) };
  const signed = await signDocument(UNSIGNED, issuer, { created: '2023-02-24T23:36:38Z' });
  assert.equal(signed.proof.proofValue, SPEC_SIG);
  assert.deepEqual(Object.keys(signed.proof).sort(), ['@context', 'created', 'cryptosuite', 'proofPurpose', 'proofValue', 'type', 'verificationMethod']);
  assert.equal(await verifyDocument(signed), true);
});

test('any change to a signed document, its proof options or its key fails verification', async () => {
  const issuer = { verificationMethod: VM, privateKey: await importPrivateSeed(seedFromSecretMultikey(SECRET)) };
  const signed = await signDocument(UNSIGNED, issuer, { created: '2023-02-24T23:36:38Z' });
  const bad = [
    { ...signed, name: 'Alumni Credential!' },
    { ...signed, credentialSubject: { ...signed.credentialSubject, alumniOf: 'Elsewhere' } },
    { ...signed, proof: { ...signed.proof, created: '2023-02-24T23:36:39Z' } },
    { ...signed, proof: { ...signed.proof, proofPurpose: 'authentication' } },
    { ...signed, proof: { ...signed.proof, cryptosuite: 'eddsa-rdfc-2022' } },
    { ...signed, proof: { ...signed.proof, proofValue: `${SPEC_SIG.slice(0, -1)}Y` } },
    { ...signed, '@context': [CTX[1], CTX[0]] },
    { ...signed, proof: undefined },
  ];
  for (const b of bad) assert.equal(await verifyDocument(b), false);
  const other = await issuerFromSeed(await newIssuerSeed());
  assert.equal(await verifyDocument({ ...signed, proof: { ...signed.proof, verificationMethod: other.verificationMethod } }), false);
});

test('an advice receipt: signed text, recipient count but no names, verifies as authentic', async () => {
  const issuer = await issuerFromSeed(await newIssuerSeed());
  const adv = { id: 'A-REQ7-1', text: 'আগামী তিন দিন ভারী বৃষ্টি; এখন ইউরিয়া দেবেন না।', to: ['F1', 'F2', 'F3'], at: '2026-12-14', request: 'REQ7' };
  const body = receiptBody(adv, { office: { bn: 'ধামরাই উপজেলা কৃষি অফিস', en: 'Dhamrai upazila agriculture office' }, upazila: 'dhamrai', rules: [{ id: 'R_RAIN_UREA', version: 2 }] });
  assert.equal(body.credentialSubject.recipients, 3);
  assert.ok(!JSON.stringify(body).includes('F1'), 'no farmer ids in a receipt');
  const cred = await issueReceipt(adv, issuer, { office: body.credentialSubject.office, upazila: 'dhamrai', rules: [{ id: 'R_RAIN_UREA', version: 2 }] });
  const T = { trustedIssuers: new Set([issuer.did]) };
  const v = await verifyReceipt(cred, T);
  assert.equal(v.status, 'authentic');
  assert.equal(v.statusChecked, false, 'no recall-list entry: recall not checked');
  assert.equal(v.cred.credentialSubject.text, adv.text);
  assert.equal((await verifyReceipt({ ...cred, credentialSubject: { ...cred.credentialSubject, text: 'এখন ইউরিয়া দিন।' } }, T)).status, 'invalid');
  assert.equal((await verifyReceipt(cred, { ...T, recalledRules: new Set(['R_RAIN_UREA@2']) })).status, 'recalled');
  assert.equal((await verifyReceipt(cred, { ...T, recalledRules: new Set(['R_RAIN_UREA@1']) })).status, 'authentic', 'another version is not this one');
  assert.equal((await verifyReceipt({ hello: 1 }, T)).status, 'invalid');
  assert.equal((await verifyReceipt(null)).status, 'invalid');
});

test('status list: bits, encoding, a signed list, and recall through it', async () => {
  const bits = emptyBits();
  assert.equal(bits.length * 8, STATUS_BITS);
  setBit(bits, 0); setBit(bits, 9); setBit(bits, STATUS_BITS - 1);
  assert.equal(bits[0], 0x80); assert.equal(bits[1], 0x40);
  const back = await decodeBits(await encodeBits(bits));
  assert.deepEqual([getBit(back, 0), getBit(back, 1), getBit(back, 9), getBit(back, STATUS_BITS - 1)], [true, false, true, true]);

  const issuer = await issuerFromSeed(await newIssuerSeed());
  const url = 'https://agros.example/api/receipts/status/1';
  const adv = { id: 'ADV-9', text: 'test', to: [], at: '2026-12-14' };
  const cred = await issueReceipt(adv, issuer, { office: { bn: 'x', en: 'x' }, status: statusEntry(url, 9) });
  const lists = { [url]: await statusListCredential(url, emptyBits(), issuer) };
  const trustedIssuers = new Set([issuer.did]);
  const fetchStatus = async (u) => lists[u] ?? null;
  assert.equal((await verifyReceipt(cred, { fetchStatus, trustedIssuers })).status, 'authentic');
  lists[url] = await statusListCredential(url, setBit(emptyBits(), 9), issuer);
  assert.equal((await verifyReceipt(cred, { fetchStatus, trustedIssuers })).status, 'recalled');
  // a list signed by someone else is not believed, either way
  const mallory = await issuerFromSeed(await newIssuerSeed());
  lists[url] = await statusListCredential(url, emptyBits(), mallory);
  assert.equal((await verifyReceipt(cred, { fetchStatus, trustedIssuers })).status, 'invalid');
  // an unreachable list does not make a receipt look recalled, and the result says the status was not checked
  const off = await verifyReceipt(cred, { fetchStatus: async () => null, trustedIssuers });
  assert.equal(off.status, 'authentic'); assert.equal(off.statusChecked, false);
});

test('a did:web issuer verifies through its published document', async () => {
  const issuer = await issuerFromSeed(await newIssuerSeed(), { webHost: 'agros.example' });
  const doc = didWebDocument('agros.example', issuer.publicKeyMultibase);
  const resolveKey = (vm) => rawFromMultikey(doc.verificationMethod.find((m) => m.id === vm).publicKeyMultibase);
  const cred = await issueReceipt({ id: 'W1', text: 'ok', to: [1], at: '2026-12-14' }, issuer, { office: { bn: 'x', en: 'x' } });
  assert.equal(cred.issuer, 'did:web:agros.example');
  assert.equal((await verifyReceipt(cred, { resolveKey, trustedIssuers: new Set([issuer.did]) })).status, 'authentic');
  assert.equal((await verifyReceipt(cred, { trustedIssuers: new Set([issuer.did]) })).status, 'invalid', 'a did:web key is not taken from the receipt itself');
});

test('QR packing round-trips and stays small enough for a QR code; short codes are stable', async () => {
  const issuer = await issuerFromSeed(await newIssuerSeed());
  const cred = await issueReceipt({ id: 'Q1', text: 'আগামী তিন দিন ভারী বৃষ্টি; এখন ইউরিয়া দেবেন না। জমির আইল ঠিক রাখুন।', to: [1, 2], at: '2026-12-14' }, issuer, { office: { bn: 'ধামরাই উপজেলা কৃষি অফিস', en: 'Dhamrai upazila agriculture office' } });
  const packed = await packReceipt(cred);
  assert.ok(packed.length < 1800, `packed is ${packed.length} characters`);
  assert.deepEqual(await unpackReceipt(packed), cred);
  assert.equal(await unpackReceipt('not-a-receipt'), null);
  const code = await shortCode(cred);
  assert.match(code, /^[A-Z2-9]{5}-[A-Z2-9]{5}$/);
  assert.equal(code, await shortCode(structuredClone(cred)));
});

test('the message board carries a well-formed receipt and drops a malformed one', async () => {
  const { cleanAdv } = await import('../../api/messages.js');
  const base = { id: 'adv-1', text: 'Drain the field before Thursday.', to: ['f1'], at: 1 };
  const packed = 'H4sIA'.padEnd(80, 'x');
  assert.deepEqual(cleanAdv({ ...base, receipt: { packed, code: 'ABCDE-FGH23', demo: true } }).receipt, { packed, code: 'ABCDE-FGH23', demo: true });
  assert.equal(cleanAdv({ ...base, receipt: { packed: '<script>', code: 'ABCDE-FGH23' } }).receipt, undefined);
  assert.equal(cleanAdv({ ...base, receipt: { packed, code: 'nope' } }).receipt, undefined);
});

test('a receipt signed with someone else\'s own key is not authentic, however valid its signature', async () => {
  const office = await issuerFromSeed(await newIssuerSeed());
  const mallory = await issuerFromSeed(await newIssuerSeed());
  const adv = { id: 'FAKE-1', text: 'Spray double the dose today.', to: [1], at: '2026-12-14' };
  const fake = await issueReceipt(adv, mallory, { office: { bn: 'ধামরাই উপজেলা কৃষি অফিস', en: 'Dhamrai upazila agriculture office' } });
  assert.equal(await verifyDocument(fake), true, 'the signature itself is valid');
  const trustedIssuers = new Set([office.did]);
  assert.deepEqual(await verifyReceipt(fake, { trustedIssuers }), { status: 'invalid', reason: 'unknown-issuer' });
  assert.equal((await verifyReceipt(fake)).reason, 'no-trust-list', 'no trust list: nothing is accepted');
  // claiming the office's DID while signing with another key fails too
  const forged = await signDocument({ ...receiptBody(adv, { office: { bn: 'x', en: 'x' } }), issuer: office.did }, mallory);
  assert.equal((await verifyReceipt(forged, { trustedIssuers })).reason, 'key-not-issuer');
});
