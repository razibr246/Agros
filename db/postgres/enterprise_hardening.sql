-- Agros Enterprise Database Hardening (PostgreSQL 15+ / Neon Serverless)
-- Idempotent upgrade script applied after land.sql, agros_platform.sql, accounts.sql, and agros_vector_rag.sql.
-- Adds:
--   1. Double-entry immutable BDT escrow ledger (agros_ledger_entries)
--   2. Transactional outbox queue with retry/dead-letter (agros_outbox_events)
--   3. Schema migration checksum registry (agros_schema_migrations)
--   4. Engine-level immutability triggers on audit log & ledger (blocks UPDATE/DELETE)
--   5. Advisory-locked atomic SHA-256 audit chain appender (prevents hash-chain forks)
--   6. Order OTP brute-force lockout & lifecycle columns (idempotent ALTER TABLE)
--   7. Operational retention cleanup function & health summary views
--   8. Row-Level Security (RLS) policy helper scaffolding for multi-tenant isolation

-- 1. Schema Migration Registry (checksum drift detection)
CREATE TABLE IF NOT EXISTS agros_schema_migrations (
  filename    TEXT PRIMARY KEY,
  sha256      TEXT NOT NULL CHECK (char_length(sha256) = 64),
  applied_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Idempotent upgrades for existing agros_orders installations
ALTER TABLE agros_orders ADD COLUMN IF NOT EXISTS escrow_trx_id TEXT;
ALTER TABLE agros_orders ADD COLUMN IF NOT EXISTS escrow_funded_at TIMESTAMPTZ;
ALTER TABLE agros_orders ADD COLUMN IF NOT EXISTS escrow_released_at TIMESTAMPTZ;
ALTER TABLE agros_orders ADD COLUMN IF NOT EXISTS otp_attempts INT NOT NULL DEFAULT 0;
ALTER TABLE agros_orders ADD COLUMN IF NOT EXISTS otp_locked_until TIMESTAMPTZ;
ALTER TABLE agros_orders ADD COLUMN IF NOT EXISTS idempotency_key TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_escrow_trx_unique
  ON agros_orders (escrow_trx_id) WHERE escrow_trx_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_orders_escrow_status
  ON agros_orders (escrow_status, updated_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_idem_key
  ON agros_orders (idempotency_key) WHERE idempotency_key IS NOT NULL;

-- Ensure composite keyset pagination indexes exist on upgraded databases
CREATE INDEX IF NOT EXISTS idx_users_farmer_rating_sub
  ON agros_users (rating DESC, sub ASC)
  WHERE role = 'farmer';
CREATE INDEX IF NOT EXISTS idx_community_feed_keyset
  ON agros_community_posts (created_at DESC, id ASC);

-- 3. Immutable Double-Entry Escrow Ledger (fintech-grade accounting invariant: sum(debits) == sum(credits))
CREATE TABLE IF NOT EXISTS agros_ledger_entries (
  seq              BIGSERIAL PRIMARY KEY,
  tx_id            TEXT NOT NULL,
  order_id         TEXT REFERENCES agros_orders(id),
  debit_account    TEXT NOT NULL CHECK (char_length(debit_account) BETWEEN 3 AND 120),
  credit_account   TEXT NOT NULL CHECK (char_length(credit_account) BETWEEN 3 AND 120),
  amount_tk        NUMERIC(14,2) NOT NULL CHECK (amount_tk > 0),
  currency         TEXT NOT NULL DEFAULT 'BDT' CHECK (currency = 'BDT'),
  entry_kind       TEXT NOT NULL CHECK (entry_kind IN ('escrow_fund', 'escrow_release', 'escrow_refund', 'freight_payout', 'platform_fee', 'adjustment')),
  idempotency_key  TEXT NOT NULL UNIQUE,
  meta             JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (debit_account <> credit_account)
);

CREATE INDEX IF NOT EXISTS idx_ledger_order ON agros_ledger_entries (order_id, seq ASC);
CREATE INDEX IF NOT EXISTS idx_ledger_tx ON agros_ledger_entries (tx_id);
CREATE INDEX IF NOT EXISTS idx_ledger_created_brin ON agros_ledger_entries USING BRIN (created_at);

-- 4. Transactional Outbox Pattern (at-least-once reliable async delivery for n8n, Zapier, SMS & webhooks)
CREATE TABLE IF NOT EXISTS agros_outbox_events (
  id             BIGSERIAL PRIMARY KEY,
  event_type     TEXT NOT NULL CHECK (char_length(event_type) BETWEEN 2 AND 80),
  aggregate_type TEXT NOT NULL CHECK (char_length(aggregate_type) BETWEEN 2 AND 60),
  aggregate_id   TEXT NOT NULL CHECK (char_length(aggregate_id) BETWEEN 1 AND 120),
  dedupe_key     TEXT UNIQUE,
  payload        JSONB NOT NULL,
  status         TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'delivered', 'dead_letter')),
  attempts       INT NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  max_attempts   INT NOT NULL DEFAULT 8 CHECK (max_attempts BETWEEN 1 AND 25),
  next_retry_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_error     TEXT,
  locked_by      TEXT,
  locked_at      TIMESTAMPTZ,
  delivered_at   TIMESTAMPTZ,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_outbox_pending
  ON agros_outbox_events (next_retry_at ASC, id ASC)
  WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS idx_outbox_dead_letter
  ON agros_outbox_events (updated_at DESC)
  WHERE status = 'dead_letter';

DROP TRIGGER IF EXISTS trg_outbox_updated_at ON agros_outbox_events;
CREATE TRIGGER trg_outbox_updated_at
  BEFORE UPDATE ON agros_outbox_events
  FOR EACH ROW EXECUTE FUNCTION agros_set_updated_at();

-- 5. Engine-Level Append-Only Immutability Guards (blocks UPDATE & DELETE even if app role misconfigured)
CREATE OR REPLACE FUNCTION agros_forbid_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'Table % is strictly append-only; % is forbidden', TG_TABLE_NAME, TG_OP
    USING ERRCODE = 'integrity_constraint_violation';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_audit_log_immutable ON agros_audit_log;
CREATE TRIGGER trg_audit_log_immutable
  BEFORE UPDATE OR DELETE ON agros_audit_log
  FOR EACH ROW EXECUTE FUNCTION agros_forbid_mutation();

DROP TRIGGER IF EXISTS trg_ledger_immutable ON agros_ledger_entries;
CREATE TRIGGER trg_ledger_immutable
  BEFORE UPDATE OR DELETE ON agros_ledger_entries
  FOR EACH ROW EXECUTE FUNCTION agros_forbid_mutation();

DROP TRIGGER IF EXISTS trg_land_audit_immutable ON land_audit;
CREATE TRIGGER trg_land_audit_immutable
  BEFORE UPDATE OR DELETE ON land_audit
  FOR EACH ROW EXECUTE FUNCTION agros_forbid_mutation();

-- 6. Advisory-Locked Atomic SHA-256 Audit Chain Appender (prevents hash-chain forks under concurrency)
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE OR REPLACE FUNCTION agros_append_audit(
  p_entity_type TEXT,
  p_entity_id   TEXT,
  p_actor_sub   TEXT,
  p_actor_role  TEXT,
  p_action      TEXT,
  p_payload_sha TEXT
)
RETURNS TEXT AS $$
DECLARE
  v_prev_sha  TEXT;
  v_chain_sha TEXT;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext(p_entity_type || ':' || p_entity_id));

  SELECT chain_sha256 INTO v_prev_sha
  FROM agros_audit_log
  WHERE entity_type = p_entity_type AND entity_id = p_entity_id
  ORDER BY seq DESC
  LIMIT 1;

  v_prev_sha := COALESCE(v_prev_sha, repeat('0', 64));
  v_chain_sha := encode(
    digest(
      v_prev_sha || '|' || p_entity_type || '|' || p_entity_id || '|' ||
      p_actor_sub || '|' || p_actor_role || '|' || p_action || '|' || p_payload_sha,
      'sha256'
    ),
    'hex'
  );

  INSERT INTO agros_audit_log (
    entity_type, entity_id, actor_sub, actor_role, action,
    payload_sha256, prev_sha256, chain_sha256
  ) VALUES (
    p_entity_type, p_entity_id, p_actor_sub, p_actor_role, p_action,
    p_payload_sha, v_prev_sha, v_chain_sha
  );

  RETURN v_chain_sha;
END;
$$ LANGUAGE plpgsql;

-- 7. Operational Hygiene / Retention Function (safe to run from cron / pg_cron)
CREATE OR REPLACE FUNCTION agros_purge_expired_operational_rows(
  p_idempotency_days INT DEFAULT 7,
  p_outbox_delivered_days INT DEFAULT 30
)
RETURNS JSONB AS $$
DECLARE
  v_rl INT := 0;
  v_idem INT := 0;
  v_outbox INT := 0;
BEGIN
  DELETE FROM agros_rate_limits WHERE window_end < now() - interval '1 hour';
  GET DIAGNOSTICS v_rl = ROW_COUNT;

  DELETE FROM agros_idempotency WHERE created_at < now() - make_interval(days => GREATEST(1, p_idempotency_days));
  GET DIAGNOSTICS v_idem = ROW_COUNT;

  DELETE FROM agros_outbox_events
  WHERE status = 'delivered' AND delivered_at < now() - make_interval(days => GREATEST(7, p_outbox_delivered_days));
  GET DIAGNOSTICS v_outbox = ROW_COUNT;

  RETURN jsonb_build_object(
    'purgedRateLimits', v_rl,
    'purgedIdempotency', v_idem,
    'purgedOutboxDelivered', v_outbox,
    'at', now()
  );
END;
$$ LANGUAGE plpgsql;

-- 8. Monitoring Views (read-only operational visibility)
CREATE OR REPLACE VIEW v_db_health_summary AS
SELECT
  (SELECT count(*)::bigint FROM agros_users WHERE role = 'farmer') AS farmers,
  (SELECT count(*)::bigint FROM agros_users WHERE role = 'buyer') AS buyers,
  (SELECT count(*)::bigint FROM agros_officers WHERE active = TRUE) AS active_officers,
  (SELECT count(*)::bigint FROM agros_harvest_lots WHERE quantity_kg > 0) AS active_lots,
  (SELECT count(*)::bigint FROM agros_orders WHERE escrow_status IN ('held-bkash', 'held-nagad')) AS escrow_held_orders,
  (SELECT COALESCE(sum(total_tk), 0)::numeric FROM agros_orders WHERE escrow_status IN ('held-bkash', 'held-nagad')) AS escrow_held_tk,
  (SELECT count(*)::bigint FROM agros_orders WHERE escrow_status = 'disputed') AS disputed_orders,
  (SELECT count(*)::bigint FROM agros_outbox_events WHERE status = 'pending') AS outbox_pending,
  (SELECT count(*)::bigint FROM agros_outbox_events WHERE status = 'dead_letter') AS outbox_dead_letter,
  (SELECT count(*)::bigint FROM agros_audit_log) AS audit_entries,
  (SELECT count(*)::bigint FROM agros_ledger_entries) AS ledger_entries,
  (SELECT max(applied_at) FROM agros_schema_migrations) AS last_migration_at;

CREATE OR REPLACE VIEW v_escrow_ledger_balance AS
SELECT
  account_id,
  SUM(delta_tk)::numeric(14,2) AS balance_tk
FROM (
  SELECT credit_account AS account_id, amount_tk AS delta_tk FROM agros_ledger_entries
  UNION ALL
  SELECT debit_account AS account_id, -amount_tk AS delta_tk FROM agros_ledger_entries
) t
GROUP BY account_id;

-- 9. Multi-Tenant Row-Level Security (RLS) helper policy template
-- For least-privilege production app roles, set transaction-local GUCs before queries:
--   SELECT set_config('app.current_sub', $1, true);
--   SELECT set_config('app.is_officer', 'false', true);
-- Then enable RLS on user-owned tables:
--   ALTER TABLE agros_orders ENABLE ROW LEVEL SECURITY;
--   CREATE POLICY orders_participant_isolation ON agros_orders
--     USING (
--       current_setting('app.is_officer', true) = 'true'
--       OR buyer_sub = current_setting('app.current_sub', true)
--       OR farmer_sub = current_setting('app.current_sub', true)
--     );
--   ALTER TABLE agros_watch_alerts ENABLE ROW LEVEL SECURITY;
--   CREATE POLICY alerts_owner_isolation ON agros_watch_alerts
--     USING (user_sub = current_setting('app.current_sub', true));
--   REVOKE UPDATE, DELETE ON agros_audit_log, agros_ledger_entries FROM PUBLIC;
