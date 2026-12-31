---
name: horror-reuse-first
description: Plan or resume original episodic folk-horror videos using an audio-first local motion pilot, existing verified assets, gap-based provider routing and a zero-extra-charge credit budget before calling video generation models.
---

# Horror reuse-first production

Use alongside [film-production-recipes](../film-production-recipes/SKILL.md) for original 2D horror or similarly continuity-sensitive short episodic films. This skill does not authorize publishing, spending, account switching, remote access or model calls.

1. Recover the latest **private** story checkpoint, source hashes, verified clips, exact full voice WAVs, character references and job registrations. Inspect real frames, not only output receipts. Do not regenerate a clip for lack of a download, subtitle, edit, or new narrator.
2. **Write audio-first.** Lock natural-length connected narration; preserve the critical actor lines and visible mouth timing. Put dread in the actor's motive, a specific impossible clue, an earned reveal, silence/foley contrast and an unresolved consequence. Avoid disconnected micro-phrases, nonstop shrill cues or a scare unrelated to the story.
3. **Dry pilot:** Edit 10–15 seconds from the actual recovered footage and voice at zero additional cost. Keep separate speech, original/rights-cleared nonmusical atmosphere, captions and visual tracks. Use cuts motivated by movement, prop or eyeline; carry sound across cuts. Only interpolate within a shot after diagnosing source cadence; never interpolate across a scene boundary or claim a still crop is acting.
4. **Classify every unsatisfied beat:** verified motion reuse; recover/reconcile existing job; local edit or genuine object rig/prop insert; or missing unique action/visible speaker that needs a new model. Require evidence for substitutions. A local insert cannot replace required full-body motion. Identify the source and specific reason for every new call; use the [coverage planner](../../src/v3/production-recipes/coverage.js), not a blind render queue.
5. **Only after the pilot passes the agreed technical and editorial review**, select an authorized provider, confirm the current account, live model cost, included balance, zero additional charge and no duplicate. Generate a single variant for one indispensable beat; reuse a verified matching prior last frame only when locations, props, screen direction and character are compatible. Stop if the first exact output is poor, reconcile before considering a new revision, and keep the planned reserve. Flow web is a manual workflow, not a verified direct API.
6. Decode every output, verify exact source file hash and frame count, inspect adjacent frames/hands/mouth/prop, match waveform and check intelligibility/captions. Persist original clip + final recipe + private receipt. Save the current correction and next action; emit the registered minimal completion signal only at the corresponding accepted batch/master gate.

Run `node scripts/reuse-first.mjs PRIVATE_PLAN.json` from the Office repository root for a read-only advisory manifest. Keep inputs/output in private storage.

For owner-internal Raea editing, use the optional [Raea route](references/workflow.md#raea-separate-internal-renderer): read its installed version-specific skill and preflight the runtime before selecting it. Keep FFmpeg fallback; no automatic hooks, MCP exposure, cloud key or external model calls.

See [OSS comparison and workflow](references/workflow.md) for provider tradeoffs, continuity checks and sample evidence. Do not describe a draft or technical pass as a verified artistic outcome or guaranteed viral result. Keep real production material private and any source code copied from other projects subject to its license.
