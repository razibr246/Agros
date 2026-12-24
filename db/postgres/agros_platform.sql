-- Agros Production Platform Schema (PostgreSQL 15+ / Neon Serverless)
-- Designed for 1M-10M users (Farmers, Buyers, Agriculture Officers):
--   - Keyset (cursor) pagination on composite & partial indexes (no slow OFFSET scans)
--   - Optimistic locking (version column) on concurrent inventory & order updates
--   - SHA-256 hashed delivery OTPs (never plaintext)
--   - Append-only SHA-256 hash-chained audit log (revoke UPDATE/DELETE from app role)
--
-- Apply: psql "$DATABASE_URL" -f db/postgres/agros_platform.sql

CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE OR REPLACE FUNCTION agros_set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 1. Verified Users (Farmers & Buyers). Officers are NEVER self-registered; see agros_officers.
CREATE TABLE IF NOT EXISTS agros_users (
  sub                TEXT PRIMARY KEY,
  role               TEXT NOT NULL CHECK (role IN ('farmer', 'buyer')),
  name_bn            TEXT NOT NULL CHECK (length(name_bn) BETWEEN 2 AND 100),
  name_en            TEXT NOT NULL CHECK (length(name_en) BETWEEN 2 AND 100),
  phone              TEXT,
  district_id        TEXT NOT NULL,
  district_bn        TEXT NOT NULL,
  district_en        TEXT NOT NULL,
  upazila_id         TEXT NOT NULL,
  upazila_bn         TEXT NOT NULL,
  upazila_en         TEXT NOT NULL,
  union_bn           TEXT,
  union_en           TEXT,
  farm_size_dec      INT NOT NULL DEFAULT 0 CHECK (farm_size_dec >= 0),
  soil_type_bn       TEXT,
  soil_type_en       TEXT,
  call_available     BOOLEAN NOT NULL DEFAULT TRUE,
  call_hours_bn      TEXT NOT NULL DEFAULT 'সকাল ৭টা – রাত ৯টা',
  call_hours_en      TEXT NOT NULL DEFAULT '7:00 AM – 9:00 PM',
  whatsapp_available BOOLEAN NOT NULL DEFAULT TRUE,
  verified_officer   BOOLEAN NOT NULL DEFAULT FALSE,
  soil_tested        BOOLEAN NOT NULL DEFAULT FALSE,
  rating             NUMERIC(3,2) NOT NULL DEFAULT 5.00 CHECK (rating BETWEEN 1.00 AND 5.00),
  fulfillment_pct    INT NOT NULL DEFAULT 100 CHECK (fulfillment_pct BETWEEN 0 AND 100),
  response_minutes   INT NOT NULL DEFAULT 15 CHECK (response_minutes >= 1),
  total_traded_tons  NUMERIC(10,2) NOT NULL DEFAULT 0,
  bio_bn             TEXT,
  bio_en             TEXT,
  live_note_bn       TEXT,
  live_note_en       TEXT,
  pdpa_consent       BOOLEAN NOT NULL DEFAULT TRUE,
  version            INT NOT NULL DEFAULT 1,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_users_district_upazila_call
  ON agros_users (district_id, upazila_id, call_available, rating DESC)
  WHERE role = 'farmer';

CREATE INDEX IF NOT EXISTS idx_users_role_updated
  ON agros_users (role, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_users_farmer_rating_sub
  ON agros_users (rating DESC, sub ASC)
  WHERE role = 'farmer';

-- 2. Admin-appointed Agriculture Officers (DAE / SAAO / UAO)
CREATE TABLE IF NOT EXISTS agros_officers (
  sub          TEXT PRIMARY KEY,
  upazila_id   TEXT NOT NULL,
  district_id  TEXT NOT NULL,
  designation  TEXT NOT NULL DEFAULT 'SAAO',
  added_by     TEXT NOT NULL,
  added_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  active       BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE INDEX IF NOT EXISTS idx_officers_jurisdiction
  ON agros_officers (district_id, upazila_id)
  WHERE active = TRUE;

-- 3. Crops grown per farmer (powers crop filter on 10M+ farmer profiles)
CREATE TABLE IF NOT EXISTS agros_farmer_crops (
  user_sub   TEXT NOT NULL REFERENCES agros_users(sub) ON DELETE CASCADE,
  crop_id    TEXT NOT NULL,
  crop_bn    TEXT NOT NULL,
  crop_en    TEXT NOT NULL,
  area_dec   INT NOT NULL DEFAULT 0 CHECK (area_dec >= 0),
  PRIMARY KEY (user_sub, crop_id)
);

CREATE INDEX IF NOT EXISTS idx_farmer_crops_lookup
  ON agros_farmer_crops (crop_id, user_sub);

-- 4. Live Harvest Lots (Farm-Gate Marketplace)
CREATE TABLE IF NOT EXISTS agros_harvest_lots (
  id                         TEXT PRIMARY KEY,
  farmer_sub                 TEXT NOT NULL REFERENCES agros_users(sub),
  farmer_name_bn             TEXT NOT NULL,
  farmer_name_en             TEXT NOT NULL,
  district_id                TEXT NOT NULL,
  district_bn                TEXT NOT NULL,
  district_en                TEXT NOT NULL,
  upazila_id                 TEXT NOT NULL,
  upazila_bn                 TEXT NOT NULL,
  upazila_en                 TEXT NOT NULL,
  crop_id                    TEXT NOT NULL,
  crop_bn                    TEXT NOT NULL,
  crop_en                    TEXT NOT NULL,
  quantity_kg                INT NOT NULL CHECK (quantity_kg >= 0),
  grade                      TEXT NOT NULL CHECK (grade IN ('A', 'B', 'C')),
  harvest_date               DATE NOT NULL,
  shelf_life_hours           INT NOT NULL CHECK (shelf_life_hours > 0),
  farm_gate_price_tk         INT NOT NULL CHECK (farm_gate_price_tk > 0),
  traditional_retail_tk      INT NOT NULL CHECK (traditional_retail_tk > 0),
  pesticide_safe             BOOLEAN NOT NULL DEFAULT TRUE,
  verified_by_officer        BOOLEAN NOT NULL DEFAULT FALSE,
  storage_type               TEXT NOT NULL DEFAULT 'farm-gate' CHECK (storage_type IN ('farm-gate', 'union-hub', 'cold-storage')),
  storage_temp_c             NUMERIC(4,1),
  moisture_pct               NUMERIC(4,1),
  harvest_status             TEXT NOT NULL DEFAULT 'available' CHECK (harvest_status IN ('available', 'harvesting-now', 'pre-book')),
  bulk_discount_pct          INT NOT NULL DEFAULT 5 CHECK (bulk_discount_pct BETWEEN 0 AND 25),
  provenance_hash            TEXT NOT NULL,
  status                     TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'pooled', 'in-transit', 'delivered')),
  version                    INT NOT NULL DEFAULT 1,
  created_at                 TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at                 TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Hot-path partial index for active marketplace queries & tuple keyset pagination
CREATE INDEX IF NOT EXISTS idx_lots_active_market
  ON agros_harvest_lots (district_id, crop_id, farm_gate_price_tk, updated_at DESC, id DESC)
  WHERE quantity_kg > 0 AND status IN ('available', 'pooled');

CREATE INDEX IF NOT EXISTS idx_lots_search_trgm
  ON agros_harvest_lots USING GIN ((crop_en || ' ' || crop_bn || ' ' || upazila_en || ' ' || district_en) gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_users_search_trgm
  ON agros_users USING GIN ((name_en || ' ' || name_bn || ' ' || upazila_en || ' ' || district_en) gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_lots_upazila_active
  ON agros_harvest_lots (upazila_id, updated_at DESC)
  WHERE quantity_kg > 0;

CREATE INDEX IF NOT EXISTS idx_lots_farmer
  ON agros_harvest_lots (farmer_sub, updated_at DESC);

-- 5. Direct Chat & Price Negotiation Messages
CREATE TABLE IF NOT EXISTS agros_lot_messages (
  id                 TEXT PRIMARY KEY,
  lot_id             TEXT NOT NULL REFERENCES agros_harvest_lots(id) ON DELETE CASCADE,
  sender_sub         TEXT NOT NULL,
  sender_name        TEXT NOT NULL,
  sender_role        TEXT NOT NULL CHECK (sender_role IN ('buyer', 'farmer')),
  body               TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 1000),
  offer_price_tk     INT,
  offer_qty_kg       INT,
  accepted_price_tk  INT,
  counter_price_tk   INT,
  agreed_qty_kg      INT,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_lot_messages_thread
  ON agros_lot_messages (lot_id, created_at ASC);

-- 6. Customer Orders & Digital Escrow (bKash / Nagad)
CREATE TABLE IF NOT EXISTS agros_orders (
  id                     TEXT PRIMARY KEY,
  lot_id                 TEXT NOT NULL REFERENCES agros_harvest_lots(id),
  buyer_sub              TEXT NOT NULL REFERENCES agros_users(sub),
  farmer_sub             TEXT NOT NULL REFERENCES agros_users(sub),
  buyer_name             TEXT NOT NULL,
  buyer_upazila          TEXT NOT NULL,
  quantity_kg            INT NOT NULL CHECK (quantity_kg > 0),
  unit_price_tk          INT NOT NULL CHECK (unit_price_tk > 0),
  delivery_tier          TEXT NOT NULL CHECK (delivery_tier IN ('local-hub', 'pooled-truck', 'bulk-exchange')),
  delivery_cost_tk       INT NOT NULL CHECK (delivery_cost_tk >= 0),
  total_tk               INT NOT NULL CHECK (total_tk > 0),
  farmer_share_pct       INT NOT NULL CHECK (farmer_share_pct BETWEEN 0 AND 100),
  escrow_status          TEXT NOT NULL CHECK (escrow_status IN ('pending', 'held-bkash', 'held-nagad', 'disputed', 'released', 'refunded')),
  escrow_trx_id          TEXT UNIQUE,
  escrow_funded_at       TIMESTAMPTZ,
  escrow_released_at     TIMESTAMPTZ,
  pipeline_step          INT NOT NULL DEFAULT 1 CHECK (pipeline_step BETWEEN 0 AND 4),
  origin_qr_scanned      BOOLEAN NOT NULL DEFAULT TRUE,
  destination_qr_scanned BOOLEAN NOT NULL DEFAULT FALSE,
  otp_hash               TEXT NOT NULL,
  otp_attempts           INT NOT NULL DEFAULT 0 CHECK (otp_attempts >= 0),
  otp_locked_until       TIMESTAMPTZ,
  idempotency_key        TEXT,
  buyer_rating           INT CHECK (buyer_rating BETWEEN 1 AND 5),
  buyer_review           TEXT,
  version                INT NOT NULL DEFAULT 1,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- A table made before these columns existed gets them here, before the index below needs one.
ALTER TABLE agros_orders ADD COLUMN IF NOT EXISTS escrow_trx_id TEXT;
ALTER TABLE agros_orders ADD COLUMN IF NOT EXISTS escrow_funded_at TIMESTAMPTZ;
ALTER TABLE agros_orders ADD COLUMN IF NOT EXISTS escrow_released_at TIMESTAMPTZ;
ALTER TABLE agros_orders ADD COLUMN IF NOT EXISTS otp_attempts INT NOT NULL DEFAULT 0;
ALTER TABLE agros_orders ADD COLUMN IF NOT EXISTS otp_locked_until TIMESTAMPTZ;
ALTER TABLE agros_orders ADD COLUMN IF NOT EXISTS idempotency_key TEXT;

CREATE INDEX IF NOT EXISTS idx_orders_buyer ON agros_orders (buyer_sub, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_farmer ON agros_orders (farmer_sub, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_escrow_status ON agros_orders (escrow_status, updated_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_idem_key ON agros_orders (idempotency_key) WHERE idempotency_key IS NOT NULL;

-- 7. Krishi Chatal Community Posts & Replies
CREATE TABLE IF NOT EXISTS agros_community_posts (
  id                TEXT PRIMARY KEY,
  author_sub        TEXT NOT NULL,
  author_name_bn    TEXT NOT NULL,
  author_name_en    TEXT NOT NULL,
  author_role       TEXT NOT NULL CHECK (author_role IN ('farmer', 'officer')),
  upazila_id        TEXT NOT NULL,
  upazila_bn        TEXT NOT NULL,
  upazila_en        TEXT NOT NULL,
  category          TEXT NOT NULL CHECK (category IN ('help', 'truck-pool', 'price-pest', 'success')),
  title_bn          TEXT NOT NULL,
  title_en          TEXT NOT NULL,
  body_bn           TEXT NOT NULL,
  body_en           TEXT NOT NULL,
  voice_sec         INT,
  pool_target_kg    INT,
  pool_current_kg   INT DEFAULT 0,
  verified_reply_bn TEXT,
  verified_reply_en TEXT,
  likes             INT NOT NULL DEFAULT 1,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_community_feed
  ON agros_community_posts (upazila_id, category, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_community_feed_keyset
  ON agros_community_posts (created_at DESC, id ASC);

CREATE TABLE IF NOT EXISTS agros_community_replies (
  id           TEXT PRIMARY KEY,
  post_id      TEXT NOT NULL REFERENCES agros_community_posts(id) ON DELETE CASCADE,
  author_sub   TEXT NOT NULL,
  author_name  TEXT NOT NULL,
  author_role  TEXT NOT NULL CHECK (author_role IN ('farmer', 'officer')),
  body         TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 1000),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_community_replies_post
  ON agros_community_replies (post_id, created_at ASC);

-- 8. Crop Watchlist Alerts & Direct Call Logs
CREATE TABLE IF NOT EXISTS agros_watch_alerts (
  id           TEXT PRIMARY KEY,
  user_sub     TEXT NOT NULL REFERENCES agros_users(sub) ON DELETE CASCADE,
  crop_id      TEXT NOT NULL,
  district_id  TEXT NOT NULL,
  max_price_tk INT NOT NULL DEFAULT 120,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_sub, crop_id, district_id)
);

CREATE TABLE IF NOT EXISTS agros_call_logs (
  id          TEXT PRIMARY KEY,
  caller_sub  TEXT NOT NULL,
  farmer_sub  TEXT NOT NULL,
  farmer_name TEXT NOT NULL,
  outcome     TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_call_logs_caller ON agros_call_logs (caller_sub, created_at DESC);

-- 9. Tamper-Evident Append-Only Platform Audit Log (SHA-256 Chain)
-- In production, revoke UPDATE and DELETE on this table from the app DB role:
--   REVOKE UPDATE, DELETE ON agros_audit_log FROM <app_role>;
CREATE TABLE IF NOT EXISTS agros_audit_log (
  seq            BIGSERIAL PRIMARY KEY,
  entity_type    TEXT NOT NULL,
  entity_id      TEXT NOT NULL,
  actor_sub      TEXT NOT NULL,
  actor_role     TEXT NOT NULL,
  action         TEXT NOT NULL,
  payload_sha256 TEXT NOT NULL,
  prev_sha256    TEXT NOT NULL,
  chain_sha256   TEXT NOT NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_entity ON agros_audit_log (entity_type, entity_id, seq DESC);
CREATE INDEX IF NOT EXISTS idx_audit_created_brin ON agros_audit_log USING BRIN (created_at);

-- 10. Idempotency Keys for flaky rural 2G/3G retries (prevents duplicate escrow orders)
CREATE TABLE IF NOT EXISTS agros_idempotency (
  key         TEXT PRIMARY KEY,
  actor_sub   TEXT NOT NULL,
  op          TEXT NOT NULL,
  status_code INT NOT NULL,
  response    JSONB NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_idempotency_created ON agros_idempotency (created_at);

-- Automatic updated_at triggers
DROP TRIGGER IF EXISTS trg_users_updated_at ON agros_users;
CREATE TRIGGER trg_users_updated_at BEFORE UPDATE ON agros_users FOR EACH ROW EXECUTE FUNCTION agros_set_updated_at();

DROP TRIGGER IF EXISTS trg_lots_updated_at ON agros_harvest_lots;
CREATE TRIGGER trg_lots_updated_at BEFORE UPDATE ON agros_harvest_lots FOR EACH ROW EXECUTE FUNCTION agros_set_updated_at();

DROP TRIGGER IF EXISTS trg_orders_updated_at ON agros_orders;
CREATE TRIGGER trg_orders_updated_at BEFORE UPDATE ON agros_orders FOR EACH ROW EXECUTE FUNCTION agros_set_updated_at();
