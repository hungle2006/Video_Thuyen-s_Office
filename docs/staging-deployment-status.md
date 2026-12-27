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

1. Verify index status Enabled and actual free allowance/usage. Keep staging isolated; do not link billing.
2. Google Cloud IAM console inaccessible (HTTP 403), embedded Cloud Shell unavailable, and authorized desktop host offline during this session. Exact Firebase project number and immutable Worker ID were confirmed through official consoles/API and should be retrieved again by the authorized operator. Do not put credential material or account identifiers into commits. Proceed using [keyless identity instructions](firestore-keyless-identity.md) from an authorized Google Cloud environment.
3. Verify direct GCP federation availability and narrow IAM viewer permission, configure `FIRESTORE_GCP` only for the exact deployed Worker. Confirm it cannot write, then run synthetic read test. No long-lived keys or broad IAM fallback.
4. Select and provision an OAuth 2.1 authorization server supporting resource-bound signed access tokens, exact approved client IDs and S256 PKCE (see [OAuth requirements](cloud-oauth-gateway.md)). Configure only verified issuer/JWKS and approved client IDs. Keep routes disabled until authorized configuration and negative tests pass. Complete owner consent in ChatGPT before making a live connector claim.
5. Execute [remaining staging acceptance](cloud-staging-runbook.md): synthetic tenant positive/negative and owner approval tests, private R2/Queue receipt tests, separately authorized CPU worker, retry/lease/DLQ/quotas, cost review. Keep recurring polling and all paid providers disabled.

The local 23-tool MCP workflow is not replaced by the cloud two-tool read pilot; no remote write tools, public upload routes, production deployment or TikTok publication are authorized by this receipt.
