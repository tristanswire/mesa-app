# Deploying the privacy round

This round makes the server keep almost nothing:

- The only server data left is rate-limit rows (install ID, hashed IP, time), kept for 2 days.
- Logs carry no user content and no identifiers.
- Recipe pictures move onto the phone.

Do the steps in this order. Steps 2 and 3 belong together: between them, imports fail (see the note under step 2).

Before you start, the Supabase CLI must be logged in and linked to the production project:

```bash
supabase login
```

```bash
supabase link --project-ref <your-project-ref>
```

Run everything below from the repository root.

---

## 1. Generate and set `IP_HASH_SECRET`

This generates a random 32-byte secret and stores it on the project without printing it:

```bash
supabase secrets set IP_HASH_SECRET="$(openssl rand -hex 32)"
```

Check that it's there. The list shows a digest, not the value:

```bash
supabase secrets list
```

You don't need to keep a copy. If it's ever lost or changed, everyone's per-IP count resets, which is harmless. If the secret is missing, the function skips the per-IP limit and logs one warning. It never falls back to storing raw IPs.

## 2. Push the migration

Preview first. It should list only `20261209120000_import_usage_privacy.sql`:

```bash
supabase db push --dry-run
```

```bash
supabase db push
```

The migration:
- adds `ip_hash`
- drops the `ip` column, which deletes every stored raw IP
- adds the `created_at` and `(ip_hash, created_at)` indexes
- deletes rows older than 2 days

> **Imports fail from here until step 3 finishes.** The deployed function still writes the `ip` column, so every import gets "Mesa's recipe service is temporarily unavailable" (a 503). Run step 3 straight away.

## 3. Deploy the `import-recipe` function

```bash
supabase functions deploy import-recipe
```

`verify_jwt = true` comes from `supabase/config.toml`, so it stays on.

**Check it** in the dashboard's SQL editor. It should list `id`, `device_id`, `created_at` and `ip_hash`, with no `ip`:

```sql
select column_name from information_schema.columns
where table_schema = 'public' and table_name = 'import_usage';
```

The oldest row should be no more than 2 days old:

```sql
select count(*), min(created_at) from public.import_usage;
```

Then import any recipe from a link on any build, and open **Edge Functions → import-recipe → Logs**:
- You should see `[import-recipe] import mode=url …` and `model call … tokensIn=… costUsd=…`.
- If a fetch failed, its line shows a host such as `host=www.example.com`. You should never see a full URL, an IP or a UUID.

## 4. Open the new app build once

Install the build that contains this round. Open it once on Wi-Fi and leave it open for a minute.
- In the background, it moves every recipe picture that still lives in the `recipe-images` bucket onto the phone.
- A picture that fails to download is retried on the next launch, so open it again if you were offline.

**Check it:**
- Recipes imported before the change still show their pictures.
- Turn on Airplane Mode, force-quit the app and reopen it. The old pictures should still show.
- Import a new recipe from a link. Its picture should show, and should still show in Airplane Mode.

Do this on every device whose old pictures you want to keep, before step 5. Once the bucket is deleted, any copy that hasn't moved is gone: those recipes show the placeholder, and the app stops trying.

## 5. Empty and delete the `recipe-images` bucket

In the Supabase dashboard:

1. Go to **Storage → recipe-images**.
2. Select all files and delete them. Repeat if the list is paged.
3. Open the bucket's **⋯** menu and choose **Delete bucket**.

Nothing in the new function or app writes to Storage, so nothing recreates it.

---

## After deploying

- **Build 14 and older builds:**
  - After step 3, they get `imageBase64` in place of an image URL, which they don't understand. New link imports on those builds show the placeholder picture. Recipes themselves import normally.
  - Their old pictures keep working until step 5. After that, they show placeholders.
- **Logs from before the deploy** still contain what the old function logged (URLs, and the device ID and IP on rate-limited requests). They expire on Supabase's normal log retention for your plan. Nothing in this round deletes them early.
- **Response size:** a link import with a picture can now be up to about 6.7 MB: a 5 MB image as base64, plus the recipe. Most are a few hundred KB.
