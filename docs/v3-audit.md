# Thuyen's Office V3 — local P0 audit and verification (2026-12-27)

> Historical V3.1 audit. The later V3.3 cloud foundation uses Firebase Firestore instead of the Supabase target described below. See [current cloud runbook](cloud-staging-runbook.md).

## Baseline
Reviewed all 19 tracked files (817 lines) at main
`ea085be2f903c827c37f3536376783567028ed77`: README, architecture, APIs,
core, gateway, media, both frontends, CI, config, and tests. Baseline 5/5 tests
passed on Node 24.24.0 / FFmpeg 7.1.6 (real local media pipeline).

## Implementation checklist
| Capability | Status |
|---|---|
| Existing MVP manual workflow + V3 local console | Preserved, authenticated when enabled |
| Local MCP typed tools / real requests | Implemented; 11 retained, 12 added, 23 total |
| Local authorization | Separate owner-token role and reviewed spec UI vs AI role, optional project UUID/tool scope restriction; no bearer forwarding |
| Project/series memory | Local project by series name; migration, versioned character profiles, episode context, optional write idempotency |
| Production exchange | Local draft preview and immutable exact SHA-bound owner approval, package integrity check, manually uploaded video versions |
| Asset integrity and private local storage | Real JPEG decoding/MP4 probe, checksums on retrieval, generated receipt, quotas, per-upload concurrency, failed-output cleanup |
| Temporal memory | Local historical revisions and timestamped events; no Graphiti graph |
| Media technical analysis | Real FFprobe, three actual JPEGs, duration, resolution, codec, fps, presence of audio; no actual ASR or lip-sync evaluation |
| Quality review / revision | Exact inspection linked, evidence and timestamps, current version, manual reviewer; revision package and metadata comparison |
| Durable job queue | Partial: single worker JSON, restart recovery, bounded backoff, idempotent job input, no durable distributed heartbeat/lease/fence/outbox or running cancel |
| Post-production | Real vertical FFmpeg assembly and approved final download; audio track normalization/resampling and silence for missing track; no generated music/voice, advanced loudness/subtitles/horizontal renderer |
| Costs | Actual recorded integer USD micros/credits and cap; no external provider reservations or settlements; no automatic spend |
| Dashboard | Existing owner console, project/character summaries, memory, version history, cost totals, exact approval preview, jobs; advanced storyboards/contact sheets/worker fleet views partial |
| Supabase/Postgres/Auth/RLS | Missing live integration; target data model in separate doc; no applied cloud migrations |
| R2 / Workflows / Queues | Missing; no presigned/multipart live object storage or cloud queue |
| OAuth / HTTPS remote client | Missing; only local bearer and 2025 JSON response subset verified; ChatGPT/Gemini connector not tested |
| External production providers | Manual exchange only; no automatic Veo/Flow/Kling/Seedance integration |
| Security / cloud reliability | Partial local hardening; cloud and hostile-media sandbox need separate threat model and verification |
| Deployment | Local tests only. No paid resources, hosted credentials, external media, public release, or production changes |

## Security findings and fixes
| Finding | Fix / evidence |
|---|---|
| Legacy REST unauthenticated when V3 enabled | Owner token enforced, legacy no-token localhost still supported. Negative anonymous/AI REST tests. |
| All AI token data exposed across project | Optional explicit project IDs and read/memory/production/jobs scopes. Direct + indirect lookup enforcement with actual cross-project read/write/asset/job denial. |
| Approval stale after changed memory/character references | Owner reviews full candidate JSON; commits only exact canonical hash; immutable snapshot; export verifies reference bytes. Old approved package missing hash requires explicit owner reseal, no historical claim. |
| Reference upload checked JPEG marker alone | Real FFprobe + FFmpeg decode, media MIME, fixed generated paths, checksum validation, quota, bounded upload concurrency. |
| Generated output and old assets lacked checksums | Per-frame/final SHA-256 and bytes; verified before retrieval and media inputs. Missing old checksum can be observed/backfilled on startup; marked as migration-derived, not historical receipt. |
| JSON-RPC invalid ID/notification or content type ambiguities | Strict content type, known protocol header, request ID type, no-effect notification handling, nested input validation. JSON response only, no SSE; GET returns 405. |
| Retry duplicate requests | Optional requestId ledger with exact payload hash and scope; conflicts fail, same receipt replayed. |
| Error messages could expose FFmpeg command/path | Generic internal/media error responses; fixed worker log messages; audit event identifiers only, never credentials. |
| Unbounded concurrent requests/temporary media | Rate windows, server request/header timeouts, max connection/inflight tool/upload cap; registered media quota; generated failed-output cleanup. |
| Worker failed immediately retried | Bounded exponential local backoff, existing attempts cap. |
| State persisted without explicit sync | Unique temporary file, file sync before atomic rename, POSIX directory sync. Windows directory durability weaker. Still one process; do not use shared directory with multiple servers. |

### Remaining risks / nonclaims
No OAuth login, TLS resource server, cross-user PostgreSQL RLS, object storage,
distributed job fencing or multi-instance locking. FFmpeg runs as local user,
not hardened sandbox: only trusted authorized media, patched native tools and
no public uploading. Media metadata validation does not validate rights,
visual content, acting or dialogue. Local quota is a registered asset cap,
not filesystem block reservation; hard free-space controls and crash-orphan
cleanup need cloud storage/worker infrastructure. Large metadata lists are
bounded in parts, but whole-state JSON still limits scale. Rate limits are
process-local. No automatic provider spending; manual external usage can
happen outside local ledger.

## MCP tool inventory (successful requests exercised against local HTTP)
`read`: list_episodes, get_episode, list_projects, get_project_context,
get_character_profile, list_assets, get_asset, compare_video_versions,
get_job_status, get_worker_health, get_keyframe, get_production_cost,
list_events.
`memory`: create_episode, save_memory, save_character_profile.
`production`: export_production_package, validate_production_package,
save_quality_review, create_revision_package.
`jobs`: inspect_video, extract_keyframes, assemble_video.
No get_audio_transcript until actual ASR is implemented. No fake
provider/download/publication tools. Asset metadata is not arbitrary file
access; keyframe returns real native image content.

## Actual acceptance
Synthetic 1-second silent MP4 + actual JPEG fixture (no external provider,
no real production clip, no copyrighted soundtrack). Existing THE TINY WONDER
FACTORY series naming used only for clearly labeled synthetic test data.
Creates Episode 01 and the five named character profiles, saves world memory,
tests exact owner approval and stale preview rejection, exports package,
uploads actual test MP4, extracts real keyframes, validates duplicate requests
and media tampering, saves reviewer evidence, revision package, new version,
rejects stale assembly approval, assembles and approves final synthetic clip,
saves lesson and retrieves project context for Episode 02. Negative cross-project
tests exercise scoped reads and mutations independently. Old JSON migration
preserves IDs and requires owner reseal; restart reads the same receipt.

Final local receipt: 8/8 tests passed; all JS syntax checks passed; git diff --check clean.

Run `npm test` and `find src public test -name '*.js' -exec node --check {} \;`.
The test suite records real FFmpeg media behavior locally; GitHub CI separately
runs test and syntax check. No live external connector certification.

## Next owner action
Review the development PR after CI; confirm whether to merge. Then authorize
an isolated existing Supabase dev project, private R2 bucket and Cloudflare
staging target with spending capped at zero. Migrate and exercise real RLS,
OAuth, multipart and connector before production. Real film reference images
and provider-returned clips must be supplied by owner/authorized producer.
