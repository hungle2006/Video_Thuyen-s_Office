# Thuyen’s Office V3 — MCP Capability Extension

## Target architecture
```mermaid
flowchart TB
 OWNER[Owner] --> DASH[Owner console]
 OWNER --> AI[ChatGPT / Gemini / Claude]
 AI <-->|MCP| GW[MCP Gateway / Cloudflare target]
 DASH --> GW
 BUILD[Spec Kit / build memory] -. CI .-> GW
 GW -. tracing .-> OBS[Langfuse / OTel target]
 GW <--> DB[(Firestore Spark target)]
 GW <--> R2[(R2 target)]
 GW --> Q[Queue / Workflows target]
 GW --> MEM[Temporal memory / Graphiti target]
 GW --> A[Image-first spec and reference lock]
 A --> G1{Owner approves spec}
 G1 -->|approved| B[External video factory]
 B -->|upload| C[Media worker / FFprobe / keyframes]
 C --> QA{Independent AI review}
 QA -->|revise selected shot| B
 QA -->|pass| G2{Owner approves current version}
 G2 --> D[Assembly / FFmpeg]
 D --> G3{Owner approves final}
 G3 --> F[Final master + learning memory]
 Q -. future worker lease .-> C
 R2 -. future data plane .-> C
```

## V3.0 baseline (historical; see V3.1 changes below)

One local Node process, atomic JSON storage, serialized mutations, single worker processing queued media jobs with bounded attempts and recovered interrupted jobs. No external model call or payment. Backward compatible MVP routes; V3 data not returned by legacy state route. Node binds loopback only. Two different bearer tokens >=32 chars; AI tools cannot approve spec/shot/final or record costs via owner REST routes. Host/origin checks. No OAuth discovery yet. MCP endpoint implements a stateless JSON-response subset of Streamable HTTP (initialize, ping, tools/list, tools/call; no SSE/session/push). Tested protocol 2025-11-25 request shape, not certified with ChatGPT remote connector.

Owner uploads JPEG references and approves each shot's references before production. Manual external production, actual MP4 uploads, SHA-256 asset hashes, FFprobe and three timestamped JPEG frames. get_keyframe returns MCP image content. AI records a review linked to the exact inspected asset. Owner approves current version. All current versions must pass to assemble. Owner approves final and confirms rights/AI disclosure. Old versions preserved. FFmpeg normalizes to 720x1280/30 fps, preserves environmental audio or inserts silence, hard cuts. No claim of visual/lip sync assessment or final voiceover/music/subtitles. Asset paths generated IDs, no arbitrary shell/URL. Input MP4 demuxer forced, remote protocols disabled, dimensions/duration/upload sizes capped. Single-process only; global storage quota and multi-tenant isolation not implemented.

Cost ledger: integer credits and USD micros, separate caps, idempotent keys, no implicit provider calls; records manual costs. Cannot enforce Google Flow spend outside the server and is not an automated reservation/settlement system.

## Deployment gaps and corrections to the supplied diagram

| Target | Status / prerequisite |
|---|---|
| Cloudflare Worker MCP + OAuth | Not deployed. Use official SDK, HTTPS, OAuth protected-resource metadata, issuer/audience/scopes and per-project authorization. Do not expose local MVP publicly. |
| Workflows / Queues | Local durable queue now; cloud needs unique job key, lease token, heartbeat, bounded retry, DLQ, outbox, ack only after durable transaction; no stale lease writes. Approval must bind exact immutable version. |
| Firebase Firestore | V3.3 rules, transactional queue/upload repository, OAuth read adapter implemented and emulator-tested. Actual hosted rule/index/IAM validation and budget reservation pending. |
| R2 multipart | Local upload capped 150 MiB. Future presigned PUT/multipart scoped to object key, expiry, byte limits, MIME verification, checksum completion and orphan cleanup. Presigned URLs are bearer capabilities. Free egress is not unlimited free storage/operations. |
| Graphiti / OpenMemory | Timestamped append-only local notes; graph optional after actual need. No temporal inference or license verification. |
| Langfuse | Local audit events now, no telemetry export. Never log tokens/raw media/signed URLs. Observability is not a hard budget guard; calls must reserve cost atomically. |
| Spec Kit / OpenMontage / ComfyUI / OmniChar | Not installed; verify pinned repository revision, license and actual capability first. No assumption of free cloud inference. |
| Veo/Kling/Runway/Seedance/Wan/VACE | External manual handoff only. No connector or GPU worker running. |
| WhisperX/PySceneDetect/SyncNet/IQA/LatentSync | Not implemented. FFprobe/keyframes provide evidence, not proof of lip-sync or visual quality. |
| Remotion/OTIO | Not installed. Current worker is simple assembly; graphics, dialogue, separate tracks, two-pass loudness normalization and reframing are later jobs. Stream copy cannot implement filters or normalization. |
| Vercel dashboard | Local console at /v3; remote requires OAuth/Firestore rules/storage. |
| Final publish | Export only; no automatic TikTok post. |

Protocol references:
- https://modelcontextprotocol.io/specification/2025-11-25
- https://developers.cloudflare.com/queues/configuration/pull-consumers/
- https://developers.cloudflare.com/r2/api/s3/presigned-urls/
- https://developers.cloudflare.com/r2/platform/limits/

## Acceptance test
npm test with Node 20+ and FFmpeg/FFprobe on PATH. Generates real one-second MP4 and JPEG; no paid provider. Verifies unauthorized calls, origin rejection, MCP discovery, image-first gate, ledger idempotency/overspend rejection, real upload/probe/keyframes, reviewed-version approval, assembly and invalidation after new version.

## V3.1 local scope
Read [verified audit and tool inventory](v3-audit.md) for current behavior, [engineering governance](engineering-governance.md) for ADRs, and [cloud data-model/deployment gates](cloud-data-model.md). Legacy APIs require owner authentication when V3 is configured. Approved package snapshots, project-scoped token capabilities, versioned characters, media integrity and local quotas are implemented. V3.3 adds Firestore, keyless OAuth resource gateway, private R2 and queue modules; see [current staging runbook](cloud-staging-runbook.md). Cloud live connector, IAM binding and production media actions remain gated.
