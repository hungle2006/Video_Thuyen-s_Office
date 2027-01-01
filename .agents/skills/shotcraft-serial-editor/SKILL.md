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
