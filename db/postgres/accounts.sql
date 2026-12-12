-- Agros accounts (api/_accounts.js). Run after agros_platform.sql (it creates agros_audit_log).
-- Passwords are stored only as scrypt hashes ("scrypt$N$r$p$salt$key"). Officers and admins are inserted here by the
-- database owner, never through the sign-up API:
--   INSERT INTO agros_accounts (id, role, name, phone, upazila, status, password_hash, created_at) VALUES (...);
-- where id = accountId(phone, role) from src/engine/accounts.js and password_hash comes from hashPassword() in
-- api/_accounts.js (node -e "import('./api/_accounts.js').then(m => m.hashPassword(process.argv[1]).then(console.log))" '<password>').

CREATE TABLE IF NOT EXISTS agros_accounts (
  id             text PRIMARY KEY,                         -- AC-<10 hex>, from phone + role
  role           text NOT NULL CHECK (role IN ('farmer','buyer','coop','coldstore','driver','bank','officer','admin')),
  name           text NOT NULL CHECK (char_length(name) BETWEEN 2 AND 80),
  phone          text NOT NULL CHECK (phone ~ '^01[3-9][0-9]{8}$'),
  upazila        text,                                     -- national id, e.g. dhaka-dhamrai; NULL only for admin
  nid            text CHECK (nid IS NULL OR nid ~ '^([0-9]{10}|[0-9]{13}|[0-9]{17})$'),
  details        jsonb NOT NULL DEFAULT '{}'::jsonb,
  payout         jsonb,                                    -- { kind: bkash|nagad|rocket|upay|bank, account }
  status         text NOT NULL CHECK (status IN ('pending','active','rejected','suspended')),
  password_hash  text NOT NULL CHECK (password_hash LIKE 'scrypt$%'),
  failed_count   integer NOT NULL DEFAULT 0,
  locked_until   timestamptz,
  created_at     timestamptz NOT NULL DEFAULT now(),
  reviewed_by    text,
  review_note    text,
  reviewed_at    timestamptz,
  UNIQUE (phone, role),
  CHECK (role = 'admin' OR upazila IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS agros_accounts_queue ON agros_accounts (upazila, created_at) WHERE status = 'pending';

-- Rate-limit counters, used when Upstash is not set (api/_accounts.js dbRateLimit). Key = scope + a hash of the IP.
CREATE TABLE IF NOT EXISTS agros_rate_limits (
  key        text PRIMARY KEY CHECK (char_length(key) <= 80),
  count      integer NOT NULL,
  window_end timestamptz NOT NULL
);

-- FosolSetu desk records (api/_trade.js): each row belongs to one account and holds one engine state object
-- (engine/deskRecords.js decides which kinds a role may keep and checks the shape before any write).
CREATE TABLE IF NOT EXISTS agros_desk_records (
  id         text PRIMARY KEY CHECK (id ~ '^(pool|store|trip|escrow|lot)-[a-z0-9]{8,9}-[a-z0-9]{6}$'),
  owner_id   text NOT NULL REFERENCES agros_accounts(id) ON DELETE CASCADE,
  kind       text NOT NULL CHECK (kind IN ('pool','store','trip','escrow','lot')),
  data       jsonb NOT NULL CHECK (pg_column_size(data) <= 65536),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS agros_desk_records_owner ON agros_desk_records (owner_id, kind, updated_at DESC);

-- Bazar (api/_bazar.js, engine/bazar.js): crop posts by farmers and co-ops, offers by checked buyers.
-- The photo is a small JPEG/WebP data URL made in the browser (at most 160 000 characters).
CREATE TABLE IF NOT EXISTS agros_bazar_posts (
  id               text PRIMARY KEY CHECK (id ~ '^bp-[a-z0-9]{8,9}-[a-z0-9]{6}$'),
  owner_id         text NOT NULL REFERENCES agros_accounts(id) ON DELETE CASCADE,
  owner_name       text NOT NULL,
  owner_role       text NOT NULL CHECK (owner_role IN ('farmer','coop')),
  upazila          text NOT NULL,
  crop             text NOT NULL CHECK (char_length(crop) BETWEEN 2 AND 40),
  qty_kg           integer NOT NULL CHECK (qty_kg > 0),
  left_kg          integer NOT NULL CHECK (left_kg >= 0 AND left_kg <= qty_kg),
  price_bdt_per_kg numeric(10,2) NOT NULL CHECK (price_bdt_per_kg > 0),
  ready_on         date,
  photo            text CHECK (photo IS NULL OR char_length(photo) <= 160000),
  note             text NOT NULL DEFAULT '' CHECK (char_length(note) <= 400),
  status           text NOT NULL CHECK (status IN ('open','sold','closed')),
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS agros_bazar_posts_open ON agros_bazar_posts (status, created_at DESC);
CREATE INDEX IF NOT EXISTS agros_bazar_posts_upz ON agros_bazar_posts (upazila, created_at DESC);
CREATE TABLE IF NOT EXISTS agros_bazar_offers (
  id               text PRIMARY KEY CHECK (id ~ '^bo-[a-z0-9]{8,9}-[a-z0-9]{6}$'),
  post_id          text NOT NULL REFERENCES agros_bazar_posts(id) ON DELETE CASCADE,
  buyer_id         text NOT NULL REFERENCES agros_accounts(id) ON DELETE CASCADE,
  buyer_name       text NOT NULL,
  qty_kg           integer NOT NULL CHECK (qty_kg > 0),
  price_bdt_per_kg numeric(10,2) NOT NULL CHECK (price_bdt_per_kg > 0),
  message          text NOT NULL DEFAULT '' CHECK (char_length(message) <= 300),
  status           text NOT NULL CHECK (status IN ('pending','accepted','declined','withdrawn')),
  note             text,
  created_at       timestamptz NOT NULL DEFAULT now(),
  answered_at      timestamptz
);
CREATE INDEX IF NOT EXISTS agros_bazar_offers_post ON agros_bazar_offers (post_id, created_at);
CREATE INDEX IF NOT EXISTS agros_bazar_offers_buyer ON agros_bazar_offers (buyer_id, created_at DESC);
