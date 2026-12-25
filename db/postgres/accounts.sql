-- Agros accounts (api/_accounts.js). Run after agros_platform.sql (it creates agros_audit_log).
-- Passwords are stored only as scrypt hashes ("scrypt$N$r$p$salt$key"). Officers and admins are inserted here by the
-- database owner, never through the sign-up API:
--   INSERT INTO agros_accounts (id, role, name, phone, upazila, status, password_hash, created_at) VALUES (...);
-- where id = accountId(phone, role) from src/engine/accounts.js and password_hash comes from hashPassword() in
-- api/_accounts.js (node -e "import('./api/_accounts.js').then(m => m.hashPassword(process.argv[1]).then(console.log))" '<password>').

CREATE TABLE IF NOT EXISTS agros_accounts (
  id             text PRIMARY KEY,                         -- AC-<10 hex>, from phone + role
  role           text NOT NULL CHECK (role IN ('farmer','buyer','seller','coop','coldstore','driver','bank','officer','admin')),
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
-- What other people see instead of the id: the id is a hash of role + phone, so it can be turned back into the number.
ALTER TABLE agros_accounts ADD COLUMN IF NOT EXISTS public_id text NOT NULL DEFAULT ('p-' || replace(gen_random_uuid()::text, '-', ''));
CREATE UNIQUE INDEX IF NOT EXISTS agros_accounts_public_id ON agros_accounts (public_id);
CREATE INDEX IF NOT EXISTS agros_accounts_queue ON agros_accounts (upazila, created_at) WHERE status = 'pending';
-- Sellers joined on 24 Dec 2026: a table made before that still has the older list of roles.
ALTER TABLE agros_accounts DROP CONSTRAINT IF EXISTS agros_accounts_role_check;
ALTER TABLE agros_accounts ADD CONSTRAINT agros_accounts_role_check CHECK (role IN ('farmer','buyer','seller','coop','coldstore','driver','bank','officer','admin'));
-- Farmers' land details waiting for the office, and the sign-up agent's look for a number used twice.
CREATE INDEX IF NOT EXISTS agros_accounts_land_queue ON agros_accounts (upazila, created_at) WHERE details->'land'->>'state' = 'submitted';
CREATE INDEX IF NOT EXISTS agros_accounts_nid ON agros_accounts (nid) WHERE nid IS NOT NULL;

-- One-time codes (api/_otp.js). Neither the code nor the number is stored, only a keyed hash of each; rows older than
-- two days are deleted when the next code is made.
CREATE TABLE IF NOT EXISTS agros_otp (
  id          text PRIMARY KEY CHECK (char_length(id) = 22),
  target_hash text NOT NULL CHECK (target_hash ~ '^[0-9a-f]{64}$'),
  kind        text NOT NULL CHECK (kind IN ('phone','email')),
  channel     text NOT NULL CHECK (channel IN ('sms','telegram','email','screen')),
  purpose     text NOT NULL CHECK (purpose IN ('signup','reset')),
  code_hash   text CHECK (code_hash IS NULL OR code_hash ~ '^[0-9a-f]{64}$'),
  tries       integer NOT NULL DEFAULT 0 CHECK (tries BETWEEN 0 AND 5),
  expires_at  timestamptz NOT NULL,
  used_at     timestamptz,
  spent_at    timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS agros_otp_target ON agros_otp (target_hash, created_at);
CREATE INDEX IF NOT EXISTS agros_otp_created ON agros_otp (created_at);

-- Seals of the audit log in Bitcoin (api/_anchor.js, engine/merkle.js). Seal n covers the entries after seal n-1 up to
-- to_seq; its root also covers the root before it. `ots` is the OpenTimestamps proof (base64).
CREATE TABLE IF NOT EXISTS agros_anchors (
  n            integer PRIMARY KEY CHECK (n > 0),
  from_seq     bigint NOT NULL,
  to_seq       bigint NOT NULL CHECK (to_seq >= from_seq),
  count        integer NOT NULL CHECK (count > 0),
  prev_root    text NOT NULL CHECK (prev_root ~ '^[0-9a-f]{64}$'),
  top          text NOT NULL CHECK (top ~ '^[0-9a-f]{64}$'),
  root         text NOT NULL UNIQUE CHECK (root ~ '^[0-9a-f]{64}$'),
  state        text NOT NULL DEFAULT 'new' CHECK (state IN ('new','waiting','bitcoin')),
  ots          text,
  block_height integer,
  block_time   timestamptz,
  tried_at     timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now()
);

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

-- Requests between two accounts and what they write to each other (api/_connect.js, rules in src/engine/connect.js).
CREATE TABLE IF NOT EXISTS agros_requests (
  id         text PRIMARY KEY CHECK (id ~ '^cr-[A-Za-z0-9_-]{16}$'),
  kind       text NOT NULL CHECK (kind IN ('truck','storage','crop','supply','loan','help','notice')),
  status     text NOT NULL CHECK (status IN ('sent','offered','accepted','declined','cancelled','done')),
  from_id    text NOT NULL REFERENCES agros_accounts(id) ON DELETE CASCADE,
  to_id      text NOT NULL REFERENCES agros_accounts(id) ON DELETE CASCADE,
  details    jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(details) = 'object'),
  price_bdt  integer CHECK (price_bdt > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  from_read  timestamptz NOT NULL DEFAULT 'epoch',
  to_read    timestamptz NOT NULL DEFAULT 'epoch',
  CHECK (from_id <> to_id)
);
-- A database made before the office could write first ('notice') gets the wider list.
ALTER TABLE agros_requests DROP CONSTRAINT IF EXISTS agros_requests_kind_check;
ALTER TABLE agros_requests ADD CONSTRAINT agros_requests_kind_check CHECK (kind IN ('truck','storage','crop','supply','loan','help','notice'));
CREATE INDEX IF NOT EXISTS agros_requests_from ON agros_requests (from_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS agros_requests_to ON agros_requests (to_id, updated_at DESC);
CREATE TABLE IF NOT EXISTS agros_request_messages (
  id         bigserial PRIMARY KEY,
  request_id text NOT NULL REFERENCES agros_requests(id) ON DELETE CASCADE,
  by_id      text NOT NULL REFERENCES agros_accounts(id) ON DELETE CASCADE,
  text       text NOT NULL CHECK (char_length(text) BETWEEN 1 AND 500),
  at         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS agros_request_messages_thread ON agros_request_messages (request_id, at);
CREATE INDEX IF NOT EXISTS agros_accounts_find ON agros_accounts (role, upazila) WHERE status = 'active';

-- The live map of an agreed truck trip (api/_track.js, rules in src/engine/liveTrip.js). Positions go when the trip ends
-- or after 24 hours; deleting the request or an account deletes them too.
CREATE TABLE IF NOT EXISTS agros_trips (
  request_id text PRIMARY KEY REFERENCES agros_requests(id) ON DELETE CASCADE,
  phase      text NOT NULL DEFAULT 'agreed' CHECK (phase IN ('agreed','to_pickup','at_pickup','to_drop','at_drop')),
  pins       jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(pins) = 'object'),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS agros_trip_fixes (
  request_id text NOT NULL REFERENCES agros_requests(id) ON DELETE CASCADE,
  side       text NOT NULL CHECK (side IN ('customer','driver')),
  at         timestamptz NOT NULL,
  lat        double precision NOT NULL CHECK (lat BETWEEN 20 AND 27),
  lon        double precision NOT NULL CHECK (lon BETWEEN 87.5 AND 93),
  accuracy_m integer NOT NULL CHECK (accuracy_m BETWEEN 0 AND 250),
  PRIMARY KEY (request_id, side, at)
);
CREATE INDEX IF NOT EXISTS agros_trip_fixes_at ON agros_trip_fixes (at);

-- Chakra's memory of a signed-in person's own chats (api/_memory.js, rules in src/engine/chatCloud.js). `head` (title, summary) and
-- `body` (the messages) are locked with AES-256-GCM before they come here. A body is emptied four months after the chat was last
-- used; its short summary stays until the person deletes the chat. Nobody but the account can read a row, the office included.
CREATE TABLE IF NOT EXISTS agros_chakra_chats (
  account_id text NOT NULL REFERENCES agros_accounts(id) ON DELETE CASCADE,
  role       text NOT NULL CHECK (role IN ('farmer','officer')),
  person     text NOT NULL CHECK (person ~ '^[A-Za-z0-9_-]{1,40}$'),
  chat_id    text NOT NULL CHECK (chat_id ~ '^[A-Za-z0-9_-]{3,60}$'),
  head       text NOT NULL,
  body       text,
  n          integer NOT NULL DEFAULT 0 CHECK (n BETWEEN 0 AND 2000),
  rev        integer NOT NULL DEFAULT 1,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (account_id, role, person, chat_id)
);
CREATE INDEX IF NOT EXISTS agros_chakra_chats_old ON agros_chakra_chats (updated_at) WHERE body IS NOT NULL;
