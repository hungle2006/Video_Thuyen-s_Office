# Art Studio 3.8.1 — cinematic Miko & Luna proposal

The owner chose to retain both robots but refine their visual design for an all-ages cinematic series. The V2 pack is an **unapproved artistic proposal**, not an animation or generated film.

- Original geometry, hand/finger pieces, darker ceramic materials, metallic head/back/limb details, distinct rounded and square silhouettes, shaped eyes with pupils/highlights/brows and six authored expression presets.
- Original observatory-workshop set, diegetic amber energy cell, warm key and cool rim light, shallow depth of field. Blender Cycles CPU; no provider calls.
- Each version has an immutable manifest. V1 remains at its original URL and exact hash; V2 is at `/art-assets/v2/`. Select the draft in Art Studio or call `factory_workspace` with `action: "art_verify", packId: "miko-luna-3d-v2"`. Omit packId to preserve V1 behavior. Match exact manifest SHA during series review and package checks.
- Owner review of the series bible and production package remains required. Local render checks are not artistic approval.

Rebuild the editable V2 scene:
```sh
blender -b -t 6 --python scripts/art/build_cinematic_robots.py -- /tmp/miko-luna-v2
python scripts/art/package_pack.py /tmp/miko-luna-v2 /tmp/miko-luna-v2-pack
```
The independent Blender and packaging scripts use no external assets. Retain generated files in a distinct directory; never overwrite a previously pinned V1 bundle.
