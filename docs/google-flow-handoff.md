# Google Flow handoff (manual, free-only)
Reviewed 2026-12-30. This is an interchange workflow, not a direct Flow API or an installed generator.

## Provider and budget
- Official Flow UI: https://flow.google/
- Getting started: https://support.google.com/flow/answer/16353333?hl=en
- Credit and generation limits: https://support.google.com/flow/answer/16526234?hl=en
- Export: https://support.google.com/flow/answer/16935308?hl=en
- Gemini Omni API: https://aistudio.google.com/docs/omni ; pricing: https://aistudio.google.com/docs/pricing#gemini-omni-1.2-flash

Flow documents 50 daily credits for eligible non-subscribers, subject to availability and rate limits. Check the owner's actual balance and cost per generation in the UI before starting; stop if unavailable. Direct Gemini Omni 1.2 Flash developer API is paid, not a mechanism for spending Flow UI credits. No public Flow generation API using those credits has been verified. No private endpoints, token extraction, purchases, plan changes or automated retries. Preserve any provenance or AI watermark.

## Shot interchange
1. Export an approved shot plan and the exact version of owner-approved character/reference images. Per shot record episode ID, scene/shot ID, revision, portrait 9:16, duration, source asset hashes, original prompt (camera, performance, action, continuity), speaker and timed dialogue. Keep inputs private.
2. Use the owner-authorized Flow web interface. Enter the approved prompt and approved reference images; inspect the chosen model, available credits and generation count. Do not assume unsupported resolution, lip-sync or free generation. Avoid generating music; use a motion-only or speech-only prompt and separate approved audio where appropriate.
3. Download the selected original video via Flow's documented UI. Map the downloaded file to the same shot ID/revision; never claim Flow output based on a prompt or job status alone.
4. Import the actual clip through the existing owner clip upload route, pin its SHA-256, verify full decode, duration and orientation, inspect movement, expression, character continuity and mouth timing. Do not mark the shot approved if it fails.
5. Assemble with approved continuous dialogue and language-specific SRT; inspect all cuts and final audio. Maintain private source and receipt metadata. A local verified import can be used as the completion checkpoint; Flow web has no verified callback here. For external render providers continue to use the registered CI/Modal event bridge.

MCP remains an Office-facing interface for plans, revisions and scoped operations; it does not confer Google account access. Flow credentials stay in the owner's browser and are never embedded in the archive, MCP configuration or GitHub.
