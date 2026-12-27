# Engineering instructions for Thuyen's Office

- Read README.md, docs/maintainers.md and docs/cloud-staging-runbook.md before
  changing runtime or deployment boundaries.
- Preserve local 23-tool MCP contracts, data migration compatibility and
  human review gates. New remote capabilities require separate authorization
  and real tenant-negative tests.
- Put transport in HTTP adapters, state transitions in domain, file operations
  in media/storage adapters, and dependencies in composition roots.
- Run npm run check and npm test before proposing a merge. CI additionally
  runs the Firestore emulator. Report actual tests versus skipped tests.
- No secrets in code, logs, sample config or commits. No public storage,
  broad IAM, paid model calls, billing activation or automatic TikTok posting
  by default. Fail closed when configuration is missing.
- Do not deploy the legacy local server to the Internet. Cloud staging is a
  separate read-only pilot until live acceptance is recorded.
