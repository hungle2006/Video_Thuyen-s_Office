# Frame-locked film production team

A reusable, provider-neutral method for short 2D/3D serials. It does not
automatically create film, grant provider access or purchase credits.

## Roles and single source of truth

| Role | Deliverable | Acceptance |
|---|---|---|
| Director / continuity | Versioned shot manifest, canon, action, exact line, camera, in/out frame | Causal staging; fixed shot order; no duplicated clue or sound |
| Art / animation | Separate clean plate, foreground layers, skeletal rig (if used), motion clip | Real character movement, controlled contacts, no deformation |
| Motion-model operator | One reference-bound critical shot with model and live cost receipt | Independent visual approval before other shots are requested |
| Voice / sound | Locked isolated utterances, timed mouth cues, continuous Foley and ambience | Full words, speaker identity, lip correspondence, no clipped audio |
| Post-production / QA | Frame-addressed edit, hashes, media diagnostics and human visual review | All version-specific gates pass before final release |

A coordinator owns the manifest, allocates non-overlapping shots, prevents
duplicate render jobs, and integrates only approved artifacts. Sources and
media remain owner-private. A mechanically valid preview is never a final.

## Reuse first, with a clear split

- **Effects / props:** use a clean background and independently composited
  object masks, a physical pivot, authored acceleration/rebound and animated
  effects (water, ink, atmosphere). Prefer CPU frame render when suitable.
- **Character acting:** use a true skeletal/mesh rig with independent body,
  limbs, face, hand pose swaps and occlusion; or a real temporal video model
  with visible action. Never substitute whole-image scaling, panning,
  dissolving paintings, or interpolation for body movement.
- For a rig, lock footwear contacts, weight shifts and gaze; coordinate
  hand and prop anchors, deform clothing/hair with follow-through. Use
  separate clean plates, not a background containing a duplicate actor.
- Measure dialogue independently before shooting. One speaker per shot when
  possible. Native model output must be checked; forcing speech alignment
  does not prove the words were spoken or that their lips match.

## Primary open-source references

- [Godot 4 skeletal 2D](https://docs.godotengine.org/en/stable/tutorials/animation/2d_skeletons.html) and [deterministic movie export](https://docs.godotengine.org/en/stable/tutorials/animation/creating_movies.html): a reusable weighted rig.
- [Blender](https://github.com/blender/blender) and [Grease Pencil armature](https://docs.blender.org/manual/en/4.2/grease_pencil/modifiers/deform/armature.html): compositing and 2D/2.5D animation; test CPU render and optional denoiser separately.
- [OpenToonz](https://github.com/opentoonz/opentoonz): traditional 2D animation and skeletal Plastic Tool.
- [Wan2.2](https://github.com/Wan-Video/Wan2.2) and [ComfyUI native workflow](https://docs.comfy.org/tutorials/video/wan/wan2_2): temporal motion candidates; publisher hardware requirements and runtime offload tests are distinct. Verify local resource and free capacity; never assume a GPU can load the model.
- [VACE](https://github.com/ali-vilab/VACE): reference/pose control candidate, not guarantee of aesthetic quality.
- [ToonCrafter](https://github.com/Doubiiu/ToonCrafter): short cartoon inbetweening, limited native resolution and duration.
- [Montreal Forced Aligner](https://github.com/MontrealCorpusTools/Montreal-Forced-Aligner) and [Vietnamese models](https://mfa-models.readthedocs.io/en/latest/acoustic/Vietnamese/index.html): phoneme alignment. Use matching acoustic/dictionary version and verify OOV.
- [Rhubarb](https://github.com/DanielSWolf/rhubarb-lip-sync): a lightweight, less precise language-independent viseme guide; review manually.
- [OpenTimelineIO](https://github.com/AcademySoftwareFoundation/OpenTimelineIO): frame-accurate editorial timeline.
- [Kitsu](https://github.com/cgwire/kitsu-developer-documentation): shot and asset tracking practice.
- [OpenMontage](https://github.com/OpenMontage-desktop/OpenMontage) and [Raea](https://github.com/shinyobjectz/raea): orchestration, compositing, render and review ideas.
- [FFmpeg filters](https://ffmpeg.org/ffmpeg-filters.html), [PySceneDetect](https://github.com/Breakthrough/PySceneDetect): technical QC.
- [RIFE](https://github.com/hzwer/Practical-RIFE): optional interpolation inside an already acceptable shot; not a cure for anatomy or broken acting.

Do not copy source code or models without checking each license, weight,
voice and data terms. These links are choices to evaluate, not installed
dependencies or a promise of free availability.

## Validation and completion

1. Review appearance and intentional movement at normal and slowed playback.
   Inspect faces, fingers, limb count, feet and prop-contact frames.
2. Reject artifacts even if pixel motion or decoding passes.
3. Run the local CPU tool:
   `python tools/film-qa/media_qa.py input.mp4 --expected-frames 192 --json receipt.json`.
   It tests actual decode, frame count, constant presentation timestamps,
   dimensions, stream presence, sample and true peaks, and flags freeze,
   black, abrupt cuts and silence. It cannot pass aesthetics or release.
4. Verify all exact source utterances after final mux, check lip closures
   and alignment, and independently listen for continuity, clipping and
   abrupt cuts. Intentional holds or silence require review rather than
   indiscriminate interpolation or trimming.
5. Any revised shot gets a new hash and invalidates the old review. Preserve
   previously accepted shots and their exact decoded frame/voice evidence.
6. Only after all approved shot media, final timeline, complete audio, rights,
   final full decode and acceptance evidence are verified, issue the existing
   registered completion event. Never emit an event for a failed or pending
   render. A duplicate event must be idempotent.

Test utility with synthetic media:
`python -m unittest discover -s tools/film-qa -p 'test_*.py' -v`.
The utility uses local FFmpeg/FFprobe and Python standard library, makes no
network calls and never posts media.
