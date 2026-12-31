# Film Revision Memory & Playbook (v1.0, 2026-12-31)

This is the public-safe **method and improvement ledger contract**, not a film
archive, deployed production queue, or permission to execute a provider.
Start with the [production skill](../skills/film-production-recipes/SKILL.md)
and [recipe runbook](production-recipes.md). The owner-private checkpoint is
the source of truth for each project. All examples below are generic synthetic
patterns; real scripts, images, voices, receipts and project identities stay
private.

## 1. What to remember, every time

Treat each correction as a versioned experiment rather than a discarded chat.

| Private record | Required content |
|---|---|
| Brief + locked facts | Genre, original characters, spoken/subtitle languages, audience, target ratio, episode count, owner decisions, ending of previous approved episode |
| Character bible | Stable reference hashes, body proportions, fruit silhouette/face/limbs/material or 2D turnaround, costume, expression range, voice identity and permitted voice source |
| Timeline + script | Beat IDs, shot IDs, cause and consequence, actual approved line for each speaker, intended emotion, prop state, camera, target frames at fps, intended entry and exit frames, translation |
| Render ledger | Immutable input SHA-256, provider/model revision when known, observed cost/capacity, unique reservation, exact submitted job ID, state, private source receipt, bounded retries and reconciliation |
| Revision log | Previous version, defect and timestamp, severity, observation tool/evidence, hypothesis, proposed repair, exact changed assets/settings, result and independent acceptance checks |
| Review/delivery | Full decode, actual frame and audio measurements, motion and artistic review, waveform and ASR findings, subtitle review, rights, private source and master readback hashes, cover, owner approval state |
| Resume checkpoint | Superseded vs current revision; passed and held shots, pending job IDs, current blocker, next shot/episode and budget policy; completion-event registration/dedup |

Never place credentials, signed URLs, tokens, cookies, speech biometrics,
account details or private production material in public Git history or public
status comments. Authentication is a separate provider-approved secret-store
or federated identity setup, scoped to this production environment. Do not
broaden access just to simplify recovery.

Every successful (or failed) revision gets an entry: what was wrong, why the
change was attempted, what actually changed, before/after evidence and what is
still unknown. Reusing a validated method is different from claiming a new
revision has been rendered. If evidence is absent, record **not measured**.

## 2. Creative improvements worth reusing

### Action-first episodic storytelling

- Aim for a concrete event or problem in the first few seconds, not an
  exposition monologue. Show whose goal is obstructed. A hook is a creative
  hypothesis, never a guarantee of views or audience retention.
- Build each scene with cause → character choice → physical reaction →
  consequence. The witness, opponent, helper and protagonist each pursue a
  recognizable motive. Give important lines a response shot, not just another
  line. Allow a brief pause before the strongest revelation.
- For reversal drama, plant a clue or object that can actually be shown,
  establish who knows what, escalate blame or social pressure, then pay off an
  earned reveal using that clue. End on a consequence that logically leads into
  the next episode. Do not copy a trending series, dialogue or visual identity.
- For a romance or family conflict, keep agreed life events immutable and label
  new dramatization as fiction. Let disagreement have understandable motives
  rather than making every character a caricature.
- Scene pacing should rise and fall. Use a medium action shot, reaction
  close-up, held breath, sudden evidence reveal, then a wider consequence. Do
  not use the same camera scale, delivery, or frantic motion for every line.

### 3D anthropomorphic characters

- Use a pinned character/lighting reference and a separate scene-specific
  keyframe that depicts the actual speaker, environment, prop and pose. A
  beautiful portrait of the wrong character is a failed shot.
- Establish consistent silhouette/limbs, screen direction, eyeline and contact
  with hands/feet/objects. Restrict rapid movement to one readable objective
  per shot (turn toward a person, step back, grasp an object, block a doorway).
- Direct face, hands and body together: anticipation before speaking,
  jaw/brow/eye movement during speech, a held listener reaction, recovery
  after. Distinguish anger (tense jaw/eyeline), grief (breath/shoulders) and
  relief (posture release) without forcing shouting or false mouth movement.
- Use reaction and evidence inserts when the editorial story needs them or the
  visible mouth fails. Do not repeat an unrelated clip merely to stretch
  running time.

### 2D folk horror and motion

- Use a stable location map and props across shots. Begin with a physically
  clear threat/escape/clue, then make the scare a consequence of the mystery.
- Direct full-body action, footfall direction, gaze, hand contact, cloth/hair
  response, creature silhouette and motivated camera move. A moving crop of
  static artwork or changing backgrounds alone is not full-body animation.
- Tension can come from a quiet beat, isolated footsteps, wood/wind/water
  texture, sudden in-world movement, a reaction, then an eerie unresolved
  consequence. Use original rights-cleared nonmusical sound design: no copied
  soundtrack, startlingly excessive level or strobing.
- A close-up reveal of the required evidence prop may repair a continuity gap
  only when the viewer can understand who found it and what changed. The
  substitute must be consistent with the locked prop and location. If it
  cannot repair the cause/effect, retain HOLD and retake the affected shot.

## 3. Dialogue and expression: measure before rendering

1. Approve a short, speakable line with the intended emotion and stressed
   words. Keep stable character voice assignment and language. Read the line
   aloud mentally and plan breath/pause placement; avoid stuffing a long line
   into a short generated shot. Preserve full words, names and negations.
2. Record/generate each line only with an authorized original voice. Store the
   exact unprocessed source PCM WAV and its SHA-256, sample rate/channel count,
   sample count, duration and source revision. Keep deliberate pad intervals
   as explicit timeline metadata.
3. Compute edit frames from the measured full utterance + lead/tail allowance,
   at the project's fps. Round frame boundaries consistently and retain both
   measured speech times and planned frame numbers. Never chop a line to fit
   a cut. If necessary add coverage footage, shorten the script coherently
   with explicit revision, or recut the available frame span.
4. Before submitting a visible-speech render, lock the exact voice asset and
   character reference. If you recover dialogue from a prior continuous PCM
   master, reconstruct the declared sample/frame boundaries with the original
   padding and compare the exact archived WAV digest. A nearby start time
   without a hash match is not an exact recovery.
5. Assemble with one uninterrupted dialogue timeline, allowing overlapping
   natural ambience and reaction cuts. Do not reset the line at scene cuts,
   repeat the beginning, time-stretch whole words randomly, peak-clip, or bury
   consonants under effects. Separate dialogue, ambience and original foley
   buses and check final decoded audio.
6. Run independent ASR on each exact line and final master. A recognizer can
   miss words (especially accented, noisy or synthetic audio), so record
   recognizer, actual text, word edits and uncertainty, then listen. A
   meaning-critical substitution/omission (especially names, amounts,
   negation or identity) requires a perceptual check, correction if confirmed,
   and re-test. If ambiguity remains, HOLD; don't invent a transcript.
7. Compare every replacement line against its source PCM at ingress and final
   mux using the full-source window; record correlation, lag, compared sample
   count, project threshold and any mismatch. See [receipt helper](production-recipes.md#portable-code-contracts).
   Waveform correlation verifies audio timing only. Independently inspect
   actual mouth opening/closing, speech onset/end, expression and temporal
   frames. Never claim 100% phoneme-level accuracy from ASR, audio lag or a
   single image. If replacement cannot align visually, use an honest
   listener/prop cutaway or retake visible speech.
8. Generate selected-language subtitles from the locked spoken lines at their
   actual final mix times, verify correct translation and readability within
   portrait safe areas, and keep the separate SRT. Do not add artificial
   duplicate captions over legible source attribution.

## 4. Revision triage and corrective methods

| Observed symptom | First repair | Retest before promoting |
|---|---|---|
| Long unchanging shot or static pan labeled animation | Use action-led full-body shot, motivated gestures, reaction coverage or new qualified motion render | Watch actual motion, character identity/pose, cuts and causality; moving pixels alone are insufficient |
| Dialogue cut off, intermittent, or emotionally flat | Rebuild measured per-line source timeline; separate emphasis and breath; retime picture rather than clipping speech | Listen start-to-end, sample/frame totals, every line's post-mux waveform and semantic check |
| Mouth and approved audio don't match | Align the exact source to visual speech, use original native dialogue only if approved, or switch to a legitimate listener/evidence cutaway; otherwise retake | Actual mouth frames across speech onset/end/expressions plus full-line waveform; no 100% claim |
| ASR drops a meaning-critical word | Listen to original and final; if confirmed or unresolved, retake that full line with same approved voice and clearer natural phrasing; version transcript and audio | Independent recognition plus perceptual check of the exact new line, correct meaning, timing/frames and dependent shots |
| Wrong face, costume or object; impossible object reveal | Compare entry/exit state to locked reference; fix the shot with the smallest coherent replacement or qualified cutaway | Adjacent shots reviewed together; required prop visible in correct context, contact/action intelligible |
| Generated unwanted caption or illegible text | Preserve provider attribution; trim/reframe only the extraneous region if character/action and useful frame count remain; otherwise retake | Original + new reframed version retained, crop geometry recorded, subtitle safe area and critical gesture review |
| Audio peaks or weak scare sound | Rebalance dialogue/foley, use plausible original ambience and a motivated action sound with headroom; avoid jump in loudness alone | Listen to final decoded output, check peak and dynamic continuity; scare linked to plot |
| Some outputs missing despite job completion | First recover the exact submitted result or its private backup, validate digests and decode | Match exact job/call/revision + all requested shots and durable readback; no new GPU work for retrieval |
| Multishot job timeout or uncertain transport | Inspect known provider state; separate verified completed results from missing/failed ones; use small bounded retry batches after approval and current budget | No duplicate reservations; new attempt covers only missing failed shots with unique IDs, bounded startup/execution/containers, fresh receipts |
| Local or notebook session reset | Read private source archive, pinned references and checkpoint rather than recreating the story; locate still-active jobs | Readback hash/size, correct revision and no duplicate launch; missing art/model/receipt remains HOLD |
| Credits unexpectedly lower than assumed | Inspect official usage history and current selected provider/account/cost; distinguish included credits from actual additional charge | Recorded observed balance, UTC/local check time, cost upper bound and live zero additional-spend guard |

Retake only the smallest material defect set; keep passed shots untouched.
When a source change affects dialogue, timestamps, character identity or adjacent
continuity, mark dependent review/assembly stale and rerun affected checks.
A previously approved master remains independently recoverable; do not silently
overwrite the only good version.

## 5. Bounded execution, parallel work and recovery

- Check the live selected account/workspace/environment, included credits,
  actual per-shot cost, startup/build/CPU-supervisor overhead and paid cap.
  Account switching or quota evasion is not a substitute for authorization.
  An unknown incremental charge or unusable credit balance is a blocker.
- Separate creative/design, voice, shot preparation, generation and assembly
  into independent lanes. Pin approved inputs before remote work. Serialize a
  single shot registration and output path; do not let two agents submit the
  same revision. Use waves that fit peak GPU **and CPU/container** limits,
  including supervision. Use explicit execution and startup limits; no blind
  retries after timeouts.
- Do not assume a free local machine or temporary cloud notebook can retain
  input/output indefinitely. Save inputs, reference hashes, generated art,
  registered exact call IDs and results into an authorized private durable
  store as soon as each becomes available. Read back and verify size/SHA-256.
- Run bounded, read-only polling for uncertain jobs and use an actual
  authenticated completion receipt where available. Do not use credentials
  outside their authorized scope. No connected direct Flow API is implied;
  manual official UI rendering/export remains the known workflow unless a
  separate authorized, real provider integration is verified.
- Never count an image/keyframe as a rendered shot. Store distinct
  `planned`, `prepared`, `registered`, `rendered`, `retrieved`,
  `reviewed` statuses; HOLD is a review/blocking decision, not deletion.
- Preserve a known good retrieval path and the actual provider receipt.
  If the provider says finished but no valid bytes are present, recover;
  do not start a new job just to obtain those bytes. Fresh retries must use
  unique attempt IDs and not repeat active/uncertain/completed work.

## 6. Final gate and completion events

For each shot, require approved input revision and reference integrity, real
source bytes, actual decode, SHA-256/size/frames, durable private readback and
timestamped motion, continuity, semantic dialogue and rights review. For each
replacement line, require independent full-line waveform comparison at final
mux and separate mouth/word review. Use a scope-appropriate human/owner
review where required by existing Studio rules (local review score ≥90,
technical PASS, no major/critical findings). Do not synthesize a score or
claim approval.

Final film checks include:

- all source shot IDs and approved revisions exactly once (any deliberate
  repeated shot must be explicitly planned, not duplicate rendering);
- real MP4 full decode, portrait aspect (default 9:16), measured resolution,
  fps and exact compiled frame count; audio duration, peak/headroom, complete
  utterance coverage and a final watch/listen;
- correct caption content, bounds and timing, story cut sequence, consistent
  props/characters, visual acting and full motion; an unresolved material
  critical defect is HOLD even if technical metadata passes;
- immutable private master, subtitle, optional separate cover/end-cover,
  source archive and review record, with verified re-read of bytes and exact
  SHA-256. Record any limitations and distinguish technical, creative and
  owner acceptance. Do not claim owner approval or publish automatically.

Keep the three signals distinct:

| Signal | What it means (nothing more) |
|---|---|
| `OFFICE_CI_DONE` | Code test run notice; independently verify exact head/run. |
| `OFFICE_MODAL_DONE` | Registered provider-batch wake; independently verify terminal job result and private clips. |
| `OFFICE_FILM_DONE v1 <opaque-32-lowerhex-id> PASS` | Only an owner-approved film-event convention, used after the actual current master is fully checked and archived privately, not after a render queue, partial source, code CI or unverified export. |

An optional film-level receiver must be registered privately with the exact
authorized repo/dedicated comment target, actor, opaque event ID, expected
film revision, private master/QA receipt and deduplication state. Do not expose
the private mapping. Update the private verified receipt **before** emitting
the exact permitted minimal marker. Sender or marker mismatch, unavailable
source bytes, stale revision, duplicate marker or major unresolved defect:
**do not emit/accept PASS**. A transport failure after completion is a separate
status; reconcile marker delivery rather than duplicate film generation.
The event is a wake signal, not approval to publish, spend or merge. Continue
the next planned episode only from the accepted checkpoint and within its
separate authorization/budget. Existing builds may require manual polling.

## 7. Private revision record template (illustrative schema, not a deployed API)

The following synthetic skeleton is intended to be populated in owner-approved
private storage; never paste real values into this public document. Null means
not observed; a missing measurement cannot pass. Retain append-only decisions
and prior versions. Existing Office storage and versioning rules take
precedence, and no optional API is presumed connected.

```json
{
  "schemaVersion": 1,
  "playbookVersion": "1.0",
  "projectId": "synthetic-project",
  "episodeId": "synthetic-episode",
  "shotId": "synthetic-shot",
  "previousRevision": 1,
  "newRevision": 2,
  "state": "HOLD",
  "inputManifestSha256": null,
  "unchangedDecisions": [],
  "defect": {
    "severity": "major",
    "category": "dialogue-continuity",
    "startFrame": null,
    "endFrame": null,
    "observed": "example only: line end missing",
    "evidenceSha256": null
  },
  "repair": {
    "method": "dialogue-edit",
    "hypothesis": "example only: restore complete measured line",
    "changedAssets": [],
    "dependentShotsToRecheck": []
  },
  "render": {
    "reservationId": null,
    "providerJobId": null,
    "jobState": "not_registered",
    "observedCreditBalance": null,
    "additionalUsdUpperBound": null
  },
  "checks": {
    "inputIntegrity": "not_measured",
    "independentFullDecode": "not_measured",
    "durablePrivateReadback": "not_measured",
    "audioLagAndFullLine": "not_measured",
    "spokenMeaning": "not_measured",
    "mouthMotionAndActing": "not_measured",
    "propAndAdjacentContinuity": "not_measured",
    "captionsAndRights": "not_measured",
    "ownerApproval": "not_requested"
  },
  "artifacts": [],
  "completionEvent": { "state": "not_registered" },
  "nextAction": "measure exact line and review affected shot"
}
```

Private artifact records should use approved opaque location references,
revision, source role, actual file SHA-256 and size, and independent readback
time. Avoid secret-bearing URLs. For every replacement line retain exact WAV,
source sample count, timeline start/end frame, measured duration, post-mux
window/lag/correlation and speech/mouth/semantic status. For every correction
keep the old observed evidence and new test results. A future AI starts by
reading this record, recovering referenced bytes and reconciling registered
jobs, not from memory or screenshots alone.

## 8. Maintain this skill

Before a future correction: retrieve the approved private checkpoint; run the
applicable static recipe; classify actual defects and budget; make the smallest
safe revision; test source and final again; persist the actual evidence and
next step. Add generalized new lessons here when they are reusable. Keep
unreleased scripts and results private. Update the version/changelog if the
method changes, and validate catalog checks and tests before merge.

**Changelog:** v1.0 — extracted repeatable lessons for action-first motion,
audio timing/semantic retakes, prop-continuity repair, bounded parallel
rendering, durable recovery, credit reconciliation and post-master wake.
