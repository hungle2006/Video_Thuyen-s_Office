# Factory V3.6 — Specify / Clarify for Dot + Thuyen’s Office

## Reference analysis

A user-supplied 77.06-second vertical explainer (576×1024, 30fps) describes
four stages. On-screen labels were sampled and inspected; no source footage,
voice, music, captions, TikTok account, branding, or private user file is
included in this public repository. The video is a concept pitch, not proof
that these repositories work end-to-end or free of cost. The 7th and 8th names
are generic; the matches below are the best matching upstreams, not proof of
an exact URL shown in the video. All ten GitHub repositories were resolved
against upstream repository metadata on 2026-12-29; their observed HEAD revisions are pinned in `src/v3/factory/registry.js`.

| Time | Repo | Repository license | Office role / real constraint |
|---|---|---|---|
| 10–24s | [OpenCreator](https://github.com/krillinai/OpenCreator) (formerly KrillinAI) | Apache-2.0 | Script/workspace/bilingual pipeline patterns; keep Office state rather than install a second UI |
| 10–24s | [Social Media Research Skills](https://github.com/ScrapeCreators/social-media-research-skills) | MIT | Trend evidence, outlier hooks, comments; ScrapeCreators API key required; service and quotas separate from code license |
| 10–24s | [Local Deep Research](https://github.com/LearningCircuit/local-deep-research) | MIT | Research/document RAG and citations; choose local model and permitted search sources, benchmark |
| 25–39s | [FLUX.2](https://github.com/black-forest-labs/flux2), [klein 4B model card](https://huggingface.co/black-forest-labs/FLUX.2-klein-4B) | Apache-2.0 code/4B model | Thumbnail and original scene images; do not substitute noncommercial 9B weights; official baseline ~13GB VRAM; 6GB laptop is below published baseline, benchmark an authorized quantized/offload variant before enabling |
| 25–39s | [Kokoro 82M](https://github.com/hexgrad/kokoro) | Apache-2.0 | Lightweight TTS, original checkpoint does not establish Vietnamese capability; evaluate separate licensed [Vietnamese candidate](https://github.com/iamdinhthuan/Kokoro-Vietnamese) |
| 25–39s | [ACE-Step 1.5](https://github.com/ACE-Music/ACE-Step-1.5) | MIT | Original music provider candidate only; no model invocation, copying or protected-music fetching; rights review, resources and owner workflow required |
| 40–51s | [Short Video Factory](https://github.com/YILS-LIN/short-video-factory) | AGPL-3.0 | Batch montage and subtitles; independent concepts only, no copied source or runtime |
| 40–51s | [AI YouTube Shorts Generator](https://github.com/Anil-matcha/AI-Youtube-Shorts-Generator) | MIT | Timestamped highlight/crop/Whisper; actual upstream API mode and LLM ranking may require keys, use only permitted source media |
| 52–63s | [Podcastfy](https://github.com/souzatharsis/podcastfy) | Apache-2.0 | Two-speaker script/audio variants; LLM and TTS provider choice, licensing and Vietnamese benchmark separate |
| 52–63s | [Social Media Agent](https://github.com/langchain-ai/social-media-agent) | MIT | Archived upstream; draft and human-review pattern only; no old dependency installation or auto-publishing |

Licenses above describe repository metadata, not third-party model weights,
training datasets, stock clips, voices, generation provider terms or posting
permissions. No upstream packages are installed by this change.

## Specify

**Goal.** One factory orchestrator that receives an intent from Dot or owner,
asks only necessary questions, creates a revisioned campaign brief, collects
source evidence, then hands off to the existing episode/storyboard/rights/QA
pipeline. One source can later become a short, two-speaker podcast and platform
copy. The UI is not a competing chatbot. Keep existing Firebase/R2/Queue and
read-only remote cloud boundary. Existing 23 local MCP definitions remain; one
multifunction tool is added for drafting, not execution or permission grants.

**Defaults.** Vietnamese `vi-VN`; 30-second vertical short when short selected;
TikTok/Shorts as intended audience; zero USD; no paid calls, no external network
fetch by the factory tool, no automated publication. Render only owned or
appropriately licensed materials. Keep 16GB RAM and 6GB VRAM in mind. CPU
planning, transcript/speech and FFmpeg are separate from future GPU inference.
Do not assume any free GPU quota, cloud availability or model fit.

**Acceptance.**
- A draft missing topic, goal, audience, deliverables, channel, tone or source
  policy returns explicit clarification questions. Factual content requires
  at least one evidence entry, labeled submitted and not verified by the app.
- A project-scoped agent can create, clarify, record source evidence, view,
  list and inspect the repo registry; cannot approve, execute or access another
  project. A read-only scoped token cannot mutate via this tool.
- Source evidence is HTTPS metadata, not downloaded. Supplied views relative
  to supplied baseline can be calculated; no claim of verified engagement or
  guaranteed virality. No fabricated analytics.
- The state records exact revision and digest; owner-only approval of the
  current reviewed snapshot, rejection of stale approvals and post-approval
  edits; episode handoff requires exact campaign digest/project, 0 USD and
  same duration. Existing episodes remain valid.
- Six ordered planning artifacts: source pack, script, storyboard, assets,
  quality report, owner-reviewed delivery. Planned steps are explicitly not
  worker receipts. Existing FFmpeg still rendering and assembly remain real.

## Clarify (only decisions that materially change the output)

1. Primary format: educational news, story/animation, product review/ad, or
   clips cut from owned long-form footage? Default proposed: educational
   Vietnamese short, 30–60 seconds, source-backed where factual.
2. First deliverable: TikTok short only, or short + podcast + posting drafts?
   Proposed: short first, then reuse the same approved source pack.
3. Runtime placement: local CPU first, remote GPU only after free-tier and
   memory acceptance. A GPU benchmark requires a separate explicit decision.
4. Publication: manually review/export by default. Direct platform posting
   is not enabled; OAuth scopes and actual owner authorization are separate.
5. Desired cadence and channel brand guide: avoid inventing daily quota or
   guarantee of views; owner supplies examples and desired frequency.

## Architecture and implementation order

```mermaid
flowchart LR
  A[Dot / owner] --> B[Specify and clarify]
  B --> C[Evidence and source receipts]
  C --> D[Owner-approved campaign digest]
  D --> E[Existing episode pipeline]
  E --> F[Local FFmpeg QA + output]
  D --> G[Podcast script and social draft plans]
  F & G --> H[Owner review, export only]
```

1. **V3.6 implemented:** common registry, typed intake, clarify, source
   records, derived relative-view ratio, workflow DAG, owner approval and
   exact handoff to create_episode. Local owner UI `/factory` and one MCP tool
   `factory_workspace`. No actual third-party models or external social tools.
2. Next: scoped long-video ingestion and owned-source clip trimming, real
   ASR confidence and subtitles, narration mixing, original thumbnails.
3. Then: separately benchmark Vietnamese TTS, FLUX 4B on authorized hardware,
   approved stock evidence/source retrieval with licensing, and optional
   audio/podcast render. No provider is marked ready before actual receipts.
4. Distribution: assemble platform drafts from exact approved assets; result
   metadata only until user explicitly authorizes OAuth and publication.
5. Cloud: preserve staging read-only; live authentication/tenant-negative
   tests, private bytes, queue fencing and cost caps before any remote write.

## Local API / MCP usage

Open `/factory` with the local owner token, select/create a project, start a
campaign, fill brief fields, attach evidence, inspect the actual plan/hash,
and approve. Or use `factory_workspace` with `projectId`, `action` one of
`catalog`, `list`, `get`, `create`, `clarify`, `add_evidence`, and structured
`brief`, `evidence`, `campaignId`, `expectedRevision`, `requestId` as applicable.
AI may propose a plan but may not call owner-only approval. Once approved,
`create_episode` accepts `factoryCampaignId` (optional, preserves old clients),
links the hash and verifies short-video duration and budget. New MCP capability
uses the existing `memory` scope; no new cloud tools or provider network calls.

## Proposed pilot concept: “Một yêu cầu, một xưởng nội dung”

Original 30-second Vietnamese 9:16 explainer, not a recreation of the uploaded
video. Use Office's own branding and assets, no copied audio/visuals or music.
The assistant proposes and the owner approves the brief and sources. It can
then produce a voice-free storyboard preview immediately in the installed
FFmpeg lane; narration and any original background music are separately
reviewed future media work, not mandatory to deliver the first preview.

| Time | Storyboard beat | Evidence or acceptance |
|---|---|---|
| 0–5s | One plain-language request appears in a clean Office panel | Original title with no unverified automation promise |
| 5–11s | Researcher links source cards and audience questions | Source references with observed dates and no invented views |
| 11–17s | The outline becomes six storyboard cards | Original consistent typography and 9:16 safe zones |
| 17–24s | A local image clip, subtitles, frame/audio QA and task receipts | Actual FFmpeg preview, visible stage state; no fake GPU jobs |
| 24–30s | Finish MP4, SRT and draft podcast/social variants | Distinguish actual files from proposed variants; manual approval CTA |

Suggested visual direction: the Office's own deep navy panels and muted rose
accent, restrained motion, readable Vietnamese type and stage progress rather
than the source video's branded cards. Delivery test: one 30-second master,
source ledger, SRT and QA manifest. No external posting or paid API.
