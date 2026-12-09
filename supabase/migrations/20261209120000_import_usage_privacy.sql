-- Privacy round for the import-recipe rate-limit ledger.
--
-- 1. No raw IPs. The per-IP limit now counts ip_hash, an HMAC-SHA256 of the
--    caller's IP keyed by the function's IP_HASH_SECRET (never the IP itself).
--    The ip column is dropped, and every raw IP stored so far goes with it.
-- 2. Two-day retention. The function deletes rows older than 2 days after
--    every insert (usage.ts, pruneOldUsage); the created_at index keeps that
--    delete cheap. This migration removes the backlog once. No pg_cron.
--
-- Rows left after this: (device_id, ip_hash, created_at). device_id is the
-- app's random install UUID. Existing rows get ip_hash null, which only means
-- they don't count toward anyone's per-IP limit; they age out within 2 days.
--
-- RLS stays on with no policies and the client roles stay revoked (see
-- 20261130180000_import_usage.sql): only the function's service role reads or
-- writes this table.

alter table public.import_usage add column if not exists ip_hash text;

drop index if exists public.import_usage_ip_created_at_idx;
alter table public.import_usage drop column if exists ip;

create index if not exists import_usage_ip_hash_created_at_idx
  on public.import_usage (ip_hash, created_at);

create index if not exists import_usage_created_at_idx
  on public.import_usage (created_at);

delete from public.import_usage where created_at < now() - interval '2 days';
