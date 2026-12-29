# Hybrid reference-first cinematic workflow

The default is original, cinematic anthropomorphic drama rather than primitive
rigged meshes. Existing Blender assets remain an optional aid. Use the
local-only existing factory tool. No provider credentials or billed calls are
needed for planning. No automatic model invocation, publishing or approval.

1. Call `factory_workspace` with projectId and action `hybrid_catalog`.
   It returns a 33-second, six-shot Vietnamese pilot. A custom story is
   supported with title, synopsis, continuity and 3–8 shots (15–60 seconds
   total), each with character cast, action, camera, emotion and dialogue.
2. Owner uploads original or licensed reference JPEGs through the existing
   draft episode upload. Upload an identity sheet, then distinct start frames
   for each shot; optional end frames. Store the original asset IDs and
   returned SHA-256. Files remain private, not committed or publicly hosted.
3. Call `hybrid_clarify` for missing fields. For `hybrid_plan`, provide
   `hybridBrief: {identityReferences: [{assetId, sha256}], shotReferences:
   [{shot: 1, start: {assetId, sha256}}, ...]}`. Optional `story` follows
   the catalog shape. Both identity and shot files are byte-verified in the
   same authorized project. Output includes shot timing, original dialogue,
   prompt, camera, reference receipts, visual-QA checklist and SHA-256.
4. This is a draft. The `seriesPlan` is a compatible authoring input, not a
   substitute for owner approval. Use existing series bible/plan gates and
   episode spec. Select the correct reference images on each episode's shot
   in the owner preview; its approved package freezes their actual receipts.
5. Export the approved package, generate real footage only on an explicitly
   authorized available provider or free GPU, then upload MP4 through the
   normal production route. Inspect decoded video, sample frames, independent
   review, correction and owner approval per shot. Assess lipsync and temporal
   identity separately; a still-image animatic cannot clear these checks.
6. Assemble only approved current shots. Do not publish automatically.

The current mode is model-neutral manual external import, not installed
image-to-video inference. No guarantee about free model quotas, VRAM or
quality. This feature leaves the existing read-only cloud staging unchanged.
