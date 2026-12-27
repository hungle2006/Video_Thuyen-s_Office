# Firestore Spark data model (staged, not deployed)

This is the V3.3 Firebase replacement for the historical, undeployed V3.2 Supabase adapter. Do not deploy to an existing Firebase project until the owner confirms a dedicated Spark project and reviews the existing rules. The local JSON/FFmpeg workflow remains unchanged. No Cloud Functions, Firebase Storage, or billing upgrade is required for this staged schema.

## Tenant paths

- `projects/{projectId}`: `ownerId` (Firebase Auth UID, immutable to clients), `name`, `createdAt`, `storageQuotaBytes`. Only owner or authorized members can fetch a project by exact ID. Never query the global projects collection from browser clients.
- `projects/{projectId}/members/{uid}`: `role` one of editor/reviewer/reader. The owner's authority derives only from the project ownerId, never a mutable custom claim or an index. Membership and index creation/revocation are paired server operations. Optional active=false disables membership; absent active is treated as active for migrated records, while other malformed values cannot grant access.
- `users/{uid}/projectMemberships/{projectId}`: own-user discovery index only; it is **not** an authorization source. Store non-sensitive project ID, bounded display name and role hint, not secrets. A stale index cannot grant actual data access.
- Direct tenant children `series, episodes, characters, characterRevisions, characterReferences, voiceProfiles, worldEvents, scripts, scriptVersions, storyboards, shots, shotVersions, packages, qualityReviews, revisionRequests, assets, learningMemory`: all documents contain `projectId` for server-side consistency, not as a replacement for path authorization. Parent references must be validated in server transactions. Episode metadata: seriesId, title, episodeNumber, phase, revision, createdAt. Character metadata: name, profile, revision, createdAt. WorldEvent metadata: episodeId, event, createdAt.
- `projects/{projectId}/packages/{packageId}`: immutable server-generated snapshot, projectId, SHA-256 lowercase hex `sha256`. Server must compute the canonical snapshot digest before creating the document. Client cannot modify or create packages.
- `projects/{projectId}/approvals/{packageId}`: one immutable owner-created approval. Exactly projectId, packageId, packageSha256, approvedBy, approvedAt. Rules require package in the same tenant, exact hash, owner UID, and server timestamp; unauthorized users cannot approve. No updates/deletes or client-created extra fields.
- `projects/{projectId}/assets/{assetId}`: metadata only, private R2 object key, exact byte count, SHA-256, validated MIME and ETag, verifiedAt. Never store credentials or signed URLs in readable documents.
- `projects/{projectId}/uploads/{sessionId}`, `auditEvents/{id}`: server only. Asset publication is conditioned on storage verification and CAS/fencing by the server.
- `projects/{projectId}/costLedger/{id}`: owner-readable, server writes only; no billable generation enabled.
- `productionJobs/{jobId}`, `jobOutbox/{outboxId}`, `jobIdempotency/{hash}`, `oauthIdentities/{sha256(JSON.stringify([issuer,subject]))}`: internal server-only. Identity map must only be maintained by authorized administrators; never accept self-provisioning by untrusted users.

## Rules and Admin SDK boundary

Root project and member/index writes, all draft writes, every job/upload/internal record are denied to Firebase clients. Only the explicit owner approval creation rule grants client writes. Known project-child reads require existing project and membership; each list query requires an explicit limit of 1–100. Global collection-group queries and unknown/nested descendants remain denied. Anonymous Firebase Auth users are rejected. Remove/disable anonymous sign-in in live auth settings too.

The Firestore Admin SDK bypasses security rules. Therefore authenticated backend endpoints must independently validate identity, tenant role, object ownership, scope, quota, immutable revisions, and exact references within Firestore transactions. Rule acceptance does not establish server-side validation, network OAuth, remote Firebase configuration, or a live connector. The backend must never mutate approved snapshots or approvals, and should create immutable records with create-if-absent semantics. Do not place API keys, tokens, private user data, or reusable URLs in client-readable documents.

## Real emulator tests

From repository root:

```sh
npm ci --prefix tools/firestore-test
tools/firestore-test/node_modules/.bin/firebase emulators:exec --only firestore --project demo-thuyen-office --config firebase.json "node --test tools/firestore-test/rules.test.mjs"
```

This uses an explicit demo project and localhost emulator, not any live Firebase account. Pinned Firebase CLI 15.40.0 supports Java 21; CLI 16 requires Java 25. Real emulator v1.22.0 was run with Node 24 and Java 21. Rules may produce billable dependent reads in live projects; keep known project lookups and bounded list calls. Spark limits and project configuration must be rechecked before activation.

Official references: [rules conditions](https://firebase.google.com/docs/firestore/security/rules-conditions), [rules and auth](https://firebase.google.com/docs/rules/rules-and-auth), [local testing](https://firebase.google.com/docs/firestore/security/test-rules-emulator).
