-- SmartLand land applications: the tables api/land.js reads and writes (Postgres 15+, e.g. Neon).
-- Apply once:  psql "$DATABASE_URL" -f db/postgres/land.sql
-- Designed for a large public audience: every list query is by an indexed column, ids are text, rows are small.

create table if not exists land_accounts (
  sub         text primary key,              -- Auth0 subject (verified from the token, never from the request body)
  name        text not null check (length(name) between 2 and 80),
  email       text not null,
  phone       text,
  role        text not null default 'farmer' check (role in ('farmer')),  -- officers are NOT self-registered
  upazila     text not null,
  union_id    text,
  created_at  timestamptz not null default now()
);

-- Officers are added by an administrator after checking their posting; the app never lets anyone make themselves one.
create table if not exists land_officers (
  sub        text primary key,
  upazila    text not null,
  added_by   text not null,
  added_at   timestamptz not null default now(),
  active     boolean not null default true
);

create sequence if not exists land_app_seq;

create table if not exists land_applications (
  id             text primary key,             -- SL-YYYY-NNNNN-C (engine/landApplication.js applicationId)
  applicant_sub  text not null references land_accounts(sub),
  office_upazila text not null,
  status         text not null,
  doc            jsonb not null,               -- the whole application as engine/landApplication.js builds it
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index if not exists land_apps_office on land_applications (office_upazila, status, updated_at desc);
create index if not exists land_apps_applicant on land_applications (applicant_sub, updated_at desc);
-- Duplicate-claim lookups (verifier rule V7) by mouza + JL + dag.
create index if not exists land_apps_claim on land_applications ((lower(doc->'claim'->>'mouza')), (doc->'claim'->>'jl'), (doc->'claim'->>'dag'));

-- Append-only audit: the API only inserts. Revoke update/delete from the app's role in production:
--   revoke update, delete on land_audit from <app_role>;
create table if not exists land_audit (
  app_id   text not null references land_applications(id),
  seq      int  not null,
  at       timestamptz not null,
  by_sub   text not null,
  role     text not null,
  action   text not null,
  from_st  text,
  to_st    text not null,
  reason   text,
  sha256   text not null,                      -- sha256(previous sha256 | this entry), a tamper-evident chain
  primary key (app_id, seq)
);
