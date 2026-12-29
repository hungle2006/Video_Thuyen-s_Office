# Series Studio V3.7 — serial animation pilot

## Specify & Clarify

Selected priority: recurring animated stories. The initial creative proposal
is **Miko & Luna — Xưởng Tí Hon**, two original helpful geometric robots in a
small magical workshop. Vietnamese, family-friendly, 9:16, no paid services.
These are provisional original demonstration characters, not the user's final
commercial show bible. Proposed production length for future episodes: 30–60s,
3–6 shots, with a hook, setup, problem, resolution and handoff. The technical
acceptance fixture deliberately uses two 5-second silent animatics, not two
finished cinematic or lip-synced films.

Before the first real season, decide character names, art style, target age,
voice and episode duration. For a first pilot use the defaults above; no
cloning of real voices, paid model calls, copyright music, stock download,
or auto-posting. Real motion, dialogue synthesis, character pose tracking and
image/video generation providers remain disabled until actual benchmark and
owner review. This stage is the series continuity foundation.

## Design

```mermaid
flowchart TD
 A[Character profile revisions + verified reference JPEGs] --> B[Series bible draft]
 B --> C[Owner approves exact digest]
 C --> D[Episode 1 script + shots plan]
 D --> E[Owner approves plan digest]
 E --> F[Create episode matching script and duration]
 F --> G[Existing production, rendering, source rights, QA]
 G --> H[Owner approves final master]
 H --> I[Checkpoint: final SHA + world state + next hook]
 I --> J[Episode 2 plan inherits checkpoint + same bible]
 J --> E
```

- Each project may have a serial story. The bible captures premise, world,
  visual style, audience and explicit character **revision IDs** plus exact
  reference hashes. An approved bible is immutable for the initial season;
  a future versioned-season migration is a separate feature. Updated character
  profiles do not silently replace a pinned appearance.
- Agent drafts use `factory_workspace` actions `series_set_bible`,
  `series_plan`, `series_get`, `series_get_plan`; existing scopes apply. Draft
  revisions are optimistic and stale edits fail. Owner approves bible and
  episode plan via `/series` (exact digest, local owner token). Original
  24 tools remain; no additional MCP endpoint or remote write.
- `create_episode` gets optional `seriesPlanId`; exact title/script/scene
  durations/prompts/acceptance, current unused plan, character/story animation
  profile and $0 USD required. Package includes previous checkpoint and pinned
  character revisions. Shot materials and eventual cut still use V3.5 review.
- After owner final approval the owner checks the actual final master hash,
  records observed world state and hook and seals a checkpoint. We do not claim
  semantic visual continuity is machine-verified merely because metadata is
  pinned; the owner or later independent vision QA must judge the rendered
  visuals. A stale, unfinished or mismatched final cannot be canon. Episode N+1
  cannot start until this receipt exists; no competing unfinished episodes.
- Keep the manual review gates and existing real FFmpeg path. Cloud is unchanged
  (read-only staging). No third-party providers or billing configured.

## Operational example

Create a project (e.g. via the existing first draft or owner console). Upload
legal character reference JPEGs into a draft reference-library episode, create
character profiles using `save_character_profile`, then supply explicit
`characterId` and `versionId` to the bible. The reference-library draft is not
counted as a numbered episode. Use `series_get` / `series_get_plan` to read the
current snapshot, approve in `/series`, then `create_episode` with the plan's
exact script and shots. Upload or render clips, verify source rights, inspect,
review, assemble, and approve final as in V3.5. In `/series`, enter the actual
ending observed from the final master and next hook; approve the checkpoint.
The next episode's `startWorldState`, `priorHook` and prior digest are filled
only from this checkpoint, not invented by the model.

### Pilot storyline

- Tập 1: Miko và Luna tìm được viên pin bí ẩn trong xưởng tối.
  Chốt mạch: lắp pin, cửa xưởng phát sáng. Móc nối: sau cánh cửa có gì?
- Tập 2: Cùng thiết kế nhân vật, cánh cửa sáng dẫn sang phòng mới.
  Chốt mạch: đã mở cửa, phát hiện phòng mới. Móc nối: sẽ chế tạo gì tiếp theo?

Both technical fixtures are silent geometric motion-from-still previews with
original source images; the test verifies real 720×1280 MP4s and 5s duration.
The visuals differ by setting, the reference-bible character hashes remain
unchanged even after adding an unapproved candidate redesign. Optional subtitle
sidecars describe the story. Captions are authored, not automatic ASR.

Run `npm run check`, `npm test`. For privately exported synthetic previews:

```sh
THUYEN_SERIES_PILOT_DIR=/tmp/office-series-pilot node --test test/series.integration.test.js
```

The test executes both episodes through actual localhost MCP, owner review,
JPEG ingestion, FFmpeg render/video inspection, rights receipt, final assembly,
world-state checkpoint and cross-episode handoff. Optional exports are test
artifacts only; no media should be committed. CI separately runs Firestore
emulator. No hosted production acceptance is implied.
