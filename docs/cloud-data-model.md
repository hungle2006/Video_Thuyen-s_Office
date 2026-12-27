# Cloud data model — Firebase Firestore Spark

V3.3 replaces V3.2's un-deployed Supabase candidate with Firestore Native.
The historical PostgreSQL migration remains accessible in Git history only;
no Supabase data was migrated or deleted. The existing local atomic JSON/
Node/FFmpeg application remains operational and unchanged. The staged
Firestore database is an independent deployment target, not an automatic
copy of local user projects.

The normalized tenant/role structure, collection names, field contracts,
indexes and rule acceptance are documented in [Firestore schema](firestore-schema.md).
Key rules:
- Tenant documents under `projects/{projectId}`, membership checked from
  ownerId or actual active role; no trust in an index or user-editable claims.
- Owner approval is immutable and bound to exact package SHA-256. The server
  should write other production entities only under explicit authorized
  workflows. No browser/AI direct mutation of internal worker state.
- R2 upload reservation and verified asset publication update the tenant's
  space counters transactionally; pending/aborted/expired uploads retain
  reserved capacity until trusted reconciliation. Only immutable asset
  object keys are exposed internally; upload routes remain unregistered.
- Queue job IDs, idempotency index and outbox are atomically created. Claim
  leases use monotonic fences; only the current worker can commit. Verified
  asset SHA-256 is the only active cloud job. No provider spend.
- Cloud OAuth gateway is read-only (two tools) with explicit issuer+subject
  mapping and tenant membership. Google/Firebase sign-in token alone is not
  an MCP resource-audience token.

## Transition from local data

Inventory and back up local JSON/media, assign stable project/episode IDs,
construct tenant-specific indexes and verify exact field-level parity, asset
hashes, version lineage and owner approval evidence before importing. No
historical approvals should be silently reconstructed. No automatic import
exists yet. Run synthetic staging receipt check first and ask owner before
moving real content. See [staging runbook](cloud-staging-runbook.md).

## Verification boundary

Rules and Firestore REST are tested against the official local emulator.
Actual GCP IAM, live Security Rules/index deployment, OAuth login, R2 and
Queue cloud traffic require separate staging acceptance. Firebase Spark
free-tier alone is not permission to use GCP paid services; keep billing
unlinked, don't enable Cloud Functions or other paid infrastructure.
