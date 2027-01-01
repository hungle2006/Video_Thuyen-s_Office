---
name: shotcraft-serial-editor
description: Edit and continue original serialized animated drama using voice-first, reusable motion clips, shot-specific editorial effects, private timelines and independent QA. Apply when continuing Thuyen's Office fruit-character episodes or when a user asks to adapt video-shotcraft to character film, not product UI demos.
---

# Serial film editing with shotcraft-inspired methods

Upstream: [video-shotcraft](https://github.com/Vincentwei1021/video-shotcraft), Apache-2.0. Its editable Remotion shots are useful for camera emphasis, evidence inserts, expressive reaction cuts and separate audio/caption tracks; it does **not** generate natural character performance. Do not use its product UI templates, animations, stock music or logos as replacement acting. No third-party code or sound is bundled here. Remotion has its own [license](https://www.remotion.dev/pricing); use it only when the owner's license fits, otherwise use FFmpeg and OpenTimelineIO.

1. Recover the latest private approved episode, story bible, exact dialogue WAVs, existing motion sources, character reference and hashes. Preserve the locked ending; use prior clips only when the action, wardrobe, location and dialogue are compatible. Avoid replaying the preceding episode's speech. Do not publish private footage or reference links.
2. Write the upcoming scene plan against the exact dialogue clock. Assign one dramatic intent per scene (accusation, evidence, realization, refusal, consequence), and keep the key words intact. Hold on the reaction after an important reveal; rapid cuts elsewhere. Use separate subtitle, narration/dialogue, environmental sound and picture tracks. No music unless user-provided/authorized and compatible with the requested film.
3. Choose each shot's route:
   - `reuse` only for actually recovered and decoded motion plus verified editorial compatibility.
   - `local-prop` for a specific non-character insert (document, phone, notebook, cup). If a spoken line is moved offscreen, explicitly record audio/eyeline and the editorial reason; never call a still image animated acting.
   - `model-motion` for a missing unique body gesture, moving actor or visible mouth; one exact shot attempt once existing outputs and included balance are verified. Keep one speaker visible; do not make listeners flap their mouths.
   - `hold` if exact voice, continuity or rights are missing. Never auto-dispatch.
4. Use the semantic idea from upstream camera recipes: a restrained push towards evidence, isolation pullback for a painful consequence, distinct cuts rather than repeated visual gimmicks. Do not freeze or warp a speaking actor. An extreme zoom needs a genuinely sharp source; limit to a deliberate reveal, not repeated whole-screen shaking or flashing. Read the current exact upstream card/demo if implementing it, not a remembered name.
5. Run the included read-only validator on a private shot board. It verifies contiguous frame counts, speech-fit, source decisions, hash requirements, and prevents unsupported motion substitution. Keep output outside public GitHub. Make a 10–15s low-cost editorial proof from existing real footage, then render missing motion only after quality and live $0-extra-charge budget checks.
6. Final review: decode all source frames, audit movement/contacts/mouth, audio waveform and independent ASR, caption safe area and sync, 1x human review if available. Report uncertain checks honestly, preserve original media watermark. Save project source/timeline/receipts privately and emit minimal completion signal only after accepted master. No automatic posting or spending.

The planner is advisory; it never calls a model, publishes, sends a message or accesses external accounts. Use it before selecting the render jobs, not as proof of image quality.


## CLI: progress, quality and GitHub receipt

Run from the repository root with Python 3.11+ and FFmpeg/FFprobe installed. Keep the board, receipt and media files outside the public repository. A receipt maps a shot ID to e.g. `{"state":"rendered","file":"S01.mp4","sha256":"<64 lowercase hex>"}`; queued/running/failed values are local reports until verified against the provider. Do not invent receipts.

```bash
python .agents/skills/shotcraft-serial-editor/scripts/office_cli.py status PRIVATE_BOARD.json --receipts PRIVATE_RECEIPTS.json --media-root PRIVATE_MEDIA
python .agents/skills/shotcraft-serial-editor/scripts/office_cli.py check PRIVATE_BOARD.json --receipts PRIVATE_RECEIPTS.json --media-root PRIVATE_MEDIA
python .agents/skills/shotcraft-serial-editor/scripts/office_cli.py github-run --repo OWNER/REPO --run-id RUN_ID --head EXACT_COMMIT_SHA --attempt 1
python -m unittest discover -s .agents/skills/shotcraft-serial-editor/scripts -v
```

`status` lists missing/reported/unverified shots; `check` verifies SHA-256, exact frame count, FPS, resolution and full video decode, flags prolonged stillness/black frames and exits 2 if incomplete. Default output is 720x1280; override with --width/--height for an explicit profile. A technical pass is not artistic acceptance: inspect actual motion, speech and subtitles, ASR and 1x playback before marking accepted. The read-only GitHub lookup uses the already authenticated GitHub CLI; it verifies repository, commit, run and attempt. Its success is not film acceptance.

The existing isolated GitHub Actions `office-ci-signal` job emits `OFFICE_CI_DONE v1 SHA RUN ATTEMPT` for same-repository PRs after the test job completes; the assistant must verify the exact bot, current head, run and result before resuming. This CLI is part of that test job. Actual private render completion remains the separate render receipt; do not emit film-done based on CI, a queued job or a technical pass. Keep media, dialogue, credentials, and private receipt paths out of public comments.
