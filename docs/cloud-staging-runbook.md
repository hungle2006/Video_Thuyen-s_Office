# Firebase Spark staging: acceptance gates

V3.3 replaces the Supabase cloud candidate with Firebase Firestore Native.
Local Node/FFmpeg V3.1 and 23-tool MCP are still the default. New cloud
modules implement two read tools and narrowly scoped worker/storage
foundations, not full remote production parity. No production content or
paid AI jobs are enabled.

## Resource and access requirements

1. Confirm a dedicated Firebase staging project, Spark (no billing linked),
   default Firestore Standard Native database, production-mode deny-all until
   acceptance. Verify project ID/region/number from authorized console.
   Do not create an extra Firestore DB or enable Cloud Functions/Blaze.
   Spark quotas: 1 GiB stored, 50,000 reads/day, 20,000 writes/day,
   20,000 deletes/day and 10 GiB outbound/month on the eligible database.
   Check account-specific actual usage; no billing link.
2. Keep Cloudflare R2 bucket Standard, private, public dev domain off and
   no custom domain. Verify current account-wide free allowance (10 GB-month,
   1M Class A, 10M Class B) before synthetic transfers; shared free-tier is
   not a hard cap. No production media. Keep dedicated Queue + DLQ empty
   until authorized test. Use bounded HTTP pull and retries.
3. Review `firestore.rules`, `firestore.indexes.json` and actual local
   emulator results before deploying rules/indexes to explicitly selected
   staging. Prepare only synthetic fixtures with exact project memberships.
   Delete nothing from unrelated existing products.
4. Cloudflare gateway must have a **keyless read-only** federated GCP
   credential binding with exact deployed Worker subject. Follow
   [OAuth gateway](cloud-oauth-gateway.md) and
   [keyless identity setup](firestore-keyless-identity.md). Keep public
   routes off until GCP IAM and real token verification pass. No Firebase
   ID token substitution. Actual authorization server must issue MCP
   resource-bound RFC9068 access token. Owner completes ChatGPT consent.
5. CPU worker is external, disabled by default, with dedicated least-
   privilege service account impersonation on an authorized host. Use
   strict project-scoped credential, narrow IAM and Cloudflare R2/Queue
   secrets via host secret store only. No static service account keys,
   browser secret distribution or automatic paid provider work.

## Tests / explicit commands

```
npm ci --prefix tools/firestore-test
npm test
CI=true tools/firestore-test/node_modules/.bin/firebase emulators:exec --only firestore --project demo-thuyen-office --config firebase.json "THUYEN_FIRESTORE_EMULATOR_URL=http://127.0.0.1:8787 node --test --test-concurrency=1 tools/firestore-test/rules.test.mjs test/*.emulator.test.js"
```

The Emulator Suite uses local synthetic demo IDs, not hosted Firebase.
Pinned Firebase CLI 15.40.0 and emulator v1.22.0 use Java 21; newer CLI
requires Java 25. npm installs are development-only. The CI gate runs the
emulator tests explicitly; default application tests work without emulator
and skip emulator-only test cases. No hosted credentials required.

Queue worker one-tick command (after actual staging authorization):
```
THUYEN_CLOUD_TICK=enabled node src/cloud/worker-cli.js dispatch
THUYEN_CLOUD_TICK=enabled node src/cloud/worker-cli.js consume
```
Dispatch max four outbox entries; consume max one message. An admin
configures a dedicated approved gcloud impersonation principal and targeted
service account, with no account key. One tick prints counts/status only.
No scheduled polling by default.

## Definition of live acceptance

- Deploy staging rules and index, actual Firebase Auth member/nonmember
  tenant tests; verify immutable approval and disabled role revocation.
- Verify keyless gateway Firestore viewer cannot write. Exercise exact MCP
  audience and read tools through real OAuth server and ChatGPT registration.
- Private R2 authenticated synthetic-only uploads with bytes/hash, replay,
  tenant, storage quota and public denial receipts. Actual hostile-media
  isolation and orphan reconciliation required before opening upload routes.
- Real Cloudflare Queue synthetic send/pull, persisted Firestore completion,
  duplicate/expired lease/retry/DLQ receipts. Stop and settle all tests.
- Review costs and actual usage after tests, owner approval before any
  broader remote tool set, real assets or production migration. Cost-ledger
  provider reserve/settlement and safe orphan cleanup remain outstanding.

Official references: [Firebase Spark pricing](https://firebase.google.com/docs/projects/billing/firebase-pricing-plans),
[Firestore quotas](https://firebase.google.com/docs/firestore/quotas),
[Firestore REST](https://firebase.google.com/docs/firestore/use-rest-api),
[Firestore Rules emulator](https://firebase.google.com/docs/firestore/security/test-rules-emulator),
[Cloudflare GCP keyless federation](https://developers.cloudflare.com/workers/configuration/federated-credentials/google-cloud/),
[Cloudflare R2 pricing](https://developers.cloudflare.com/r2/pricing/).
