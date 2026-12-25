// Verifies all required PostgreSQL, PostGIS, Vector RAG, Warehouse & Hardening schema objects.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const platformSql = readFileSync('db/postgres/agros_platform.sql', 'utf8');
const accountsSql = readFileSync('db/postgres/accounts.sql', 'utf8');
const landSql = readFileSync('db/postgres/land.sql', 'utf8');
const vectorSql = readFileSync('db/postgres/agros_vector_rag.sql', 'utf8');
const hardeningSql = readFileSync('db/postgres/enterprise_hardening.sql', 'utf8');
const postgisSql = readFileSync('db/postgis/parcels.sql', 'utf8');
const warehouseSql = readFileSync('db/warehouse/agros_analytics.sql', 'utf8');

const requiredPlatformTables = [
  'agros_users',
  'agros_officers',
  'agros_farmer_crops',
  'agros_harvest_lots',
  'agros_lot_messages',
  'agros_orders',
  'agros_community_posts',
  'agros_community_replies',
  'agros_watch_alerts',
  'agros_call_logs',
  'agros_audit_log',
  'agros_idempotency',
];
for (const tbl of requiredPlatformTables) {
  assert.ok(platformSql.includes(`CREATE TABLE IF NOT EXISTS ${tbl}`), `Missing table ${tbl}`);
}

const requiredAccountTables = ['agros_accounts', 'agros_rate_limits', 'agros_desk_records', 'agros_bazar_posts', 'agros_bazar_offers', 'agros_requests', 'agros_request_messages', 'agros_trips', 'agros_trip_fixes', 'agros_otp', 'agros_anchors', 'agros_chakra_chats'];
for (const tbl of requiredAccountTables) {
  assert.ok(accountsSql.includes(`CREATE TABLE IF NOT EXISTS ${tbl}`), `Missing accounts table ${tbl}`);
}

const requiredHardeningTables = ['agros_schema_migrations', 'agros_ledger_entries', 'agros_outbox_events'];
for (const tbl of requiredHardeningTables) {
  assert.ok(hardeningSql.includes(`CREATE TABLE IF NOT EXISTS ${tbl}`), `Missing hardening table ${tbl}`);
}

// Core indexes & extensions
assert.ok(platformSql.includes('pg_trgm'), 'Missing pg_trgm extension');
assert.ok(platformSql.includes('USING BRIN (created_at)'), 'Missing BRIN index on audit log');
assert.ok(platformSql.includes('idx_lots_active_market'), 'Missing partial market index');
assert.ok(platformSql.includes('idx_users_farmer_rating_sub'), 'Missing keyset farmer rating index');
assert.ok(platformSql.includes('idx_community_feed_keyset'), 'Missing keyset community index');
assert.ok(platformSql.includes('agros_set_updated_at'), 'Missing updated_at trigger function');
assert.ok(platformSql.includes('otp_attempts'), 'Missing OTP lockout attempts column');
assert.ok(platformSql.includes("'refunded'") && platformSql.includes("'disputed'"), 'Missing extended escrow_status lifecycle');

// Enterprise immutability, advisory locks, ledger & outbox invariants
assert.ok(hardeningSql.includes('agros_forbid_mutation'), 'Missing append-only immutability trigger function');
assert.ok(hardeningSql.includes('trg_audit_log_immutable'), 'Missing audit log immutability trigger');
assert.ok(hardeningSql.includes('trg_ledger_immutable'), 'Missing ledger immutability trigger');
assert.ok(hardeningSql.includes('trg_land_audit_immutable'), 'Missing land_audit immutability trigger');
assert.ok(hardeningSql.includes('pg_advisory_xact_lock'), 'Missing advisory lock in agros_append_audit');
assert.ok(hardeningSql.includes('agros_purge_expired_operational_rows'), 'Missing retention cleanup function');
assert.ok(hardeningSql.includes('v_db_health_summary'), 'Missing DB health summary view');
assert.ok(hardeningSql.includes('v_escrow_ledger_balance'), 'Missing double-entry balance view');
assert.ok(hardeningSql.includes('dead_letter'), 'Missing outbox dead-letter state');

// Companion schemas
assert.ok(landSql.includes('land_applications'), 'Missing land_applications table');
assert.ok(vectorSql.includes('vector(384)') && vectorSql.includes('hnsw'), 'Missing pgvector HNSW index');
assert.ok(postgisSql.includes('geometry') && postgisSql.includes('ST_IsValid'), 'Missing PostGIS geometry/validity check');

// Warehouse column alignment check (prevents silent drift against agros_harvest_lots)
assert.ok(warehouseSql.includes('traditional_retail_tk'), 'Warehouse view must match traditional_retail_tk column');
assert.ok(!warehouseSql.includes('traditional_retail_price_tk'), 'Stale column traditional_retail_price_tk in warehouse view');
assert.ok(warehouseSql.includes('v_escrow_health_kpis'), 'Missing v_escrow_health_kpis warehouse view');

console.log(
  `Schema verified: ${requiredPlatformTables.length} platform + ${requiredAccountTables.length} account + ${requiredHardeningTables.length} enterprise tables + vector + land + PostGIS + warehouse views.`,
);
