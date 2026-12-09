// Verifies all required PostgreSQL & PostGIS schema tables, indexes, and triggers exist.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const platformSql = readFileSync('db/postgres/agros_platform.sql', 'utf8');
const landSql = readFileSync('db/postgres/land.sql', 'utf8');
const postgisSql = readFileSync('db/postgis/parcels.sql', 'utf8');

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

assert.ok(platformSql.includes('pg_trgm'), 'Missing pg_trgm extension');
assert.ok(platformSql.includes('USING BRIN (created_at)'), 'Missing BRIN index on audit log');
assert.ok(platformSql.includes('idx_lots_active_market'), 'Missing partial market index');
assert.ok(platformSql.includes('agros_set_updated_at'), 'Missing updated_at trigger function');
assert.ok(landSql.includes('land_applications'), 'Missing land_applications table');
assert.ok(postgisSql.includes('geometry'), 'Missing PostGIS geometry column');

console.log(`Schema verified: ${requiredPlatformTables.length} platform tables + land + PostGIS parcels.`);
