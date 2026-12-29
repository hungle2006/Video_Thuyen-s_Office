# Animation Engine 3.9 — V2 cinematic story prototype

The approved artistic direction remains Miko/Luna V2 (original rigid joint geometry), not a deformable model or generative video provider. The user-approved art choice does not replace local owner approval.

## Fixed scene: Energy Cell
15 seconds, four camera shots, 180 distinct authored frames at 12 fps; CPU preview 288 × 512. The action moves actor roots, legs/knees, head, eyes, rigid arm joints, animated facial curves, light energy and battery. Two-link analytic IK solves wrist and ankle target points. The sequence includes two footfalls, reach, lift, handover and reaction. It is not a finished film: no audio, no general collision guarantee, no lip sync, and preview-level sampling.

## Reproduce locally
Install Blender 4.3+ and FFmpeg/FFprobe from their official distribution. Use the exact owner-delivered V2 Blender source from the editable ZIP (SHA-256 recorded in manifest). The fixed script does not download anything or accept arbitrary commands. On the selected computer:
```sh
python scripts/animation/render_preview.py --source /path/to/miko-luna-studio.blend --out /path/to/new-animation-job
```
The runner checks source identity, records the profile and script hash, prepares an editable Blender scene, renders frames with bounded timeouts, then verifies 180-frame silent H264. Resume only with the exact same source/job and matching prepared scene receipt (add `--resume`); it never overwrites a completed preview. Invalid or partial assets fail closed. The editable animation .blend is delivered separately. It contains actual keyframes, not video-image movement.

## Office API
- `/animation` previews the bundled original draft and verifies its bytes with owner token.
- `factory_workspace` actions `animation_catalog`, `animation_verify`, `animation_plan` use the fixed scene `energy-cell-v1`. Catalog and verify cannot render or approve. Plan requires the exact approved V2 series bible and returns an unapproved hash-bound draft. No internet, paid model, or arbitrary commands are invoked through the API.
- Preserve prior V1 and V2 art packs. Preview media SHA, motion receipt SHA, V2 pack hash, actual 180-frame count and dimensions are checked. This is a real motion pipeline for a **single authored scene**, not a general animation generator. Production workflow still requires manual review and real approved final media.
