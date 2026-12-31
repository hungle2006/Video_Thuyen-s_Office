---
name: film-production-recipes
description: Plan, resume and quality-check original 2D/3D short episodic films with reusable shot recipes, hybrid real-motion production, exact dialogue timing, private durable delivery and free-only provider routing.
---

# Film production recipes / Kỹ thuật dựng phim

Use this skill for new episodes or targeted revisions. It is a provider-neutral
production recipe, not a model, provider credential, publishing permission,
private story archive, or proof that the current remote tools are connected.
Read [AGENTS.md](../../AGENTS.md) and the
[recipe runbook](../../docs/production-recipes.md). Existing Office approval,
security, tool scopes and data model remain authoritative.
Use the [machine-readable catalog](recipes.json) or run
`node scripts/production-recipes.mjs --list` and then
`node scripts/production-recipes.mjs <recipe-id>` from the repository root.
These are static guidance and checks, not an authorization or execution queue.

## 1. Resume from the correct revision

Recover three distinct layers:

1. **Public reusable method:** this skill, code, recipe runbook and tool/test
   contracts. Do not commit live creative material.
2. **Owner-private project:** series bible; locked original character references
   and character/voice designs; exact script, translations, shot/camera/acting
   plan, approved edit revisions, previous master and next-episode hook.
3. **Owner-private operational state:** render registrations, authorized
   provider/workspace identity, observed limits, per-shot receipts, durable
   artifact locations, SHA-256/size/frame/decode checks, review decisions and
   scoped completion-signal configuration. Credentials belong to the separate
   approved secret store/browser, never a handoff.

Read the versioned [revision-memory and corrective playbook](../../docs/production-revision-playbook.md) before any retake or resume. For every defect, persist the actual observation, affected frames/line, old and new revisions, hypothesis, exact change, dependent checks, result and next action in the private revision log. Keep passed versions intact. Do not reconstruct missing project state from memory.

Obtain current authorized files, verify bytes against their recorded digests,
and mark missing sources as missing rather than inventing history. A local
copy, archive claim, job event, or public PR does not prove a rendered clip.
For actual Office APIs see [local studio](../../docs/integrated-local-studio-v42.md)
and [maintainers](../../docs/maintainers.md). Use the actual deployed branch's
capabilities; do not assume optional archive, timing or cloud features exist.

Before coordinating multiple production agents, read the [frame-locked film production team](../../docs/film-production-team.md) runbook. It separates actual rig/temporal character acting from layered prop effects, requires a budget-checked critical pilot before costly batching, and adds CPU media diagnostics that never certify aesthetics or release.

## 2. Story, performance and shot recipes

- Specify target audience, genre, cast, story premise, language, subtitle
  language, approved episode count, duration and vertical 9:16 delivery. Ask
  about material contradictions. Keep fiction separate from owner-supplied
  real events. Preserve the approved facts and ending hook of the last episode.
- Build original micro-drama: show an event in the opening seconds; give each
  actor a specific motive and obstacle; escalate through physical choices,
  clues or evidence; turn the conflict logically; pay off one setup and end on
  one earned unanswered consequence. Use fast cause-and-effect edits, not
  random shock or repeated standing-and-talking scenes. Do not copy a specific
  viral video's characters, dialogue, footage or protected music.
- In an anthropomorphic fruit drama, lock the shape, skin, eyes, clothing,
  proportions, color and voice for each original character. If English fruit
  names or English dialogue with Vietnamese subtitles are selected, preserve
  that choice throughout; other series may use Vietnamese speech. Do not
  silently switch languages across cuts.
- Per shot specify one clear physical objective (e.g., snatch an object,
  tighten a grip, turn, retreat, run or resist), body pose, gaze, expression,
  speaker, actual line, listener reaction, camera, continuity prop, start/end
  state and planned duration. Record subtitle language separately.
- Make emotion playable: gesture begins before the words, eyebrows and jaw
  react, eye line meets the listener, mouth opens and closes with speech,
  breath ends the reply. Let expressions and posture carry fear/anger/relief.
  Insert original prop/evidence/reaction footage at natural beat boundaries
  or when mouth correspondence is unusable; don't cover every speaking face.
- 3D: reference-first, full-body performance and intentional close-ups.
  Maintain lighting and screen direction. An expressive close-up has its
  place, but a still-motion pan is not articulated character animation.
- 2D folk horror: coherent geography and atmospheric locations, full-body
  movement (walking/running/turning), mouth and eyes acting, native or
  separately pinned dialogue, a motivated scare. Startle a viewer with a
  rapid, visible in-story reveal near the beginning rather than just loudness;
  earn later scares with tension, clue, short stillness/breath, action and
  reaction/cut. Make the scary reveal advance the mystery. Avoid flashy
  strobing, excessive playback volume, random jumps or recycled static images.
  Native 2D movement and shot-by-shot editing are preferred over slideshow.

Example generic beat plan (not a specific private series): a character finds
a missing object; a rival denies it; the character physically checks a clue;
the rival realizes the clue exposes the lie; a third character reveals the
clue links to a bigger secret. Each line earns a visible reaction.

## 3. Hybrid provider routing and recovery

Use owner-authorized references and approved shot revisions. Seal the input
spec hash (script, dialogue revision and references included) before submission.
Give each shot a stable project/episode/shot/revision identity. A different
input version must never silently reuse an old approval.

- Select actual full-motion clips from an authorized web workflow, an approved
  provider call, or local model/Blender where resources and rights permit.
  Google Flow is a **manual, authorized UI handoff**, not a verified direct
  Flow API. Use the selected official UI and download actual original output
  via its provided control. Model, credit, queue, and resolution choices depend
  on current observed availability, not assumptions.
- Before a Modal GPU job or web generation, verify included credits, per-shot
  cost, current no-additional-spend limit and rights. No paid API, new purchase,
  plan change, quota evasion or billing activation. If free/covered capacity
  is unavailable, stop and state the blocker. Use existing satisfactory
  output, do not rerender simply to retrieve it.
- Register one unique job for each exact revision; inspect existing jobs first.
  A queued/running/uncertain job needs reconciliation, not resubmission. A
  completed but inaccessible job needs **recovery**, not more GPU. Confirm
  the actual provider result and terminal receipt; retrieve the precise
  artifact without starting another render. Technical failure permits a
  reviewed new attempt only when eligible and not duplicated.
- Immediately copy verified output into authorized private durable storage
  (Office owner storage or owner-approved Drive/Library) before ephemeral
  jobs/notebooks expire. Store a per-shot digest manifest with bytes, frame
  count, version, result identity and actual independent decode/QA records;
  retrieve the stored copy and compare its digest. Never make private media
  public merely to move between agents.
- Use the existing [Modal event bridge](../../docs/modal-signal-runbook.md)
  and [CI wake bridge](../../docs/ci-wake-bridge.md) only for minimal registered
  completion markers. Independently check sender, exact job/run, output
  receipts and private copies. No event means a bounded authorized status
  check, not guessed progress. GitHub CI PASS does not prove film output.

## 4. Dialogue, edit, subtitles

Measure actual speech before setting scene durations. Keep each complete
utterance in its own exact source WAV; use 48 kHz or supported PCM format.
Preserve original voice, polarity, timing and rhythm; deliberate silence
and breath belong in the timeline. Use a single continuous final dialogue
track or retain verified native scene dialogue where appropriate. If combining
native and replacement speech, compare original WAV and recovered embedded
audio via a waveform check, record correlation/lag and keep audio anchored to
the full approved line. After the final mux, repeat the comparison against the exact approved source line for **every replacement speech segment** at its planned edit position; an ingress-only check misses editing mistakes. Analyze both decoded mono PCM signals at a common sample rate (the helper uses 4 kHz), examine the entire line without dropping opening or ending samples to improve correlation, and record coefficient, approximate lag and sample count per line. The project-specific threshold must be documented and failures investigated. Do not equate correlation with phoneme-level lip sync.
Avoid truncating or accelerating complete words to fit; recut imagery or
revise lines. Check the troughs and peaks and level transitions, correct
clipping; listen to the entire master.

Use independent ASR as a diagnostic: report actual sample/language,
recognizer output, mismatched words and uncertain lines. Synthetic or noisy
ASR errors are possible; don't claim perfect transcription or lip sync.
Review actual relevant mouth frames and full motion across each cut. Preserve
native audio-video association when already good. Keep originals unchanged.

Align subtitles to actual audio start/end in the selected language. Retake
unintelligible lines; avoid overlay truncation, altered meaning, false captions
or caption spill across scenes. Preserve platform provenance/watermarks.
If a generated clip contains genuine hallucinated text (not platform
attribution), consider a non-destructive reframe or approved retake only after
checking the important face/body/action remains visible. Record the reason,
crop geometry and original digest. Use rights-cleared voice/ambience and
original nonmusical foley; don't reproduce protected music.

## 5. Evidence, final approval and handoff

- For each shot: authenticated job receipt, actual byte hash, file size, full
  decode, correct usable frame span, durable private readback, sampled frames,
  motion/acting/identity/prop/continuity/caption review, dialogue and rights.
  Technical checks do not establish artistic quality. Return the observable
  defect, timecode, exact revision and concrete remediation.
- Assemble approved current versions only. Export MP4 9:16, SRT, private
  manifest and separate cover. Optional short end cover after all story
  frames for selection, not interrupting a line. Confirm frame count/fps,
  audio duration and decoded peak, no unreadable/cropped captions, no broken
  lines, no duplicate clips, listen/watch first-to-last; final owner review.
- Label status precisely: planned, registered, rendered, retrieved, technical
  evidence consistent, artistically reviewed, owner-approved, delivered.
  Publication remains a separate manual choice.
- Return actual master/cover/source files to the authorized owner destination;
  record digest, size, timings, per-shot evidence, current QA limitations and
  the next concrete episode action in private storage. Future AI starts with
  this approved private checkpoint, not a reconstruction from chat.

## 6. Corrective gates and continuation

- A technically valid clip may still be HOLD when a required prop is missing, a reveal is visually incoherent, a character changes identity, a line changes meaning, or motion is static. Review the adjacent cuts and repair only the smallest causal defect set. Retake exact missing/failed material only after reconciling registered jobs and live budget.
- Explicitly check CPU-supervisor plus GPU/container concurrency, model/image build and storage costs; read actual selected-account usage history if the observed balance differs from estimates. Bound startup/execution time and retry count. Preserve real source/reference/voice assets and receipts in durable private storage before an ephemeral workspace can reset.
- Never treat a dropped negation or other meaning-critical ASR mismatch as harmless simply because waveform lag is zero. Listen to the actual full line; if unresolved, retake or HOLD. Version the new speech, dependent shots and final mux. Visual mouth, acting and prop checks remain separate.
- A registered film-level PASS signal is only eligible after the actual current full master, caption and private evidence receipts pass the applicable checks. Do not emit it for preproduction, code CI, a provider batch, a partial film, or a technical metadata match with unresolved major/critical defects. Use the exact authorized event convention and independent readback documented in the [revision playbook](../../docs/production-revision-playbook.md#6-final-gate-and-completion-events); it never grants publication, spending, owner approval or merge authority.

The [standalone receipt helpers](../../src/v3/production-recipes/gates.js)
support deduplication and consistency checks. They do not interpret a file,
call providers, verify event authentication, judge mouth movement, or publish.
