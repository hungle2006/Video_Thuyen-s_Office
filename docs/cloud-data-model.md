# Cloud database / deployment design — migration candidate, NOT applied remotely

The current persisted implementation is atomic local JSON with a lazy V3.1
project migration, not Supabase. The V3 cloud migration candidate is now implemented at
`supabase/migrations/20261227045354_thuyen_v3_cloud_core.sql`, with 26 RLS tables
and tested membership, immutable evidence, transactional outbox, lease fencing,
and private upload reservation. It was executed using the PGlite PostgreSQL
engine in local tests, **not applied to hosted Supabase**. No R2
bucket was created, no Cloudflare deployment ran, and no OAuth connector was
configured. Local tests exercise PostgreSQL policy behavior; they do not prove hosted
Supabase/PostgREST behavior, actual OAuth authorization, cloud R2 or Queue.
See [cloud staging runbook](cloud-staging-runbook.md). Cost reservation and
trusted orphan cleanup remain outstanding, so paid/provider jobs stay disabled.

## Normalized target (schema under a dedicated project namespace)
All tenant tables use project_id and composite FKs (project_id, parent_id)
against UNIQUE(project_id, id); this avoids cross-tenant asset/shot references.
Project membership uses an authenticated, database-owned membership table,
never user-editable JWT user_metadata. Use UUID PKs, timestamptz, explicit
foreign keys, bounded payloads, integer credit/USD micro amounts, and
indexes on composite FKs and state/lease scheduling fields.

| Entity | Keys/relations & invariant |
|---|---|
| projects | owner_id references auth.users; unique UUID |
| project_members | (project_id,user_id) unique; owner/editor/reviewer/reader role |
| series | project_id, title; per-project series ID |
| episodes | composite series FK; phase, budget, revision |
| characters | project-scoped identity, stable name key |
| character_references | composite character and verified asset FKs |
| voice_profiles | character FK, successive version, provenance + consent |
| environments / props | project identity + immutable revision references |
| world_events | episode FK, event time, observed time, supersedes event |
| scripts / script_versions | episode FK; unique version; frozen document hash |
| storyboards | episode FK plus exact script_version_id |
| shots / shot_versions | storyboard FK, shot order; immutable version + asset FK |
| assets | private unique object key, bytes, SHA-256, media format/verification |
| production_packages | immutable script/shot/reference snapshot + digest |
| quality_reviews | exact shot_version, successful inspection job, observable evidence |
| revision_requests | exact reviewed version; time range, severity, correction |
| production_jobs | unique idempotency key, attempts, fenced lease, input hash, progress |
| cost_ledger | append-only reserve/settle/release/manual, exact idempotency key |
| approvals | owner + typed immutable target + target SHA, expiry/revocation |
| audit_events | append-only request ID, event type, timestamp; no secrets |
| learning_memory | episode/project scope, provenance, versioned lessons |

## Transaction and RLS requirements before cloud acceptance

Use explicit GRANTs; apply RLS on every table, default deny anon,
SELECT only membership-scoped data, and role-specific INSERT/UPDATE with
both USING/WITH CHECK. Owner-only approvals and spending. Do not expose the
service_role secret. Prefer SECURITY INVOKER; if an internal membership lookup
must use SECURITY DEFINER, restrict its search_path, validate auth.uid(),
revoke PUBLIC execute and place it in a non-exposed schema. Avoid direct
client write access to budget ledger/approved-version tables. Approved rows
are append-only; mutable drafts use compare-and-swap revision checks.

A durable worker uses transactionally claimed job rows, lease heartbeat and
fencing tokens. The exact version/hash and lease token must match completion;
output rows commit before queue acknowledgment. Unique requests,
transactional outbox, bounded retries/dead-letter, safe cancellation.
Budget claim uses a locked episode row and transactionally reserves amounts,
returns idempotent receipt and never submits on unapproved spend. Manual
local ledger is not an external spend enforcement mechanism.

## Hosted migration plan (not yet run against hosted Supabase)

1. Confirm a separate authorized Supabase dev project and a backup of current
   JSON/media. Keep the existing local app operational.
2. Generate migration using installed/pinned Supabase CLI; current CLI v3 is
   local by default. Apply to isolated Supabase dev DB, inspect grants/RLS
   advisors before creating production migration history.
3. Import stable project/episode/asset IDs from V3.1; map local series title to
   a real series row. Verify existing hashes, preserve approval provenance.
   Missing historical approved snapshots need explicit owner re-review;
   do not silently backdate approvals.
4. Test positive/negative owner/editor/reviewer/reader/member/anon RLS,
   cross-project composite FKs, concurrent compare-and-swap, ledger race,
   duplicate job and stale-worker fencing. Compare row counts, media hashes,
   budgets, exact package digests and rollback on mismatches.
5. Use a private R2 bucket for objects, short-lived presigned URLs scoped to
   object/method, multipart upload with reservation and completion checks,
   explicit SHA-256 and MIME validation, orphan cleanup reviewed separately.
   Keep large media out of Worker/Vercel response proxy.
6. Deploy remote MCP only after OAuth authorization server/resource metadata,
   issuer/audience/scope verification, live token/tenant tests and actual
   connector registration. Vault secrets only in server env. HTTPS required.
7. Deploy Vercel console, Cloudflare Worker/Queues/Workflows and separately
   authorized CPU FFmpeg worker; stop at any unexpected billable setting.
8. Cutover requires owner approval with verified rollback/backup; no
   automatic provider generation, external payment or publication.

Primary references:
- [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security)
- [Supabase change log](https://supabase.com/changelog.md) (reviewed 2026-12-27)
- [MCP HTTP transport](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports)
- [MCP authorization](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization)
- [Cloudflare presigned URLs](https://developers.cloudflare.com/r2/api/s3/presigned-urls/)
- [Cloudflare Queues](https://developers.cloudflare.com/queues/)
