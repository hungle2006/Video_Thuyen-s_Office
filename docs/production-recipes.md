# Production recipes: reusable handoff and real evidence

This is the clean reusable technical layer of Thuyen's Office, independent of
a particular film, AI client or render provider. Use
[film-production-recipes/SKILL.md](../skills/film-production-recipes/SKILL.md)
as the entry point. No private story, actual shot inputs, credentials, account
identities or render results are bundled.

## Source layout

| Location | Purpose |
|---|---|
| `skills/film-production-recipes/SKILL.md` | Direction, editing, motion, language, audio and acceptance practices |
| `skills/film-production-recipes/recipes.json` | Machine-readable index of eight production recipes, with checks, evidence and blockers |
| `scripts/production-recipes.mjs` | Local read-only CLI for listing or selecting a validated recipe |
| `src/v3/production-recipes/catalog.js` | Bounded catalog schema, lookup and duplicate-ID validation |
| `src/v3/production-recipes/gates.js` | Pure, zero-dependency helpers for versioned render routing and technical evidence consistency |
| `test/production-recipes.test.js`, `test/production-recipe-catalog.test.js` | Deterministic synthetic fixtures; no model or cloud calls |
| `docs/production-recipes.md` | This operator guide, receipt contracts and failure recovery |
| `docs/production-revision-playbook.md` | Versioned correction knowledge, private revision-record template, retake triage and film-level wake rules |

The local Studio's existing capabilities are documented in
[integrated local studio](integrated-local-studio-v42.md),
[reference-first production](hybrid-reference-first.md) and
[Series Studio](serial-animation-v37.md). The existing server remains the
owner-approved local production interface. Optional separate archive and
timed-dialogue changes must be independently merged/tested before claiming
that their routes are available. This additive recipe does not modify MCP,
server routes, UI, existing state schemas, Firestore, cloud authentication or
provider wiring.

## Machine-readable recipes

From the repository root:

```sh
node scripts/production-recipes.mjs --list
node scripts/production-recipes.mjs dialogue-edit
node scripts/production-recipes.mjs horror-2d
```

Without a selector the command returns the full catalog. These fixed JSON
recipes contain a stage, objective, actions, expected evidence and stop
conditions. They are validated for shape, duplicates, field bounds and known
stages, but are guidance rather than automatic runtime enforcement. A future
AI can retrieve one concise recipe without rereading the whole narrative or
any private media. Use the existing Office tools for actual owner actions.

## Production path

1. **Specify/clarify:** original creative brief, language, pacing, safety,
   target audience and budget. Record precisely what remains unchanged.
2. **Seal:** owner-approved episode and character revisions; exact shot list,
   dialogue WAV/revision and expected timeline; hash the full private input
   manifest. Use renderKey on the opaque IDs and that digest.
3. **Produce:** inspect real provider/credit/job state; register once;
   independently verify actual outputs and copy immediately to private durable
   storage. Use authorized UI-produced Flow clips and Modal/local renders
   selectively, never duplicate completed work just because an export expired.
4. **Edit:** map source versions to the locked timeline. Preserve complete
   speech; use reaction or prop footage for legitimate montage continuity;
   match timestamps and language, no arbitrary time-stretching.
5. **Review:** use decoded footage, audio and sampled frames, not prompts.
   Correct real defects, then review final MP4+SRT+cover+receipt and hand off.
   Keep a previous approved master and exact next-story state.
6. **Wake:** use existing [CI](ci-wake-bridge.md) and
   [Modal](modal-signal-runbook.md) bridges solely for minimal registered
   progress; use authenticated private results for acceptance. No artistically
   approved or publishable claim follows automatically from a signal.

## Reuse improvements rather than repeat mistakes

Use the [versioned film revision playbook](production-revision-playbook.md)
for new corrections and cross-AI handoff. Document each defect, exact changed
revision, before/after observations, tests, unknowns and next step. A wrong
prop, missing critical word or unusable mouth performance remains HOLD even
when technical receipts match. Reconcile existing jobs first, then repair the
smallest necessary shot set within live free-only capacity. Film completion
has its own registered minimal signal, which is only eligible after a fully
checked current master and durable private evidence; CI/batch delivery is not
a film PASS. No owner approval or publishing permission follows from a signal.

## Private handoff files (suggested layout, never commit)

```text
<owner-private-root>/<opaque-series>/<opaque-episode>/<revision>/
  brief-and-decisions.json
  continuity-and-character-profiles.json
  approved-shot-input-manifest.json
  source-references/
  dialogue/                 # original WAVs, final WAV, timed captions
  render-registrations.json # opaque job key + private provider references
  clips/                    # actual untouched provider outputs
  review/                   # sample frames, receipt, measured QA, decisions
  revision-log.json         # defect, before/after, fix, actual retest, next step
  delivery/                 # master, SRT, optional cover, delivery receipt
  next-episode.json
```

Store live artifacts only in authorized private storage; don't persist API
tokens, cookies, signed download URLs or secrets in the project or receipt.
A downloadable artifact is durable only after independently retrieving and
hashing the private copy. Record `sha256`, size in bytes, measured decoded
frames, revision and verified disk/cloud readback; do not use a mutable link
alone as an identity. Preserve old versions until the owner removes them.

## Portable code contracts

The helpers are deliberately pure functions called by a trusted local
producer. They accept data, not instructions. They do not acquire credentials,
access files, call ffmpeg, authenticate jobs, verify actual media or dispatch
renders. Construct observations only from independent actual reads, decoding
and authenticated provider receipts. If observations don't exist, a check
must fail; do not populate an observation by copying fields from the same
untrusted receipt. Use bounded real read/decode utilities in the existing
local media layer. This distinction matters: a matching declared SHA is not
proof that the bytes exist, and matching waveform evidence is not proof of
phoneme-level facial motion.

```js
import {
  renderKey, routeRender, checkShotEvidence, checkMasterEvidence, compareDialoguePcm
} from './src/v3/production-recipes/gates.js';

// plan: opaque projectId, episodeId, shotId, revision (>0),
// inputSha256 (64 lowerhex), minimumFrames (>0).
const key = renderKey(plan);
const action = routeRender(plan, privateLedger, currentBudget);
// Only 'register_once_before_submit' is eligible for a new registration;
// this return value is not owner authorization to execute.

// registration: {key, jobId}, recorded before real submission.
// receipt: {key, jobId, state:'completed', additionalUsdMicros:0,
//           sha256, bytes, frames}, from actual authenticated job result.
// observation: independent {sha256, bytes, frames, fullDecode:true,
//   privateCopyReadback:true, privateCopySha256, privateCopyBytes}.
// A durable private copy must match the exact original artifact.
const shot = checkShotEvidence(plan, registration, receipt, observation);

// approvedMaster: {storyFrames, coverFrames, fps} (explicit coverFrames=0
// when there is no cover; fps in 24/25/30/60).
// actualMaster: {sha256, bytes, fullDecode, frames, width, height, fps,
//                audioDurationMs, peakDbFS} from actual full decode/measurement.
const master = checkMasterEvidence(approvedMaster, actualMaster);

// Decode exact approved source WAV and final mux line window to 4kHz mono
// Float32Array values using independent reads; keep the full source line.
// startSample is expected line start in the actual window at planned edit.
const lag = compareDialoguePcm(sourcePcm, finalMuxWindowPcm, {startSample});
```

`privateLedger` contains at most 10,000 local records with `key` and
`state` (queued, running, uncertain, completed, failed); duplicate
registrations fail closed. It must be written atomically **before** launching a
job; this helper does not provide a process lock, global scheduler or
transaction. Budget is a fresh caller-verified object:
`liveVerified:true`, `maximumAdditionalUsdMicros:0`,
`estimatedAdditionalUsdMicros:0`, `availableCredits`, `requiredCredits`
(nonnegative integers, same provider units). If a provider's credits cannot
be represented reliably, do not use this decision until it's qualified. A
zero-credit local job may use zero for both credit fields. Included credits
may come from a user's existing plan; this is a no-new-charge requirement,
not a claim that subscriptions or provider infrastructure are free.

Possible outcomes from routing: `blocked_budget`,
`register_once_before_submit`, `reconcile_without_resubmitting`,
`recover_or_review`, `review_before_retry`. On uncertain result or
connection loss, inspect the registered job through the authorized provider
interface; retrieve from prior results or durable backups; never launch
again just to retrieve. If no exact result remains, report the blocker and
review a new attempt instead of claiming restoration.

For 9:16 final delivery the checker expects actual width:height, approved
frames and integer fps, decoded audio duration within 50 ms of the exact
frame timeline, and finite peak below 0 dBFS to flag possible clipping.
This is a narrow technical gate, not a loudness target, measured artistic
quality, verified mouth timing or review approval. Technical evidence may be
consistent while a scene still contains bad acting, inaccurate words,
incorrect captions or continuity problems. Owner review is deliberately
not simulated.

Compare each replacement line once against its retrieved source clip and
again against its final mux window. The portable PCM helper measures Pearson
correlation over the whole expected line with a bounded lag search (default
±40 ms) at 4 kHz mono; the default diagnostic threshold is 0.8, adjustable
upward for the particular project. Preserve all line samples, require actual
window coverage, log approximate lag, compared sample count and correlation,
and review nonmatching lines. Native speech remains separately reviewed; the
helper does not prove word accuracy, emotional performance or visual lip sync.

## Tests

```sh
node --test test/production-recipes.test.js test/production-recipe-catalog.test.js
npm run check
npm test
```

CI runs the deterministic new tests with the existing suite and separate
Firestore emulator. The fixtures verify rejected stale/paid/duplicate
registrations, missing actual/durable evidence, frame and audio mismatches,
and explicit refusal to imply approval or publication. They are synthetic
metadata fixtures, not evidence of actual media generation, streaming,
live providers, lip-sync quality or remote API coverage.
