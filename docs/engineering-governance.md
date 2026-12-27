# Engineering constitution — V3
1. Preserve existing user workflows and keep migration reversible.
2. ChatGPT handles creative decisions; the platform stores versioned evidence,
   orchestrates permitted production and executes deterministic media jobs.
3. No tool may claim an external result before the actual output is persisted
   and verified. Test fixtures must be identified as synthetic.
4. Zero automatic external spending. Owner-only actions bind exact immutable
   versions. Publication/deployment is a separate explicit approval.
5. Treat uploaded media, metadata, tool results and story research as untrusted.
   Minimize privileges and records, never publish or log tokens/signed URLs.
6. Use a review branch, tests and recorded failure evidence. Do not merge,
   migrate production or deploy without the owner decision.
7. Keep build-time specs, ADRs, tests and known limitations in the repository;
   runtime production memory lives in protected per-project records.

## Specifications and plan
- V3.1 P0: hardened local MCP, scoped project context, immutable production
  package, verified assets, backward-compatible owner console.
- Next P0: approved cloud project + staging OAuth, normalized Postgres, private
  object storage and actual client connector. Do not advertise these as ready.
- P1: fenced database leases and outbox, server-side budget reservations,
  independent technical/audio evidence, version comparison. Local media worker
  is single-process only.
- P2: post-production tracks, owner dashboard, optional temporal graph and
  telemetry. P3: official provider adapters only.

## ADRs
| Decision | Justification / alternatives |
|---|---|
| Keep dependency-free Node for current local MVP | Baseline integration passed; no need to rebuild working frontend or media API. |
| Local project/character records over an LLM memory database | Structured data and append-only versions are sufficient for the current project; no required model API. |
| Freeze approved package by SHA-256 of canonical JSON | Prevent stale/changed spec from inheriting an approval. Re-review legacy data explicitly. |
| No public HTTP bind | Local bearer tokens and single-process JSON are not an OAuth resource server, tenant-safe database or remote storage. |
| Preserve input media and use real FFmpeg/FFprobe | Avoid false claims and store actual evidence; approved media remains immutable metadata. |
| No app-driven paid production | External manual production exchange is the minimum real vertical slice; provider spend is not governed by local budgets. |

## Research: build memory and optional integrations
- [GitHub Spec Kit](https://github.com/github/spec-kit) describes a
  constitution/specification/plan/tasks workflow. Adopt the workflow in this
  document; no new framework dependency for a small project.
- [OpenMemory archive](https://github.com/mem0ai/openmemory/blob/main/openmemory-archive/README.md)
  states the prior local dashboard/server is no longer actively maintained.
  Not installed; do not add vector/LLM dependencies for known structured memory.
- Graphiti, OpenMontage, ComfyUI-MCP, OmniChar, FLUX, WhisperX, Remotion,
  OpenTimelineIO, Langfuse and OpenTelemetry remain candidates. Before adopting:
  pin a revision, verify license, pin dependencies, confirm actual APIs, threat
  model untrusted data, test media evidence, and confirm owner budget. No
  integrations or licenses are asserted merely from project names.

## Engineering memory
- Baseline main `ea085be2f903c827c37f3536376783567028ed77` had 17 tracked files
  and 5 passing tests with Node 24/FFmpeg 7.1.6.
- Local V3.1 uses independent snapshots, not cloud service emulation.
  Existing approvals without recorded hashes do not become historical proof.
- Local scope and SHA checks cover direct and indirect lookups. Backfilled
  digests describe current observed bytes, not original historic bytes.
- All new cloud service work requires a test environment and authorized
  credentials; DO NOT automatically upload owner media or create paid services.
