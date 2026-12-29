# V3.8 Art Studio — cinematic 3D, family audience

## Direction selected by owner

Original Miko and Luna: two friendly toy-like ceramic robots in a night
workshop. Miko is taller, teal and brass; Luna is smaller, rose with petal-shaped
head accents. Warm energy-cell prop, three-point softbox/rim lighting, navy
workshop and depth of field. This is a proposed art direction, **not yet owner
approved art canon**. No copy of an existing show, commercial characters,
reference video, external images, music, voices or model output is used.

## Actual stage-one implementation

- Blender 4.3.2 Cycles CPU generated original 3D polygon meshes (133 scene nodes,
  95 exported meshes), materials, workspace lighting and a poseable rigid-joint
  hierarchy. Named head, torso, shoulders, elbows, wrists, hips, knees, ankles,
  eyes and antenna pivots for both robots. GLB 2.0 with no external URI/resources.
  This is rigid robot articulation, not a skinned human or completed movement
  library. No lip-sync or video AI is claimed.
- One 900×1200 original hero render, front/three-quarter/back views, six actual
  rendered expression variants (happy, curious, worried, surprised, determined,
  sad). Same mesh and palette; expression presets are numeric authored pose
  controls. The source Blender project can be opened and edited locally.
- Built-in `/art` gallery, static generic sample assets and owner-authenticated
  `/api/v3/art-pack`. The existing multifunction MCP `factory_workspace` adds
  `art_catalog` / `art_verify` (read-only; same authorized project scope).
- Asset pack manifest verifies each exact stored SHA-256/byte count, compressed
  GLB/raw digest, GLB structure, no linked external resources, named joint
  hierarchy and six expressions. Tests refuse damaged files, missing nodes
  and corrupt headers. Generic sample assets in `public/art-assets` contain no
  user files and are the only newly exposed static paths.
- Optional `artPackSha256` when creating a series bible pins the exact built-in
  art manifest; the owner approval and subsequent episode package verify the
  pack, and the series handoff carries the digest. Existing project character
  revisions, approved package hashes and final checkpoint remain intact.

## Reproduce / verify

On any authorized host with Blender 4.3+ and Python with Pillow:

```sh
blender -b -t 6 --python scripts/art/build_miko_luna.py -- ./art-build
python scripts/art/package_pack.py ./art-build public/art-assets
npm run check
npm test
```

`art-build` is a local intermediate, not committed. The checked-in pack is the
exact tested original sample rendered on the Dot cloud CPU. The source is
reproducible as a design but different Blender versions/hardware may produce
non-identical pixel bytes; new packages need fresh receipts and review. The
render took ~83 seconds for the entire pack on the cloud CPU, not a benchmark
of the owner's Windows laptop or a 24fps animated scene. No GPU, external API,
paid cloud provider, or runtime install is performed by Office.

The `.blend` source and raw `.glb` are additionally provided privately for
visual/design review. The public repo stores a compressed GLB and image
sheets only; retrieve raw GLB through the fixed local download endpoint. The
art pack verifies technical integrity, not visual taste. User must approve
creative direction before making this the canonical design for a real series.

## Next gate (V3.9, not included)

1. Pose/keyframe movement: blink, head turn, walk, reach, object interaction,
   reaction, camera; keep same meshes and exact art pack version. Verify actual
   movement and framing on 10–15s scene, not image zoom.
2. Check temporal consistency, clipping, planted feet, motion arcs, cinematic
   beat and visible stakes. A human reviewer signs sample before longer takes.
3. Measure CPU preview and high-quality render on the owner's authorized
   target; no silent GPU costs or live workload monopolizing the laptop.

Existing 24 MCP tools remain, with extra scoped actions in `factory_workspace`.
Cloud Firebase/R2/Queue and OAuth read-only boundary unchanged. No automatic
posting, music generation or third-party visual generation in this release.
