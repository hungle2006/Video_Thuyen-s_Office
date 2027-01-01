# Thuyen’s Office — single project map

This is the current source inventory and maintenance entry point, not a
claim of live hosted acceptance. Historical version documents remain
available; older “MVP” notes describe the feature set at that time.

## Runtime topology

```mermaid
flowchart LR
  P[Public static Studio] --> D[Browser draft]
  P -. explicit JSON handoff .-> O[Local owner console]
  M[Local scoped MCP] --> G[Local gateway]
  O --> G
  G --> W[Shared production domain]
  W --> S[Private JSON store]
  W --> Q[Local FFmpeg job worker]
  Q --> A[Private media and delivery]
  W -. manually approved package .-> F[External Flow / Modal]
  F -. owner-supplied clip .-> Q
  R[Private archive metadata] --> O
  C[Cloud staging OAuth MCP] --> T[Tenant-scoped Firestore reads]
  X[Explicit cloud worker tick] --> Y[Firestore jobs / Queue / private R2]
  CI[CI test receipt] -. opaque event .-> N[Owner-approved follow-up]
```

## Module inventory

| Area | Source of truth | Actual role |
| --- | --- | --- |
| HTTP composition | `src/server.js`, `src/local/http.js` | localhost listener, origin/rate checks, routing, shutdown |
| Legacy compatibility | `src/domain.js`, `src/local/legacy-api.js` | manual trend/project dashboard; existing API/data shape |
| Static surface | `src/local/public-routes.js`, `src/local/static-api.js` | explicit 9-page local route catalog; matching Vercel sample allowlist |
| Browser Studio | `public/studio*.js`, `public/studio.html`, `public/studio.css` | workbench draft and optional local connection; no synced private state |
| Owner and MCP | `src/v3/gateway.js`, `owner-api.js`, `mcp-http.js`, `tool-catalog.js`, `tool-service.js` | owner gates and 24 typed local MCP tools; separate credentials |
| Project & episode | `src/v3/core.js`, `production.js`, `src/local/state-store.js` | IDs, versions, approvals, local transaction & persistence |
| Specify/Clarify and sources | `src/v3/factory/`, `planning/` | evidence, 12 pipeline profiles, source rights and immutable brief |
| Series and continuity | `src/v3/series/`, `characters/`, `hybrid/` | series bible, pinned character versions, drama and shot plans |
| Art and animation | `src/v3/art/`, `animation/`, `scripts/art/`, `scripts/animation/`, `scripts/characters/` | original kits, preview animation, offline Blender build recipes |
| Dialogue | `src/v3/dialogue/`, `scripts/rhubarb-cues.mjs` | timed WAV metadata, continuity, SRT; no automatic speech generation claim |
| Media/QA | `src/v3/media*.js`, `src/v3/quality/`, `local-worker.js`, `storage-quota.js` | local FFmpeg, actual probing, evidence frames, assembly and checksum |
| Revision skill | `skills/film-production-recipes/`, `skills/horror-reuse-first/`, `src/v3/production-recipes/` | reusable production rules, spending/retry/completion gating |
| Editorial interchange | `src/v3/editorial/`, `tools/otio/` | approved cut manifest, optional verified OTIO export |
| OSS toolkit | `skills/film-production-oss/` | QA, editorial exchange, optional phonetic cues |
| Private archive | `src/v3/archive/`, `public/archive.*` | owner-only archive metadata, preview/hash/import; not a public file library |
| Cloud staging | `src/cloud/`, `firestore.rules`, `firestore.indexes.json` | OAuth read-only MCP, keyless Firestore, private R2 and queue foundations |
| Event receipts | `.github/workflows/ci.yml`, `tools/modal-events/` | CI and Modal result evidence; no automatic provider dispatch |
| Deployment | `vercel.json`, `scripts/build-studio-preview.mjs` | public static sample only, no state, tokens, legacy server or owner archive |

Paths named without a prefix inside the Owner and MCP row are under `src/v3/`.
Run `npm run inventory` for exact live-source counts and IDs. The catalog
derives from the actual code, not a manually duplicated list.

## Workbench routes

| Local route | Purpose |
| --- | --- |
| `/studio` | unified draft workbench |
| `/` | legacy dashboard, kept for compatibility |
| `/v3` | authenticated production owner console |
| `/factory` | specify, clarify, source evidence |
| `/series` | series bible and continuity |
| `/art` | original art kits |
| `/characters` | character families and drama plans |
| `/animation` | reference animation preview |
| `/archive` | private production archive metadata |

No private production files are transferred to public Vercel. The
`/studio` browser draft is separate from approved backend state by design:
don't merge the two stores or let a browser edit manufacture an approval.

## Operational workflow

1. Research lawful references and record evidence; specify and clarify.
2. Lock series canon, character identity, script, emotional dialogue and
   shot sequence. Lock references and rights with the owner.
3. Consult the film recipes and revision playbook before production. Reuse
   existing accepted clips; reconcile uncertain job receipts before retry.
4. Export the approved package; external render requires independent budget
   and provider authorization. Neither local MCP nor this inventory spends.
5. Import actual returned clips, verify digest, inspect, review and approve.
6. Lock continuous dialogue track and versioned SRT before assembly. Generate
   final master and verify actual video/audio; aesthetic QA remains human.
7. Record private receipts and archive; publish only on explicit authority.
   Emit completion events only from verified outputs.

## Recovery-first horror lessons

- Reuse the exact video packets when the fix is audio-only, avoiding GPU
  re-generation. Maintain a separately mixed original dialogue, new narration
  and nonmusical wind/foley. Use gain ducking instead of changing the source
  voice timing; never replace critical original utterances to fix ambience.
- Verify source and final frame count, full decode, constant-frame-rate
  timeline, original dialogue correspondence, new narration transcription,
  peaks and unexpected gaps. These checks are technical receipts, not proof
  of emotion or perfect lipsync.
- A local motion pilot must pass the actual movement/continuity review before
  the coverage planner allocates any new model work. Reconcile prior jobs, use
  an included-credit reserve, and register each distinct input exactly once.
  Stop on an unreviewed/failed shot. See the
  [horror reuse-first skill](../skills/horror-reuse-first/SKILL.md).

## One maintenance path

```sh
npm run inventory
npm run preflight
npm run check
npm test
node scripts/build-studio-preview.mjs
```

CI additionally runs the Firestore emulator and Modal receipt tests. See
[maintainers](maintainers.md) for local and staged release gates,
[cloud staging runbook](cloud-staging-runbook.md) for actual hosted acceptance,
[revision playbook](production-revision-playbook.md) and
[film recipes](../skills/film-production-recipes/SKILL.md) for production,
and [private archive](private-production-archive.md) for owner data.

## Deliberate separation / outstanding work

- Public preview, local owner state and cloud staging are distinct trust
  domains. Their boundaries must not be merged merely to reduce file count.
- Ten research references are not ten installed providers; Flow/Modal can
  be used externally, but are not automatically called by this repository.
- No verified remote full production parity, live OAuth or provider-budget
  settlement is implied by source/test presence. Hosted staging acceptance
  is separate; do not activate billing, IAM roles or public storage.
- The local store is single-process; use private backups before migrations.
  Keep historical source, approved assets and versioned playbook; remove only
  verified duplicates and generated artifacts, not production evidence.
- Private film files/CIs are in owner-protected storage and the separate
  private render repository. Do not copy those files, URLs, secrets or
  credentials into this public project.
