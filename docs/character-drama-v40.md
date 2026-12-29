# V4.0 — Character & Drama Studio (first generalization)

The owner requested both anthropomorphic animal drama and speaking fruit/object drama. This release adds three original, rigged 3D archetypes and reusable **planning** controls. The existing robot series remains a technical example, not the only story mode.

## Original 3D family pack
- Gạo, an ivory goose with webbed feet, wing arms, expressive eyes, beak and articulated jaw.
- Táo Nhỏ, a red lobed apple with stem, leaf, expressive face, hands and legs.
- Bác Tách, a mint ceramic hollow mug with handle, eyes, mouth, hands and legs.
- Each has an independent shared rigid control hierarchy (root, torso, hips, head, jaw, two eyes, arm and leg joints). Actual geometry, not a generated still. No lip sync, voice or general motion generation has been implemented for these archetypes yet.
- CPU Blender 4.3.2 + OIDN, original procedural modeling only. The `character-families-v1` pack is a proposal requiring creative review; prior Miko/Luna packs remain immutable.

## Drama planning and owner approval
`factory_workspace` now accepts `character_catalog`, `character_verify`, `drama_catalog`, `drama_clarify`, and `drama_plan`. It clarifies missing template, runtime, spoken language and audience. The first three Vietnamese family-friendly original templates cover animal, fruit and object lead roles with hooks, goal, conflict, choice, emotional payoff and next-episode hook. 30–45 seconds, 6 timed shots. Each draft includes original text dialogue and a digest-bound `seriesPlan` compatible with the existing local series planner; no automatic execution, dubbing, spending or publishing.

Art Studio can verify and pin the new exact character manifest to a local series bible. The owner's exact bible and episode approvals remain necessary. The user has approved supporting both family types, not these specific character designs, story scripts or production assets.

## Rebuild
```sh
blender -b -t 3 --python scripts/characters/build_character_families.py -- /tmp/office-characters
python scripts/characters/package_families.py /tmp/office-characters public/character-assets
```
Use an OIDN-enabled Blender. Open `/characters` for the model preview and catalog. Full dialogue audio, synchronized mouth poses, animal/fruit-specific motion and high-resolution final production remain later steps.
