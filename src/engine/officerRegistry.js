// Who may act as an upazila office. Officers never make themselves officers (AGENTS.md): the Ministry of Agriculture /
// DAE head office appoints an Upazila Agriculture Officer to an upazila by government order, or verifies the order of
// an officer who asked for their posting to be recorded. Until then the person has no officer powers. One active
// upazila agriculture officer per upazila. Every change is in an audit log chained with SHA-256, so an edited or
// removed entry shows. Pure functions; the admin page (pages/admin/Registry.jsx) and the login read them.
//
// State = { seq, admins: {id: admin}, officers: {id: officer}, posts: {upazilaCode: officerId}, log: [entry] }
//   admin    { id, name, office: 'MoA'|'DAE-HQ', addedAt }
//   officer  { id, name, phone, upazila (BBS code), designation, status, orderNo, inviteHash, requestedAt?,
//              appointedBy?, appointedAt?, verifiedBy?, verifiedAt?, activatedAt?, history: [{at, upazila, orderNo}] }
// Officer status: requested → active (verified)  |  appointed → active (code used)  |  active → suspended/relieved;
//                 requested → rejected.
import { sha256Hex } from './ledgers.js';
import { normDigits } from './landIds.js';

export const DESIGNATIONS = ['UAO', 'AAO', 'AEO']; // upazila agriculture officer; additional; agriculture extension officer
export const ADMIN_OFFICES = { MoA: { en: 'Ministry of Agriculture', bn: 'কৃষি মন্ত্রণালয়' }, 'DAE-HQ': { en: 'Department of Agricultural Extension, head office', bn: 'কৃষি সম্প্রসারণ অধিদপ্তর, প্রধান কার্যালয়' } };
const ACTIVE = new Set(['active']);

export function emptyRegistry(admins = []) {
  const s = { seq: 0, admins: {}, officers: {}, posts: {}, log: [] };
  for (const a of admins) s.admins[a.id] = { ...a };
  return s;
}

/** Bangladeshi mobile numbers: 11 digits starting 01[3-9], with or without +88, in Bangla or English digits. */
export function normalisePhone(p) {
  const d = normDigits(p).replace(/[\s-]/g, '').replace(/^\+?88/, '');
  return /^01[3-9]\d{8}$/.test(d) ? d : null;
}
export const maskPhone = (p) => (p ? `${p.slice(0, 3)}•••••${p.slice(-3)}` : '');

function entryHash(prev, e) { return sha256Hex(`${prev}|${e.seq}|${e.at}|${e.by}|${e.action}|${e.officer ?? ''}|${e.upazila ?? ''}|${e.orderNo ?? ''}|${e.note ?? ''}`); }
export function registryIntact(log = []) {
  let prev = '0';
  for (const e of log) { if (e.hash !== entryHash(prev, e)) return false; prev = e.hash; }
  return true;
}
function addLog(s, e) {
  const prev = s.log.at(-1)?.hash ?? '0';
  const entry = { seq: s.log.length + 1, ...e };
  return { ...s, log: [...s.log, { ...entry, hash: entryHash(prev, entry) }] };
}

/** The one-time code an appointed officer uses to take up the account (shown once to the appointing admin). */
export function inviteCode(seed) {
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const h = sha256Hex(`invite|${seed}`);
  let c = '';
  for (let i = 0; i < 8; i++) c += alphabet[parseInt(h.slice(i * 2, i * 2 + 2), 16) % alphabet.length];
  return `${c.slice(0, 4)}-${c.slice(4)}`;
}

const fail = (s, code, msg) => ({ state: s, error: { code, msg } });

/**
 * Apply one action. `knownUpazila(code)` says whether a BBS upazila code exists (upazilas_bd.json).
 *  appoint   { by, name, phone, upazila, designation, orderNo, at }  → { id, code }  (code: one-time activation code)
 *  request   { name, phone, upazila, designation, orderNo, at }      a person asks for their posting to be recorded
 *  verify    { by, officerId, at, note? }                            ministry checked the order: the person is active
 *  reject    { by, officerId, at, note }
 *  activate  { officerId, code, at }                                 the appointed officer takes up the account
 *  transfer  { by, officerId, upazila, orderNo, at }
 *  suspend   { by, officerId, at, note }  reinstate { by, officerId, at }  relieve { by, officerId, at, orderNo }
 */
export function registryReduce(s, a, { knownUpazila = () => true } = {}) {
  if (!Number.isFinite(a.at)) return fail(s, 'E_TIME', 'every action needs a time');
  const admin = a.by ? s.admins[a.by] : null;
  const needAdmin = ['appoint', 'verify', 'reject', 'transfer', 'suspend', 'reinstate', 'relieve'];
  if (needAdmin.includes(a.type) && !admin) return fail(s, 'E_NOT_ADMIN', 'only a Ministry of Agriculture or DAE head-office account can do this');
  const officer = a.officerId ? s.officers[a.officerId] : null;
  if (['verify', 'reject', 'activate', 'transfer', 'suspend', 'reinstate', 'relieve'].includes(a.type) && !officer) return fail(s, 'E_NOT_FOUND', 'no such officer');

  const checkPerson = () => {
    if (!String(a.name ?? '').trim()) return 'a name is needed';
    if (!normalisePhone(a.phone)) return 'a Bangladeshi mobile number is needed (01XXXXXXXXX)';
    if (!knownUpazila(a.upazila)) return 'that upazila code is not in the official list';
    if (!DESIGNATIONS.includes(a.designation)) return `designation must be one of ${DESIGNATIONS.join(', ')}`;
    if (!String(a.orderNo ?? '').trim()) return 'the government order (memo) number is needed';
    return null;
  };
  const seatTaken = (upazila, exceptId) => { const id = s.posts[upazila]; return id && id !== exceptId && ACTIVE.has(s.officers[id]?.status) ? s.officers[id] : null; };
  const samePhone = (phone) => Object.values(s.officers).find((o) => o.phone === phone && !['rejected', 'relieved'].includes(o.status));

  switch (a.type) {
    case 'appoint': case 'request': {
      const bad = checkPerson(); if (bad) return fail(s, 'E_FORM', bad);
      const phone = normalisePhone(a.phone);
      if (samePhone(phone)) return fail(s, 'E_DUPLICATE', 'this mobile number already has an officer account');
      if (a.designation === 'UAO' && a.type === 'appoint' && seatTaken(a.upazila)) return fail(s, 'E_SEAT', 'this upazila already has an active upazila agriculture officer; transfer or relieve them first');
      const id = `OF-${String(s.seq + 1).padStart(5, '0')}`;
      const code = a.type === 'appoint' ? inviteCode(`${id}|${a.at}|${phone}`) : null;
      const o = {
        id, name: String(a.name).trim().slice(0, 80), phone, upazila: a.upazila, designation: a.designation, orderNo: String(a.orderNo).trim().slice(0, 60),
        status: a.type === 'appoint' ? 'appointed' : 'requested', inviteHash: code ? sha256Hex(code) : null,
        ...(a.type === 'appoint' ? { appointedBy: a.by, appointedAt: a.at } : { requestedAt: a.at }),
        history: [{ at: a.at, upazila: a.upazila, orderNo: String(a.orderNo).trim() }],
      };
      let n = { ...s, seq: s.seq + 1, officers: { ...s.officers, [id]: o } };
      n = addLog(n, { at: a.at, by: a.by ?? `self:${maskPhone(phone)}`, action: a.type, officer: id, upazila: a.upazila, orderNo: o.orderNo });
      return { state: n, id, code };
    }
    case 'verify': {
      if (officer.status !== 'requested') return fail(s, 'E_STATE', `only a requested posting can be verified (this one is ${officer.status})`);
      if (officer.designation === 'UAO' && seatTaken(officer.upazila, officer.id)) return fail(s, 'E_SEAT', 'this upazila already has an active upazila agriculture officer');
      return post(s, officer, { status: 'active', verifiedBy: a.by, verifiedAt: a.at, activatedAt: a.at }, { at: a.at, by: a.by, action: 'verify', note: a.note });
    }
    case 'reject': {
      if (officer.status !== 'requested') return fail(s, 'E_STATE', 'only a requested posting can be rejected');
      if (!String(a.note ?? '').trim()) return fail(s, 'E_REASON', 'say why, so the person can correct it');
      return update(s, officer, { status: 'rejected' }, { at: a.at, by: a.by, action: 'reject', note: a.note });
    }
    case 'activate': {
      if (officer.status !== 'appointed') return fail(s, 'E_STATE', 'this account is not waiting to be activated');
      if (!a.code || sha256Hex(String(a.code).trim().toUpperCase()) !== officer.inviteHash) return fail(s, 'E_CODE', 'the activation code is not right');
      if (officer.designation === 'UAO' && seatTaken(officer.upazila, officer.id)) return fail(s, 'E_SEAT', 'this upazila already has an active upazila agriculture officer');
      return post(s, officer, { status: 'active', activatedAt: a.at, inviteHash: null }, { at: a.at, by: officer.id, action: 'activate' });
    }
    case 'transfer': {
      if (!ACTIVE.has(officer.status)) return fail(s, 'E_STATE', 'only an active officer can be transferred');
      if (!knownUpazila(a.upazila)) return fail(s, 'E_FORM', 'that upazila code is not in the official list');
      if (!String(a.orderNo ?? '').trim()) return fail(s, 'E_FORM', 'the transfer order number is needed');
      if (a.upazila === officer.upazila) return fail(s, 'E_FORM', 'the officer is already posted there');
      if (officer.designation === 'UAO' && seatTaken(a.upazila, officer.id)) return fail(s, 'E_SEAT', 'the new upazila already has an active upazila agriculture officer');
      const posts = { ...s.posts }; if (posts[officer.upazila] === officer.id) delete posts[officer.upazila];
      const moved = { ...officer, upazila: a.upazila, orderNo: String(a.orderNo).trim(), history: [...officer.history, { at: a.at, upazila: a.upazila, orderNo: String(a.orderNo).trim() }] };
      const n = { ...s, posts: officer.designation === 'UAO' ? { ...posts, [a.upazila]: officer.id } : posts, officers: { ...s.officers, [officer.id]: moved } };
      return { state: addLog(n, { at: a.at, by: a.by, action: 'transfer', officer: officer.id, upazila: a.upazila, orderNo: moved.orderNo }) };
    }
    case 'suspend': {
      if (!ACTIVE.has(officer.status)) return fail(s, 'E_STATE', 'only an active officer can be suspended');
      if (!String(a.note ?? '').trim()) return fail(s, 'E_REASON', 'a reason is needed');
      return update(s, officer, { status: 'suspended' }, { at: a.at, by: a.by, action: 'suspend', note: a.note });
    }
    case 'reinstate': {
      if (officer.status !== 'suspended') return fail(s, 'E_STATE', 'only a suspended officer can be reinstated');
      if (officer.designation === 'UAO' && seatTaken(officer.upazila, officer.id)) return fail(s, 'E_SEAT', 'another officer now holds this upazila');
      return post(s, officer, { status: 'active' }, { at: a.at, by: a.by, action: 'reinstate' });
    }
    case 'relieve': {
      if (!['active', 'suspended', 'appointed'].includes(officer.status)) return fail(s, 'E_STATE', 'this officer is not in post');
      const posts = { ...s.posts }; if (posts[officer.upazila] === officer.id) delete posts[officer.upazila];
      const n = { ...s, posts, officers: { ...s.officers, [officer.id]: { ...officer, status: 'relieved', inviteHash: null } } };
      return { state: addLog(n, { at: a.at, by: a.by, action: 'relieve', officer: officer.id, upazila: officer.upazila, orderNo: a.orderNo ?? '' }) };
    }
    default: return fail(s, 'E_ACTION', `unknown action ${a.type}`);
  }
}

function update(s, o, patch, e) {
  const n = { ...s, officers: { ...s.officers, [o.id]: { ...o, ...patch } } };
  return { state: addLog(n, { ...e, officer: o.id, upazila: o.upazila }) };
}
function post(s, o, patch, e) {
  const r = update(s, o, patch, e);
  if (o.designation === 'UAO') r.state = { ...r.state, posts: { ...r.state.posts, [o.upazila]: o.id } };
  return r;
}

/** The active officers of an upazila, and whether it has its upazila agriculture officer. */
export function officersOf(s, upazila) {
  const list = Object.values(s.officers).filter((o) => o.upazila === upazila && o.status === 'active');
  return { list, uao: s.posts[upazila] ? s.officers[s.posts[upazila]] : null };
}

/** Coverage for the ministry dashboard: how many upazilas have an active UAO, per division. */
export function coverage(s, upazilas) {
  const byDiv = {};
  let filled = 0;
  for (const u of upazilas) {
    if (u.kind !== 'upazila') continue;
    const d = (byDiv[u.division.en] ??= { division: u.division, total: 0, filled: 0 });
    d.total++;
    const o = s.officers[s.posts[u.code]];
    if (o?.status === 'active') { d.filled++; filled++; }
  }
  return { filled, total: upazilas.filter((u) => u.kind === 'upazila').length, byDivision: Object.values(byDiv), pending: Object.values(s.officers).filter((o) => o.status === 'requested').length, awaitingActivation: Object.values(s.officers).filter((o) => o.status === 'appointed').length };
}
