# V3.9.1 — native 24 fps cinematic refinement

The 15-second Energy Cell story keeps the exact original V2 art pack and source Blender scene. V3.9 remains immutable and is still independently verifiable. The new revision is `energy-cell-cinematic-v1`.

## Art and motion changes
- Native 360-frame performance (24 fps, 360×640), no frame interpolation. New timeline keyframes for clearer footfalls, weight shift, head and eye performance, wrist grip direction and controlled celebration. Sampled ankle target error and fingertip distance to the cell are checked; these are limited analytical checks, not proof of general collision-free animation.
- Four deliberately reframed shots, mild depth of field and subtle camera movement. Original character geometry, color, rig hierarchy, and story preserved.
- Blender official 4.3.2 Linux binary downloaded from [Blender](https://download.blender.org/release/Blender4.3/) and verified using its provided SHA-256 manifest. Cycles CPU + Intel Open Image Denoise RGB/albedo/normal passes at 8 samples. This improves the prior noisy CPU draft without paid GPU.
- This is still a motion/visual prototype with no audio; not 1080p final film, general-purpose animation generation, or artistic/production approval.

## Local reproduction
Use an official Blender build with OIDN support and FFmpeg, FFprobe. Exact selected V2 .blend is in the owner's V2 editable ZIP.
```sh
python scripts/animation/render_cinematic.py --source /path/to/miko-luna-studio.blend --out /path/to/new-cinematic-job
```
Optional `--blender` selects the locally installed, OIDN-capable Blender executable. `--resume` only accepts the same source, script, profile and prepared scene hash. No downloads, paid calls or external execution from the Office API. The bounded local CLI renders the authored scene and checks decoded frame count/duration, dimensions and no audio. Use `seal_cinematic.py` to package the original result.

Animation Studio shows draft V3.9 and cinematic V3.9.1. MCP actions `animation_catalog`, `animation_verify`, and `animation_plan` accept the exact scene ID; old default remains unchanged. The plan checks the approved V2 series bible but never automatically authorizes render or publishing.
