# OSS film toolkit: Gemini research and implementation

Research requested 2027-01-01. Gemini on the owner's Pro subscription,
selected deeper-analysis Neon mode, proposed 13 sources and three practical
changes. Its suggestions were independently compared with official upstream
documentation. Gemini did not read the project tree; the implementations
below use the actual Office architecture. Account details and raw chat are
not embedded in this public repo.

## Source review and disposition

| Upstream | License / rights | Office decision |
| --- | --- | --- |
| [OpenTimelineIO](https://github.com/AcademySoftwareFoundation/OpenTimelineIO), [license](https://github.com/AcademySoftwareFoundation/OpenTimelineIO/blob/main/LICENSE.txt) | Modified Apache-2.0; no model | P0 official Python 0.18.1 optional sidecar, exact media references; not a renderer |
| [FFmpeg filters](https://ffmpeg.org/ffmpeg-filters.html), [source](https://github.com/FFmpeg/FFmpeg) | LGPL/GPL depending on build configuration | P0 actual integrated offline full-decode QA; not scene meaning or lipsync |
| [Rhubarb Lip Sync](https://github.com/DanielSWolf/rhubarb-lip-sync), [license](https://github.com/DanielSWolf/rhubarb-lip-sync/blob/main/LICENSE.md) | MIT with bundled third-party notices | P0 optional bounded CLI, phonetic mouth cues; Vietnamese performance requires review |
| [PySceneDetect](https://github.com/Breakthrough/PySceneDetect) | BSD-3-Clause; OpenCV dependencies | P1 candidate scene transition/cut detection; dark fades can need threshold review; not installed |
| [Blender](https://github.com/blender/blender), [license](https://www.blender.org/about/license/) | GPL-2.0-or-later default; some modules permissive; artwork separate | Existing original rig scripts; P1 more actual character acting, optional standalone runtime |
| [OpenToonz](https://github.com/opentoonz/opentoonz/blob/master/README.md) | modified BSD for core, separate third-party terms | P1 2D rig/Plastic-tool workflow; test genuine body acting, not installed |
| [Krita](https://github.com/KDE/krita), [license](https://krita.org/en/about/license/) | GPL-3.0, original artwork separate | P2 source layers/2D art; keep stand-alone, do not vendor |
| [whisper.cpp](https://github.com/ggml-org/whisper.cpp) | MIT code; pin exact multilingual weights and rights independently | P1 CPU transcription and speech completeness, no native runtime bundled |
| [WhisperX](https://github.com/m-bain/whisperX) | BSD-2-Clause code; alignment and diarization model terms vary | P2 validate Vietnamese model and benchmark before using, no default heavy dependency |
| [VieNeu-TTS](https://github.com/pnnbao97/VieNeu-TTS) | Apache-2.0 project code; model/voice-specific rights, no unconsented speaker cloning | P1 benchmark open CPU Nano/Turbo; no automatic download, use owner-approved voice and explicit model revision |
| [F5-TTS Vietnamese](https://github.com/nguyenthienhy/F5-TTS-Vietnamese), [ViVoice model card](https://huggingface.co/hynt/F5-TTS-Vietnamese-ViVoice) | cited ViVoice checkpoint CC-BY-NC-SA-4.0; not for monetized production | Block this checkpoint for commercial video; no install |
| [LivePortrait](https://github.com/KlingAIResearch/LivePortrait/blob/main/LICENSE) | MIT code, bundled InsightFace models noncommercial research only | Block default commercial route; even alternative licensed detector cannot animate whole body |
| [better-sqlite3](https://github.com/WiseLibs/better-sqlite3) | MIT | P2 evaluate migration with backups and concurrency tests later; preserve current atomic JSON store now |

No claimed laptop RAM/VRAM benchmark for uninstalled tools. Prefer CPU-only
or one explicit GPU worker at a time. Do not treat source license as a model,
voice, training corpus, stock-image or output license.

## Actual code integrated (zero external-render spend)

### 1. Media QA inside existing worker
`src/v3/quality/media-scan.js` uses FFmpeg blackdetect, freezedetect,
silencedetect and EBU R128. Worker runs a full primary video/audio decode
with bounded time/buffers, no network protocols, and requires completion and
measured audio metrics if an audio stream exists. It returns intervals, frame
count, loudness and peak; flags are visible in owner review. No artistic
approval or automatic provider dispatch. Intentional pauses and dark shots
can be human-reviewed; no blanket automatic rejection of horror shots.

### 2. Editorial cut interchange
Authenticated local owner endpoint `GET /api/v3/editorial/:episodeId` / button
in the owner console. Only final approved assembly and current approved
source versions; verifies bytes, duration and dialogue source. No public
preview route or remote MCP exposure. Download the JSON and corresponding
media, with UUID filenames, to an owner-private directory. Optional sidecar:

```sh
python -m venv .venv-otio
# activate the venv for your OS, then install official OTIO package:
python -m pip install opentimelineio==0.18.1
python tools/otio/export_timeline.py EDITORIAL.json --media-dir PRIVATE_MEDIA --output CUT.otio
```

The tool writes a new file only and round-trips through the official OTIO API;
it refuses missing or mismatched bytes, unsupported duration and implicit
padding. Video cut and dialogue references are not exact recreation of
FFmpeg resampling, padding, mixing or final audio. No fabricated claim of
CapCut/Resolve interoperability; test target application separately.

### 3. Approximate mouth cue sidecar
`src/v3/dialogue/rhubarb.js` validates actual PCM WAV, explicit installed
binary SHA-256, timeout and bounded JSON. No auto-download or default
execution. The output contains timings, shapes A–H/X, frame indices and WAV
digest without private input paths. Very short cues can be sub-frame; review
before using them in edited rigs.

```sh
node scripts/rhubarb-cues.mjs RHUBARB_BINARY APPROVED_BINARY_SHA256 VOICE.wav CUES.json 24
```

Use original, consented speech, no voice cloning by default. Phonetic
recognizer is language-independent and approximates shapes; does not prove
Vietnamese syllable transcriptions or lip-sync quality. Operator reviews
real animation at normal playback speed.

## Verification
- Synthetic clips: fully black/frozen/silent fixture and moving silent fixture,
  with full decode, missing audio policy, malformed log checks.
- Owner integration: existing local inspection, assembly and editorial export
  including unauthorized request and wrong source bytes.
- Official OpenTimelineIO 0.18.1 round-trip is tested using a temporary isolated
  install, not a new base dependency.
- Rhubarb parser and pinned-executable refusal tested. Native execution is
  optional and was not benchmarked on user's Windows machine.
- Base Node package remains dependency-free; no cloud/remote security
  changes, no model downloads or automatic GPU jobs. Existing owner gates and
  24 local MCP tools remain compatible.
