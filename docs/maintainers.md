# Thuyen's Office: maintainable engineering layout

## Runtime boundaries

```mermaid
flowchart TD
  S[src/server.js - HTTP local] --> ST[src/local/state-store.js]
  S --> L[src/local/legacy-api.js]
  S --> P[src/local/static-api.js + public-routes.js]
  P --> BLD[scripts/build-studio-preview.mjs - same allowlist]
  S --> G[src/v3/gateway.js - composition]
  G --> H[src/v3/mcp-http.js]
  H --> T[src/v3/tool-catalog.js + tool-service.js]
  G --> O[src/v3/owner-api.js]
  G --> M[src/v3/media-api.js]
  G --> W[src/v3/local-worker.js]
  T & O & M & W --> D[src/v3/core.js + production.js]
  M & W --> Q[src/v3/storage-quota.js]
  M & W --> F[src/v3/media.js - FFmpeg]
  C[src/cloud/worker.js - separate staging deployment] --> R[remote-mcp.js / oauth.js]
  R --> A[firestore-read.js / firestore.js]
  X[src/cloud/worker-cli.js - explicit single tick] --> J[queue.js / firestore-jobs.js]
  X --> B[r2.js / r2-repository.js / verify-asset.js]
```

| Layer | Responsibility | Must not do |
| --- | --- | --- |
| Local composition | Wire trusted dependencies, scopes, scheduling | Model calls, business rules in route handlers |
| MCP catalog + HTTP | Stable 24 local tool schemas (23 original + factory), JSON-RPC | Owner-only approvals, arbitrary file I/O |
| Tool service | Authorize project context; call domain | Bypass review, spend funds |
| Domain | State transitions, immutable versions, approvals | HTTP, FS, network |
| Owner API | Validate human confirmations, digest, evidence | Grant AI owner access |
| Media / worker | Private byte operations, extract evidence, assemble | Generate music/video or call paid providers |
| State store | Serialize transactions and atomic durable persistence | Concurrent writers from separate processes |
| Cloud gateway | Authenticate resource-bound OAuth, tenant-read adapter | Local legacy proxy, arbitrary writes |
| External cloud worker | Explicit scoped one-tick execution | Continuous polling or direct payments |

## Development and release

1. Read [project map](project-map.md), run `npm run inventory`, `npm run preflight` and `npm run check`.
2. Run `npm test`. Tests use synthetic media and no hosted credentials.
3. CI also provisions the local Firestore emulator. Do not claim hosted
   verification from local fixtures. For an exact emulator command, see
   [staging runbook](cloud-staging-runbook.md).
4. Work on an isolated branch, inspect diff, run CI before merging.
5. Never commit `.env`, media, access tokens or service account keys.
6. Deploy the five cloud gateway modules independently. Keep Cloudflare
   workers.dev and previews disabled until keyless/OAuth acceptance.
7. Back up the private local data folder while the server is stopped before
   migrations. Run exactly one local server per data directory.

## Windows development host

Node >=20, Git, FFmpeg and FFprobe are required for the local pipeline.
Google Cloud CLI is optional, needed only by the explicitly authorized
external staging worker. Use official or verified package sources, avoid
admin-wide installs; for the portable Cloud SDK, put its bin folder on PATH
for the specific worker process only. The owner authorizes Google sign-in.
Cloud ticks remain disabled unless the isolated acceptance run is approved.

For the owner-only local studio, run `npm.cmd run start:local` and use the
private terminal token. No MCP connection is required.

To start the authenticated local UI with optional local MCP from a Windows PowerShell terminal in
the repository (without committing or persisting tokens):

```powershell
$env:MCP_TOKEN = node -p "require('node:crypto').randomBytes(32).toString('hex')"
$env:OWNER_TOKEN = node -p "require('node:crypto').randomBytes(32).toString('hex')"
npm.cmd run preflight
# Read the owner token only in your own terminal, never send it to the agent.
Write-Host $env:OWNER_TOKEN
npm.cmd start
```

Open `http://127.0.0.1:3000/v3` and enter the owner token in the owner
console. The separate MCP token should only be configured in a trusted local
MCP client. Stop with Ctrl+C; tokens are session-scoped. Do not expose this
localhost server to the Internet or proxy it to ChatGPT.

## Production operator retry

When a job is dead, the owner can use the console retry button or send
`POST /api/v3/owner/retry_job` with JSON
`{"jobId":"<existing job ID>","confirmed":true}` and owner authentication.
A retry retains the job ID, records an audit event, and resets the normal
three-attempt cycle. At most three manual retries; stale scene or assembly
versions are rejected. An unavailable FFmpeg health check does not consume
the job's attempts. No external paid generation is triggered.

## Known boundaries

The local JSON store is intentionally single-process; multi-process locking,
crash-orphan cleanup and full remote local-tool parity are not implemented.
Media verification is integrity evidence, not AI visual quality inference.
R2/Queue cloud acceptance, resource-bound OAuth, keyless IAM and live ChatGPT
registration remain explicit gates. Do not export a bearer token or relax
authentication to make an integration appear operational.
