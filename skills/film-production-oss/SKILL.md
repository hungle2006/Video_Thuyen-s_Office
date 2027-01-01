---
name: film-production-oss
description: Reuse offline film QA, editorial exchange and audio mouth cues before spending rendering credits. Use when producing or repairing 2D/3D series, audio and motion.
---

# Film production OSS toolkit

Read [research and implementation report](../../docs/oss-film-toolkit.md) and
[production recipes](../film-production-recipes/SKILL.md). This skill is an
operational map, not authority to install models, upload private media or
spend credits. All model/voice rights require independent verification.

1. Preserve original source and approved revision. Inspect actual MP4 bytes.
   The existing local `inspect_video` tool now returns full primary stream
   decode, black/freeze/silence intervals, integrated loudness and true peak;
   the assembly result includes the same evidence. A flag is a review
   request; intentional black, silence or held animation can be justified by
   an editor. A missing metric or unsuccessful scan fails closed. No signal
   claims artistic approval, correct Vietnamese words or exact lipsync.
2. Export the approved editorial cut from the local owner console, then
   extend it without regenerating. Optional official OpenTimelineIO
   sidecar reads local media by exact SHA/bytes, exports a timing/reference
   timeline and round-trip reads it. It intentionally rejects sources
   needing padding and does not reconstruct the final mixed audio.
3. For stylized 2D/3D rigs, use the optional Rhubarb CLI adapter with an
   installed, independently verified binary. It recognizes approximate
   language-independent mouth shapes from an exact audible PCM WAV.
   The output is advisory; verify the visible mouth and full-body acting
   against actual speech. Never treat the shape labels as measured Vietnamese
   phonemes or autoapprove a performance.
4. Only new indispensable character/object motion should reach a video model.
   Consult [reuse-first](../horror-reuse-first/SKILL.md) before a new call.
   Do not replace full-body motion with pans or interpolation.
5. Separate base software, model weights and performer/asset rights. Use
   model-neutral interchange, explicit local CLI sidecars, bounded resources.
   No automatic external provider, queue migration, new MCP privilege, or
   publishing by this toolkit.
