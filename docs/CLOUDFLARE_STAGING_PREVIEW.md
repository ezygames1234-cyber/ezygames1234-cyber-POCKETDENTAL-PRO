# POCKETDENTAL PRO — Cloudflare staging preview

This preview configuration is deliberately separate from the existing production Worker.

## Architecture

- Existing application development remains Next.js 15.
- Cloudflare preview uses the OpenNext adapter.
- `web/wrangler.jsonc` targets the separate Worker `pocketdental-pro-preview`.
- The normal `npm run build` and existing production Workers Builds settings are not changed by the preview configuration.
- GitHub Actions validates both the regular Next.js build and the OpenNext Cloudflare build. CI does not deploy either Worker.

## Required staging-only configuration

Before deploying the preview Worker, configure these values for the preview build/runtime using Cloudflare's dashboard or local untracked environment files:

- `NEXT_PUBLIC_SUPABASE_URL`: staging Supabase URL only (`https://fhbhmozmjqtqkvaoflgy.supabase.co`).
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: staging project's publishable key only.
- `NEXT_PUBLIC_SITE_URL`: preview Worker URL after it is created.

Never use the production Supabase URL, production service-role key, or production database password in this preview. Never commit `.env.local`, `.env.*.local`, `.dev.vars`, or secret values.

A publishable key is designed for client use, but it must still belong to the staging project here. Do not put a Supabase secret/service-role key in any `NEXT_PUBLIC_*` variable.

## Preview commands

From the `web` directory, after installing dependencies and configuring staging-only environment values:

- `npm run cf:build` — builds the Cloudflare/OpenNext artifact without deploying.
- `npm run cf:preview` — builds and starts a local Wrangler preview.
- `npm run cf:deploy-preview` — deploys only the separately named `pocketdental-pro-preview` Worker.

Do not run `cf:deploy-preview` until the preview Worker has staging-only Supabase values and access protection is enabled. Use synthetic patients and synthetic radiographs only. No production database migration is performed by these commands.

## Release safety

- Do not change the existing production Worker name, bindings, secrets, or Workers Builds commands as part of preview setup.
- Do not merge PR #4 or deploy production until clinical acceptance tests pass.
- `web/supabase/config.toml` defines a named `staging` remote only; it does not configure production.
- Supabase migrations must be dry-run with `supabase db push --dry-run --remote=fhbhmozmjqtqkvaoflgy` from `web/` and reviewed before application. Never run a plain linked `db push`.

## Clinical history retention safeguard

Migration `0027_tooth_surface_item_event_history.sql` stores immutable tooth-surface event history with patient, practice, and actor UUID snapshots, deliberately without foreign keys. This prevents a patient/practice deletion cascade from erasing history or being blocked by the append-only trigger. Patient records should be archived rather than hard-deleted in normal clinic workflows. Before any real-patient deployment, the clinic's retention, correction, export, and lawful-erasure policy must be reviewed; this technical safeguard does not itself define a legal retention period. Migration 0027 has not been applied to staging or production.
