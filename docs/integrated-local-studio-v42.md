# V4.2: integrated local studio (MCP optional / disconnected)

## Scope and architecture

This release combines the previously CI-tested production planning, factory,
series, art, Blender animation refinement, character/drama and reference-first
modules. Both original animation versions and the character-family packs are
preserved, with their existing Git blob / manifest receipts. Modal completion
client code is included, but its dedicated open signal PR #15 must remain open
while jobs use it; merging that exact PR would stop its publisher.

```mermaid
flowchart TD
  O[Owner / local browser] --> H[Owner-only HTTP actions]
  A[Optional local AI MCP] -. disabled by start:local .-> T[Tool service]
  H --> T
  H --> M[Private reference / clip / dialogue upload]
  T --> S[Project / episode / series / immutable plan]
  S --> G{Human spec approval}
  G --> P[External visual production or local FFmpeg stills]
  P --> M
  M --> Q[FFprobe and actual frame QA]
  Q --> R{Human review and shot approval}
  R -->|revise| P
  R --> W[FFmpeg assembly worker]
  M --> D[Continuous dialogue track with pinned SHA]
  D --> W
  W --> F{Human final approval}
  F --> E[MP4 + SRT + delivery JSON]
  X[Cloud staging and remote MCP] -. isolated; not connected .-> A
```

## Local run

1. Install Node >=20, FFmpeg/FFprobe. Run `npm run check` and `npm test`.
2. In a private terminal run `npm run start:local` (Windows: `npm.cmd run start:local`).
   This generates an ephemeral owner token unless already set, binds only
   localhost, and disables `/mcp` (HTTP 404). Do not send the token to an AI
   or run the command in a shared logger. Set `MCP_LOCAL_DISABLED=1` plus a
   private `OWNER_TOKEN` and no `MCP_TOKEN` for direct server startup.
3. Visit `http://127.0.0.1:3000/v3`; paste the owner token into memory-only
   authentication. Create an episode from title, series, script and scene JSON.
   Example: `[{"duration":5,"prompt":"A character confronts another","acceptance":"Complete dialogue, consistent design"}]`.
4. Create / revise project character profiles, choose a production profile,
   supply scene JPEGs, preview and confirm the exact spec hash. Use the Factory,
   Series, Art, Animation and Character galleries for optional planning.
5. Export the verified package for the external video maker. Upload returned
   MP4s, record the source and rights, run scene inspection, review actual
   frames/video and enter score and timestamped defects. Approval requires
   technical PASS, score >=90, no major or critical findings, exact source
   and evidence receipts. No automatic semantic score is manufactured.
6. For dialogue, mix/record each character externally or in a local editor
   according to the approved timeline. Export a **single PCM 16-bit WAV**
   (44.1/48 kHz, mono/stereo), including deliberate pauses and all scene
   beginnings/endings. Upload into the production episode and select Replace
   or Mix (source ambience about -18 dB). Confirm usage rights and the selected
   audio version. Audio duration may not exceed the shot total; longer files
   are rejected, not clipped or accelerated. Shorter audio is padded at the
   end; the waveform does not reset at cuts. Listen to actual output before
   approval.
7. Queue assembly only after every current shot has been approved. A changed
   audio revision invalidates old jobs at the final gate, and a distinct new
   assembly is required. Final approval checks actual source WAV and output
   bytes. Export MP4, SRT and the JSON provenance/QA receipt. Manual publication
   only.

## Security and compatibility

- Owner-only REST actions reuse existing tool schemas and domain code instead
  of a second business implementation. The local MCP API, 24 current tools
  (23 original plus factory_workspace), and existing data remain compatible.
- No provider, API key, billing activation, external audio/model download,
  automatic generation or posting is enabled. WAV uploads are private UUID
  files, bounded to 128 MiB, decoded by FFmpeg with a file-only protocol
  allowlist, hashed and charged against the shared storage quota.
- Track confirmation binds asset ID, exact SHA-256, bytes, duration, mode and
  revision. Final approval refuses tampered source bytes or a stale track.
  Sound level evidence is technical measurement; it cannot verify words,
  emotional performance, lip-sync, scene continuity or listener appeal.
- The original remote read-only Worker remains unchanged, with public routes
  disabled. Cloud IAM, R2/Queue and OAuth acceptance still need credentials
  and real test operations. Local operation does not depend on them.
- The Modal bridge is opt-in only: see [signal runbook](modal-signal-runbook.md).
  Public PASS is a wake signal, not film QA. Verify private results separately.
- The local store still has one-process scope. Do not expose the server publicly.
  Keep a private data backup, and do not install model dependencies by default.

## Missing external capabilities

This is a local production and review workstation, not a general cinematic
video/voice model. Automatic trend ingestion, human-like multi-character
generation, Vietnamese TTS and automatic lip-sync need independently qualified
providers (or user-supplied media), and artistic QA needs a qualified reviewer.
No claim is made that these are operational or that any existing film is
publication-ready. Existing Firebase/R2/Queue cloud gates remain documented in
[staging runbook](cloud-staging-runbook.md).
