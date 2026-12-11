import { createHmac, pbkdf2Sync, randomBytes, timingSafeEqual } from 'node:crypto';
import { parseBody } from './_body.js';
import { rateLimitResponse } from './_rateLimit.js';
import { isHostedRuntime } from './_runtime.js';

// Agros Account, KYC-Privacy & Admin-Approval Auth Endpoint.
// - Instant activation roles: farmer, buyer, driver
// - Admin-approval required (PENDING_REVIEW) roles: coop, storage, bank, officer
// - Privacy: Raw NID, phone, and payout wallet numbers are never stored or returned in plaintext;
//   only HMAC-SHA256 duplicate-check digests + masked strings (e.g. 017••••5678, NID …1234) are kept.
// - Passwords use salted PBKDF2-SHA256 hashes verified with timingSafeEqual.

export const INSTANT_ROLES = new Set(['farmer', 'buyer', 'driver']);
export const APPROVAL_ROLES = new Set(['coop', 'storage', 'bank', 'officer']);
export const PAYOUT_PROVIDERS = new Set(['bkash', 'nagad', 'rocket', 'upay', 'krishi_bank', 'sonali_bank', 'ucb_agri', 'brac_bank', 'dbbl']);

const AUTH_SECRET = () => process.env.AGROS_AUTH_SECRET || process.env.AUTH_SECRET || 'agros-local-dev-hmac-secret-2026';
const memUsers = new Map(); // dev/test fallback: id -> user record
const memDigests = new Set(); // duplicate phone/nid digest guard

export function normalizeDigits(v) {
  return String(v ?? '').replace(/[০-৯]/g, (c) => String('০১২৩৪৫৬৭৮৯'.indexOf(c))).replace(/[\s-]/g, '');
}

export function isValidBdPhone(raw) {
  const d = normalizeDigits(raw).replace(/^\+?880/, '0');
  return /^01[3-9]\d{8}$/.test(d) ? d : null;
}

export function isValidBdNid(raw) {
  const d = normalizeDigits(raw);
  return /^(?:\d{10}|\d{13}|\d{17})$/.test(d) ? d : null;
}

export function maskPhone(phone) {
  return `${phone.slice(0, 3)}••••${phone.slice(-4)}`;
}

export function maskNid(nid) {
  return `NID …${nid.slice(-4)}`;
}

export function maskAccount(acc) {
  const s = String(acc ?? '').trim();
  if (s.length <= 4) return '••••';
  return `${s.slice(0, 2)}••••${s.slice(-4)}`;
}

export function digestField(kind, value) {
  return createHmac('sha256', AUTH_SECRET()).update(`${kind}:${value}`).digest('hex');
}

export function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const hash = pbkdf2Sync(String(password), salt, 10000, 32, 'sha256').toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password, stored) {
  const [salt, expectedHex] = String(stored ?? '').split(':');
  if (!salt || !expectedHex) return false;
  const derived = pbkdf2Sync(String(password), salt, 10000, 32, 'sha256');
  const expected = Buffer.from(expectedHex, 'hex');
  return derived.length === expected.length && timingSafeEqual(derived, expected);
}

export function signSessionToken(user) {
  const payload = Buffer.from(JSON.stringify({ sub: user.id, role: user.role, status: user.status, iat: Date.now() })).toString('base64url');
  const sig = createHmac('sha256', AUTH_SECRET()).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function publicUser(u) {
  return {
    id: u.id,
    name: u.name,
    role: u.role,
    status: u.status,
    division: u.division,
    district: u.district,
    upazila: u.upazila,
    organization: u.organization || null,
    phoneMasked: u.phoneMasked,
    nidMasked: u.nidMasked,
    payoutProvider: u.payoutProvider,
    payoutMasked: u.payoutMasked,
    createdAt: u.createdAt,
  };
}

export function _resetAuthMemory() {
  memUsers.clear();
  memDigests.clear();
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'method not allowed' });
  }

  const parsed = parseBody(req.body);
  if (!parsed.ok) return res.status(400).json({ error: 'bad json' });
  const body = parsed.value ?? {};
  const action = String(body.action ?? 'register');

  const blocked = await rateLimitResponse(req, res, { scope: `auth_${action}`, limit: 40, windowSeconds: 3600 });
  if (blocked) return blocked;

  if (action === 'register') {
    const role = String(body.role ?? '').toLowerCase();
    if (!INSTANT_ROLES.has(role) && !APPROVAL_ROLES.has(role)) {
      return res.status(400).json({ error: 'invalid role' });
    }
    const name = String(body.name ?? '').trim().slice(0, 80);
    if (name.length < 2) return res.status(400).json({ error: 'name required' });

    const phone = isValidBdPhone(body.phone);
    if (!phone) return res.status(400).json({ error: 'valid 11-digit Bangladesh mobile required' });

    const nid = isValidBdNid(body.nid);
    if (!nid) return res.status(400).json({ error: 'valid 10, 13, or 17-digit NID required' });

    const password = String(body.password ?? '');
    if (password.length < 8) return res.status(400).json({ error: 'password must be at least 8 characters' });
    if (body.consent !== true) return res.status(400).json({ error: 'privacy consent required' });

    const payoutProvider = String(body.payoutProvider ?? 'bkash').toLowerCase();
    if (!PAYOUT_PROVIDERS.has(payoutProvider)) return res.status(400).json({ error: 'unsupported payout provider' });
    const payoutAccount = normalizeDigits(body.payoutAccount ?? phone);
    if (payoutAccount.length < 8) return res.status(400).json({ error: 'valid payout wallet or bank account required' });

    const phoneDigest = digestField('phone', phone);
    const nidDigest = digestField('nid', nid);
    if (memDigests.has(phoneDigest) || memDigests.has(nidDigest)) {
      return res.status(409).json({ error: 'account with this mobile or NID already exists' });
    }

    const prefix = role.slice(0, 4).toUpperCase();
    const id = `${prefix}-${randomBytes(3).toString('hex').toUpperCase()}`;
    const needsAdminApproval = APPROVAL_ROLES.has(role);
    const user = {
      id,
      name,
      role,
      status: needsAdminApproval ? 'PENDING_REVIEW' : 'ACTIVE',
      division: String(body.division ?? 'Dhaka').slice(0, 40),
      district: String(body.district ?? 'Dhaka').slice(0, 40),
      upazila: String(body.upazila ?? 'Dhamrai').slice(0, 60),
      organization: String(body.organization ?? '').trim().slice(0, 100) || null,
      phoneDigest,
      nidDigest,
      phoneMasked: maskPhone(phone),
      nidMasked: maskNid(nid),
      payoutProvider,
      payoutMasked: maskAccount(payoutAccount),
      passwordHash: hashPassword(password),
      createdAt: new Date().toISOString(),
    };

    memDigests.add(phoneDigest);
    memDigests.add(nidDigest);
    memUsers.set(id, user);

    return res.status(201).json({
      ok: true,
      needsAdminApproval,
      user: publicUser(user),
      ...(needsAdminApproval ? {} : { token: signSessionToken(user) }),
    });
  }

  if (action === 'login') {
    const identifier = String(body.identifier ?? '').trim();
    const password = String(body.password ?? '');
    if (!identifier || !password) return res.status(400).json({ error: 'identifier and password required' });

    let user = memUsers.get(identifier.toUpperCase()) || memUsers.get(identifier);
    if (!user) {
      const phone = isValidBdPhone(identifier);
      if (phone) {
        const d = digestField('phone', phone);
        user = [...memUsers.values()].find((u) => u.phoneDigest === d);
      }
    }
    if (!user || !verifyPassword(password, user.passwordHash)) {
      return res.status(401).json({ error: 'invalid credentials' });
    }
    if (user.status !== 'ACTIVE') {
      return res.status(403).json({ error: 'account pending admin approval', status: user.status });
    }
    return res.status(200).json({ ok: true, user: publicUser(user), token: signSessionToken(user) });
  }

  if (action === 'listPending' || action === 'approve' || action === 'reject') {
    if (isHostedRuntime() && !process.env.AGROS_ADMIN_KEY) {
      return res.status(503).json({ error: 'admin approval endpoint requires AGROS_ADMIN_KEY in production' });
    }
    const adminKey = process.env.AGROS_ADMIN_KEY;
    if (adminKey && req.headers?.['x-agros-admin-key'] !== adminKey) {
      return res.status(403).json({ error: 'admin authorization required' });
    }
    if (action === 'listPending') {
      const pending = [...memUsers.values()].filter((u) => u.status === 'PENDING_REVIEW').map(publicUser);
      return res.status(200).json({ ok: true, pending });
    }
    const targetId = String(body.userId ?? '').trim();
    const target = memUsers.get(targetId);
    if (!target) return res.status(404).json({ error: 'user not found' });
    target.status = action === 'approve' ? 'ACTIVE' : 'REJECTED';
    return res.status(200).json({ ok: true, user: publicUser(target) });
  }

  return res.status(400).json({ error: 'unknown auth action' });
}
