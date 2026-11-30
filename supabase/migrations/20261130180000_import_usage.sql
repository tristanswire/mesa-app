-- Rate-limit ledger for the import-recipe Edge Function: one row per accepted
-- import request. The function counts rows per device and per IP over rolling
-- windows (1 minute, 24 hours) before doing any fetch or model call.
--
-- Only the function touches this table, using the service role (which bypasses
-- RLS). RLS is on with no policies, and table privileges are revoked from the
-- client roles, so the anon key can neither read nor write it.

create table if not exists public.import_usage (
  id bigint generated always as identity primary key,
  device_id text not null,
  ip text,
  created_at timestamptz not null default now()
);

create index if not exists import_usage_device_id_created_at_idx
  on public.import_usage (device_id, created_at);

create index if not exists import_usage_ip_created_at_idx
  on public.import_usage (ip, created_at);

alter table public.import_usage enable row level security;

revoke all on table public.import_usage from anon, authenticated;
