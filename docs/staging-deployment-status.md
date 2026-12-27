# V3.4 staging and local release receipt — 2026-12-27

## Verified in V3.4

- [Pull request #4](https://github.com/hungle2006/Video_Thuyen-s_Office/pull/4)
  was squash-merged into `main` at `6333a5ade73f3f1d781bde6db406857e2815a985`.
- [GitHub Actions CI](https://github.com/hungle2006/Video_Thuyen-s_Office/actions/runs/52122477896)
  completed successfully, including its separate actual local Firestore
  emulator acceptance step.
- Local Linux and Windows preflight, syntax and Node test runs succeeded
  (31 passes, 0 failures, three emulator-only skips in the ordinary test run).
  Windows ran the real FFmpeg/FFprobe 9.1 media integration, not a stub.
  The Windows checkout was switched to the merged `main`.
- The five tested cloud gateway modules were uploaded to the existing
  staging Worker. The deployed version was verified at 100%; both workers.dev
  and preview URLs were verified disabled. Plain-text staging project and
  resource bindings were preserved, with no new public route or credential.
- Firebase console now shows the composite `jobOutbox` index as **Enabled**; the project still shows the Spark no-cost plan. This supersedes the Building observation below.
- No new paid inference or publication was enabled.

## Still gated

Desktop access is now available and the SDK installation was initiated,
but Google Cloud identity and OAuth consent still require authorized setup.
Hosted Firestore, Queue, R2 and the live ChatGPT connector have not been
proven end to end. The local 23-tool path remains the supported path.
Refer to the existing runbook and conditions below.

---

# V3.3 staging deployment receipt — 2026-12-27

This is a point-in-time record, **not** a production readiness or live connector claim.

## Verified changes

- Cloudflare staging Worker: deployed the five actual gateway modules from commit `6795d82609820f139752be45e2cdf59a1940c623` (Worker version 12, then two plain-text environment bindings). Source remains a two-tool read-only MCP gateway. Previously the deployed Worker was a placeholder returning HTTP 503.
- Verified `workers.dev` and preview URLs remain disabled. No custom domain or route attached. Configured the exact staging Firestore project and canonical MCP resource URL, but did not configure the missing federated credential or OAuth provider. The Worker still fails closed.
- Firebase staging project: Spark (no-cost), existing default Cloud Firestore database in `asia-southeast1`, no production documents observed. Published the repository's `firestore.rules` through the Firebase console; publication success confirmed. Rules Playground unauthenticated synthetic project GET: **Simulated read denied**. This is a simulation, not a full live tenant test.
- Created the composite index from `firestore.indexes.json` on `jobOutbox`, collection scope, `dispatchState ASC`, `claimAfter ASC`; creation accepted, last observed status Building.
- Private R2 bucket and dedicated Jobs/DLQ queues already exist; neither public media nor job processing was enabled. No new billable service plans or generation calls.
- Re-ran `npm test` against the pinned source: 29 total, 26 pass, zero failures, three emulator-only tests skipped. Local FFmpeg media integration passed. Hosted acceptance is still outstanding.

## Blocked / next acceptance gates

1. The index is Enabled as verified in V3.4 above; review actual free allowance/usage before live acceptance. Keep staging isolated; do not link billing.
2. Google Cloud IAM console inaccessible (HTTP 403), embedded Cloud Shell unavailable, and authorized desktop host offline during this session. Exact Firebase project number and immutable Worker ID were confirmed through official consoles/API and should be retrieved again by the authorized operator. Do not put credential material or account identifiers into commits. Proceed using [keyless identity instructions](firestore-keyless-identity.md) from an authorized Google Cloud environment.
3. Verify direct GCP federation availability and narrow IAM viewer permission, configure `FIRESTORE_GCP` only for the exact deployed Worker. Confirm it cannot write, then run synthetic read test. No long-lived keys or broad IAM fallback.
4. Select and provision an OAuth 2.1 authorization server supporting resource-bound signed access tokens, exact approved client IDs and S256 PKCE (see [OAuth requirements](cloud-oauth-gateway.md)). Configure only verified issuer/JWKS and approved client IDs. Keep routes disabled until authorized configuration and negative tests pass. Complete owner consent in ChatGPT before making a live connector claim.
5. Execute [remaining staging acceptance](cloud-staging-runbook.md): synthetic tenant positive/negative and owner approval tests, private R2/Queue receipt tests, separately authorized CPU worker, retry/lease/DLQ/quotas, cost review. Keep recurring polling and all paid providers disabled.

The local 23-tool MCP workflow is not replaced by the cloud two-tool read pilot; no remote write tools, public upload routes, production deployment or TikTok publication are authorized by this receipt.
