# Timed dialogue interchange v1 (local, provider-neutral)

A reusable handoff format for serial animation production. This module does not
generate speech, translate, calculate phonemes, animate a face, measure lip sync,
or call an external service. The local owner REST interface accepts optional
timing metadata without changing existing callers or any remote/MCP contract.

## Contract

`buildTimedDialogueManifest(input, context)` in
`src/v3/dialogue/timed-manifest.js` accepts:

- **input**: schemaVersion 1, episodeId, wav receipt (assetId, SHA-256, bytes),
  speakers (unique ID, name, default locale), and ordered spoken lines.
- Every line has unique ID, existing speaker ID, explicit spoken locale,
  startMs/endMs measured relative to the *actual continuous WAV*, utterance,
  emotion/delivery, and timing provenance. Default speaker language is metadata,
  not a restriction, so a bilingual speaker can change languages.
- A line optionally has translated subtitles by locale and up to two
  alignments (phoneme/viseme). Segments carry millisecond start/end and label.
  Authored timing and measured timing use different origins.
- **context**: caller-owned trusted dialogue asset record from the same
  episode, approved episodeDurationMs, and optional independently verified
  measurement report receipts `{sha256, wavSha256}`.

The caller must verify actual WAV and report bytes, maintain private storage and
check the report's origin before using this interface. A measured claim without
a report receipt for the exact WAV is rejected. Report-bound is not
independently verified lip sync: measurement report contents, extraction method
and visual correspondence are outside this validator's scope.

Start/end are integer milliseconds, ordered, nonoverlapping and confined to the
probed WAV (not padded video), with the WAV itself confined to the approved
episode. The validator accepts the existing audible PCM s16le 44.1/48 kHz,
mono/stereo dialogue input. Alignment spans must be inside their line.
Limits: 100 speakers, 300 lines, 8 subtitle locales per line, 200 segments per
alignment and 10,000 total segments. No controls, bidi overrides, markup, or
SRT timestamp injection are accepted in strings. The result is a normalized
payload and deterministic SHA-256, with `lipSyncVerified:false`,
`semanticQa:"human_required"` and external execution and auto-publication false.

`timedDialogueSrt(manifest, "vi")` produces a sidecar with exact line
times and translated text. If no translation exists, the spoken text is used
only when its locale exactly matches the requested locale. Missing captions
otherwise fail, unless explicitly requesting `{allowMissing:true}`; an empty
export always fails. A digest is an integrity check, **not authentication**.

## Local owner integration

- After the approved episode and WAV upload, post the normal
  `/api/v3/owner/set_dialogue_track` request with optional `timedManifest`
  equal to the input defined above. Owner confirmation, rights attestation,
  exact WAV bytes, the sealed episode timeline, and expected dialogue revision
  are still required. The normalized manifest is capped at 256 KiB, and owner HTTP requests obey the existing 64 KiB request-body cap.
  Existing clients without a manifest retain their behavior; clearing/replacing
  the track without a manifest clears its prior timing metadata.
- The owner HTTP adapter independently verifies WAV bytes before accepting,
  exporting or finalizing the dialogue. The manifest payload and digest are
  included in the versioned track, so the existing assembly and final gates
  reject stale dialogue metadata even if the WAV bytes have not changed.
- The REST path accepts authored timing/alignment **only** until an actual
  verified measurement-report receipt import exists. The standalone validator
  supports report-bound measurements; arbitrary claims supplied by HTTP clients
  cannot enter that path.
- Post `{episodeId, expectedRevision, locale}` to
  `/api/v3/owner/export_timed_dialogue_srt`. The response includes
  `subtitlesSrt`, exact WAV and manifest SHA-256, revision, explicit locale and
  `lipSyncVerified:false`. A missing translation, stale revision, tampered WAV
  or absent manifest fails closed. This sidecar does not silently overwrite
  the existing final delivery's approved plan subtitle file.
- A later provider adapter may supply measured timing reports. Store each job
  and input/output receipt in private state, use a separate explicit free-only
  configuration, and preserve human review before upload/publication.
  Separate audiovisual evidence remains required to validate mouth motion,
  facial acting, continuous dialogue and cross-cut rhythm.

## Tests

`node --test test/timed-dialogue.test.js`: pure deterministic tests for
receipt binding, bilingual SRT, overlapping or out-of-range timings, provenance,
alignment limits, injection, stale digests and missing-language behavior.
No model, cloud dependency or credentials are needed.

The owner HTTP end-to-end test in `test/owner-studio-dialogue.integration.test.js` uses an actual FFmpeg-generated synthetic WAV and checks authorization, exact receipt, SRT, stale assembly, measured-claim rejection, tampering and final approval.
