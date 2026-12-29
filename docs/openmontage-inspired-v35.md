# V3.5 — Studio planning and reviewed local production

## Upstream survey (29 December 2026)

Reviewed [OpenMontage](https://github.com/OpenMontageInc/OpenMontage) at
`cdf36a075870201b164c1d865c00dbf7243c9ac0`. Its AGPL-3.0 license requires
care when integrating its code into another service. This change uses an
independent implementation of general production ideas; no upstream source,
manifest, agent skill, media, assets, or dependencies were copied. Its 12
production pipelines, artifact checkpoints, provider registry, storyboard,
provenance and technical QA motivate the following local design. These are
not claims of upstream feature or provider parity.

| Capability | Status in Office |
|---|---|
| 12 video workflow types | Implemented as distinct local planning profiles with clear objectives and input modes, not 12 autonomous model orchestrators |
| Brief + storyboard | Typed draft plan, editable objective/audience/style, explicit scene timing, 9:16, 600s maximum, optimistic revision |
| Checkpoint and provenance | Exact immutable approved package, owner source attestation tied to each video version/hash, source URL/rights/credit for stock/archive; no automatic rights claim |
| Free image-to-video path | Real FFmpeg static/gentle-zoom clip from an approved JPEG; owner starts each empty shot; output remains submitted until reviewed |
| Real motion footage | Owner uploads MP4; source attestation required for planned episodes; automatic stock acquisition/corpus retrieval NOT implemented |
| Edit + export | Approved clips assembled at 720x1280/30fps; duration/aspect checked; SRT sidecar from user/agent-authored cues; no auto-caption or dubbed audio |
| Technical QA | Real frame samples, audio peak/mean/near-silence evidence, exact bytes and master duration; artistic QA remains independent review |
| Delivery | Owner-approved final file, manifest with exact output SHA, source receipts, sealed production plan and SRT; no automatic platform publication |
| Automated generation/providers | Not integrated; optional services, API costs and model rights require separate authorization, benchmark and licensed assets |
| Research/reference-driven creation | Manual source notes and project memory; no automated web scraping, reference-video download, semantic corpus or video transcription |
| Remote cloud | Firebase/R2/Queue/OAuth interfaces unchanged, remote still read-only staging; no production deployment |

## How to use

1. `npm start`, open `/v3`, sign in with owner token (local only).
2. Existing MCP `create_episode` accepts optional `pipelineId`; omit it to
   preserve legacy behavior. The owner can also choose any profile in the
   draft episode card and fill plan and timed caption rows. `get_episode`
   returns draft plan; `export_production_package` exports the sealed plan.
3. Upload verified reference JPEGs, assign 1–3 per scene, preview and approve
   exact SHA-bound spec. The plan cannot change after approval.
4. Upload the owner-provided motion clip, or use the local still-render button
   for an empty shot. The owner explicitly attests origin, rights and any
   credit for each current video version. Rights metadata is a human
   declaration, not proof of a license. No URL is opened by the server.
5. MCP `inspect_video`, `get_keyframe`, `save_quality_review` and owner shot
   approval. A revision requires a fresh receipt. Assemble only approved
   versions; review the master and confirm rights/AI disclosure.
6. After final approval download the MP4, sidecar SRT (if provided) and
   JSON delivery manifest. Publication remains manual.

Owner-only routes: `GET /api/v3/pipelines`, `POST /api/v3/owner/set_production_plan`,
`POST /api/v3/owner/render_still`, `POST /api/v3/owner/record_source`,
`GET /api/v3/delivery/:episodeId`. Existing 23 MCP tools remain; no remote
write route added. No provider calls, API keys, music generation or stock
fetch. The app does not claim subtitles are transcribed or burned in.

The local suite includes the full generated-fixture path (actual JPEG to
MP4, uploads, source attestation, keyframes, version checks and delivery
manifest), plus all prior tests. Hosted Firestore/R2/Queue and ChatGPT
OAuth remain separate acceptance gates; CI executes emulator tests.
