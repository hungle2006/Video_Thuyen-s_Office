# Cloud V3 staging: acceptance gates and operating procedure

This branch adds real implementation building blocks, **not a live cloud
deployment**. Local cumulative acceptance: `npm ci --prefix tools/sql-test
&& npm test` (27 tests, including 4 PostgreSQL suites/tests). Existing local Node/FFmpeg V3.1 remains the default. Never use
an unrelated database, bucket, Worker or queue to make a staging test pass.
Never publish private media or expose a server credential to a browser/agent.

## Scope and transport

- PostgreSQL migration under `supabase/migrations/`, tenant RLS and restricted
  service-role procedures. Run actual PGlite PostgreSQL tests before staging;
  PGlite is a local engine, not hosted Supabase or PostgREST verification.
  The integrated test sends actual application adapter arguments to the local
  SQL procedures through a synthetic PostgREST boundary and processes a
  real SHA-256 fixture; no network provider is credited as live.
- `src/cloud/worker.js`: stateless HTTPS MCP protected-resource gateway,
  cryptographic token checks, **two read-only tools**. Requires a real OAuth
  authorization server/client supporting the required resource audience.
  `docs/cloud-oauth-gateway.md` specifies the configuration and live checks.
- `src/cloud/r2.js`: bounded private S3/R2 upload transport and verification
  service; use dedicated narrow data-plane credentials and database
  reservations. No public bucket or arbitrary key.
- `src/cloud/queue.js`: Cloudflare Queue REST push/pull and durable outbox
  dispatch; SQL lease fencing is authoritative. Only job/project UUIDs and
  input SHA-256 go into messages. A worker never acknowledges before a durable
  completion or failure transition (including transactional retry outbox).
  A timed-out or fenced-off worker cannot publish its completion receipt.
- `src/cloud/verify-asset.js`: first bounded job implementation rehashes
  a previously verified private asset, cross-checking project/asset/ETag/length/
  MIME/digest. It does NOT run FFmpeg, voice transcription, paid model requests,
  arbitrary commands, or publication. Local full video assembly remains in
  existing V3.1; do not advertise remote parity.
- `src/cloud/worker-cli.js`: explicit one-tick invocation, disabled by default.
  Use external scheduling only after deployment approval and measured quotas.
  No background daemon, auto-poll, provider billing, or CI network calls.

## Prerequisites (owner action / live resource access)

1. Choose an **isolated authorized Supabase staging project**. Confirm the
   organization's project availability and costs, the Data API route, and
   connection permission. Use existing project only with explicit owner
   identification and approval; otherwise obtain a dedicated project within a
   confirmed free allowance. Apply migration only there, then inspect RLS,
   exact role grants, RPC restrictions, advisors, and database history.
   Do not blindly migrate application JSON/media; dry-run and compare counts,
   checksum, version, lineage and approval receipts first.
2. Identify the authorized Cloudflare account and verify current billing plan,
   account-wide usage and limits. Queue free allowance is shared across an
   account, and R2 is usage-metered; a free tier is NOT a spending cap. Do not
   activate paid subscription or upload real media during staging. Create a
   new dedicated test bucket only after verifying allocation; keep R2 public
   dev mode and custom domains disabled. Use restricted credentials. Add
   lifecycle abort of incomplete multipart uploads and explicit reconciliation
   of reserved orphan objects. Do not expire accepted media.
3. Create a dedicated Queue and dead-letter Queue; configure the queue HTTP
   pull consumer on the dashboard/API with bounded retries and retry delay
   (never change unrelated consumer configurations). Use scoped account Queue
   read+write credentials, not a global API key.
4. Configure a dedicated compatible OAuth server, real client registration,
   HTTPS canonical MCP URL and signing keys. Map verified issuer/subject to
   exact Supabase user, project membership and read role through an
   administrative workflow, never self-declared in requests. Deploy the
   read-only Worker to staging only, with secrets and redacted logs. Confirm
   protected-resource metadata, invalid token response, valid signed token,
   project membership and revoked/deactivated actor behavior.
5. Register the actual staging URL in ChatGPT custom connector settings,
   complete OAuth consent as the owner, perform discovery and read-only calls,
   record sanitized result counts for synthetic data and test nonmember
   denial. Do not use the Windows Pulse Tunnel as a substitute for cloud
   OAuth acceptance or claim a mock token counts as actual user login.

## Explicitly run one tick

With all prerequisites independently checked and synthetic data queued:
```
THUYEN_CLOUD_TICK=enabled node src/cloud/worker-cli.js dispatch
THUYEN_CLOUD_TICK=enabled node src/cloud/worker-cli.js consume
```

Set required variables as **host secrets**, not committed config.
Dispatch processes at most four outbox entries; consume pulls at most one
message. Acknowledge exact provider receipt counters; ambiguous network
errors remain recoverable via outbox and queue leases. Set up a separate
operational budget for scheduling; a free-tier allowance alone does not
guarantee zero spend. Queue distribution tests must include duplicate
delivery, database completion with failed queue acknowledgement, expired lease,
dead-letter and outbox recovery across worker restart.

## Definition of live acceptance

- SQL migrations applied in authorized staging; actual PostgREST positive/
  negative tenant tests and advisors, no unexpected grants.
- Private R2 authenticated transfer of only synthetic fixture, byte and digest
  evidence, negative cross-project/multipart/tamper tests, public URL denied.
- Cloudflare Queue real send/pull/fenced completion/duplicate and retry
  receipts; no lingering jobs or provider work.
- Real ChatGPT connector registration and live OAuth read calls to HTTPS
  resource. User approval before broader tool scopes and production rollout.
- No real film content or paid service until budget explicitly approved. Cost
  ledger reservation/settlement and orphan recovery/cleanup are not implemented;
  do not enable provider generation, live upload routes or real media handling.

Verified official references: [Queue pull consumers](https://developers.cloudflare.com/queues/configuration/pull-consumers/),
[Queues free plan](https://developers.cloudflare.com/changelog/post/2026-02-04-queues-free-plan/),
[R2 pricing](https://developers.cloudflare.com/r2/pricing/),
[Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security),
[MCP authorization](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization).
