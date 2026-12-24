// Appoint an upazila agriculture officer or an admin (nobody can sign up as one). Run by the database owner:
//   node --env-file=.env.local scripts/db/appoint_officer.mjs --phone 01XXXXXXXXX --role officer --upazila dhaka-dhamrai --name "নাম"
// No password is typed or printed here. The officer opens /login, chooses "Agriculture officer", taps "Forgot password"
// and sets one with a code sent to that phone, so only the person holding the phone can open the account.
import { randomBytes } from 'node:crypto';
import { sqlClient, appendAuditLog } from '../../api/_platform.js';
import { hashPassword } from '../../api/_accounts.js';
import { accountId, normalisePhone } from '../../src/engine/accounts.js';
import { canonicalUpazila, knownUpazila } from '../../src/engine/upazilaIds.js';

const arg = (k) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : ''; };
const stop = (m) => { console.error(m); process.exit(1); };
const phone = normalisePhone(arg('phone')), role = arg('role') || 'officer', name = String(arg('name')).trim();
if (!process.env.DATABASE_URL) stop('DATABASE_URL is not set.');
if (!phone) stop('--phone needs an 11-digit mobile number.');
if (!['officer', 'admin'].includes(role)) stop('--role is officer or admin.');
if (name.length < 2) stop('--name is needed.');
if (role === 'officer' && !knownUpazila(arg('upazila'))) stop('--upazila needs a known upazila id, e.g. dhaka-dhamrai.');
const upazila = role === 'officer' ? canonicalUpazila(arg('upazila')) : null;
const sql = sqlClient(process.env.DATABASE_URL), id = accountId(phone, role);
const made = await sql(
  `INSERT INTO agros_accounts (id, role, name, phone, upazila, details, status, password_hash, failed_count, created_at)
   VALUES ($1,$2,$3,$4,$5,'{}'::jsonb,'active',$6,0,now()) ON CONFLICT (id) DO NOTHING RETURNING id`,
  [id, role, name, phone, upazila, await hashPassword(randomBytes(32).toString('base64url'))]);
if (!made.length) stop(`${id} exists already; nothing changed.`);
await appendAuditLog(sql, { entityType: 'account', entityId: id, actorSub: 'database-owner', actorRole: 'admin', action: 'appointed', payload: { role, upazila } });
console.log(`${id} appointed (${role}${upazila ? `, ${upazila}` : ''}). Now set the password from /login with "Forgot password".`);
