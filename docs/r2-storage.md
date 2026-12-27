# Private R2 staged upload / download component

Implemented in `src/cloud/r2.js` and `src/cloud/r2-repository.js`.
This is a **cloud-component candidate**, not evidence of a running public
endpoint, actual bucket, connected ChatGPT account, or live Firebase project.
It registers no HTTP/MCP routes and the existing local application is unchanged.

## Security model and flow

* Caller identity must come from a verified OAuth token, not arbitrary JSON.
  Every action calls a server-side project membership check. Owner/editor can
  upload; owner/editor/reviewer/reader can download verified assets.
* Begin allocates a generated UUID, reserves full byte count atomically in
  database under project quota, and uses canonical key
  `projects/{projectId}/uploads/{sessionId}`. Do not expose the key, DB
  service secret or long-lived credentials to users or model tool outputs.
* Single PUT is limited to 10 MiB; accepted MIME is JPEG or MP4. Multipart
  supports 5 MiB uniform parts (last may be shorter), >5 MiB and <=100 MiB.
  Multipart provider upload ID is persisted before any client URL is issued.
* Signed URLs expire in at most 120 seconds, never beyond the 15-minute
  reservation. SigV4 binds method, canonical path/query, content length;
  single PUT also binds MIME, write ID and `If-None-Match: *`.
  Multipart URLs bind provider upload ID and number. No generic presigner is
  exposed. A URL is a temporary bearer credential; never log or expose it
  outside the authorized direct transfer.
* Complete claims a durable versioned verification reservation. Multipart
  parts are read **from R2**, exact count/order/size/ETags checked, then the
  backend performs conditional Complete; it never trusts a client part list.
  HEAD is checked against the reserved write ID, size, MIME and ETag; reader
  uses authenticated conditional GET. The service streams into a private
  bounded tempfile while calculating its own SHA-256; rejects mismatched
  bytes; finally requires an injected isolated media verifier's result.
  Only then does the database publish a verified immutable asset. Object
  remains at original unique staging key; conditional create-only protects
  it from replay overwrite, and no delete is allowed while signed URL can
  remain valid.
* For downloads, validate project membership and verified asset receipt,
  then generate a short-lived GET signed to `If-Match: <etag>`. Clients must
  supply the returned headers. No public R2 bucket/domain or CDN cache.
* Retry checking an already verified session returns its durable receipt.
  Ambiguous transport or DB failures preserve reservation; they never
  silently free quota, silently trust unknown completion, or expose assets.
  Abort changes DB state and attempts provider multipart cancellation;
  it does not delete committed objects. A signed PUT may still be usable
  until expiry even after abort. Quota is conservatively retained for
  failed/expired/aborted reservation until a trusted cleanup reconciles
  remote effects. A crash during verification can leave a fenced verifying
  session; an operator/recovery job must reconcile safely before resetting.

The supplied repository uses a **trusted server Firestore REST adapter**,
not Supabase. It reads project owner and membership inside every transaction;
project root holds integer `storageQuotaBytes`, `storageReservedBytes`
and `storageUsedBytes`. Reservation and verification are transactional
compare-and-set state transitions. Finalization atomically creates an immutable
asset record, marks upload verified, and converts reserved bytes into used
bytes. Expired and aborted uploads retain reservation pending trusted cleanup.
Assets live in `projects/{projectId}/assets/{assetId}`, uploads in
`projects/{projectId}/uploads/{uploadId}`. A verified asset's ID equals
reservation ID and stores a verified ETag. Firebase client rules must deny
all upload writes and asset creation/mutations; only a trusted server may call
the adapter. API identity must be mapped from verified OAuth to Firebase UID.
No service-account key files or real credentials are needed for fixture tests.

## Testing

`node --test test/r2.storage.test.js test/r2.repository.test.js`

The local HTTP S3 fixture independently authenticates SigV4, replays
create-only conditions and multipart provider state. Actual synthetic JPEG
and a multipart MP4 are transferred end-to-end; FFmpeg/FFprobe validates
only these local synthetic fixtures. Test negative digest mismatch,
invalid media, tampered signed header, expiry, replay, quota before R2
activity, cross-project upload/download denial and multipart incomplete,
abort and stale upload conditions. Separate serializable transaction fixture checks quota race, CAS,
immutability and tenant checks. An optional real local Firestore emulator
scenario (`THUYEN_FIRESTORE_EMULATOR_URL=http://127.0.0.1:8080 node --test
test/r2.firestore.emulator.test.js`) checks the same REST transaction flow;
use a dedicated local emulator only. No live Cloudflare/Firebase account
access is established by these tests.

## Staging prerequisite checklist

1. Use a dedicated private R2 bucket with public r2.dev and custom domain off,
   storage credentials restricted to that bucket (secret manager, not Git),
   lifecycle to remove incomplete multipart uploads. A lifecycle rule must
   **not** delete finalized assets or create-only objects while a signed
   PUT can replay. Media retention and trusted orphan cleanup require a
   separate verified DB/storage reconciliation implementation.
2. Verify available free quota/billing before any provision. Enable no paid
   services and bound quotas. Do not reuse writing-office/other buckets.
3. Deploy verified Firestore rules to a dedicated authorized Firebase Spark
   project; verify deny-by-default client write permissions and tenant reads.
   Initialize project storage counters explicitly on trusted server and use a
   keyless server authentication mechanism. No billing activation.
4. Wire the adapter in an authenticated server. The injected
   `verifyMedia({path,mime,bytes,sha256})` must run real media inspection in an
   appropriately isolated, resource-limited worker. The local FFmpeg fixture
   does not establish hostile-media isolation. No route is safe to deploy
   until this production verifier and recovery/cleanup are verified.
5. Perform live small synthetic PUT, 2-part upload, exact byte/digest check,
   failure/replay and signed GET in a dedicated staging bucket. Confirm actual
   R2 signature/headers behavior; browser may need CORS for the exact console
   origin and methods/headers, including request Content-Type and
   If-None-Match, If-Match, metadata headers, and exposed ETag. Browser sets
   Content-Length itself; verify it emits the exact signed length without
   manual forbidden-header assignment. Start with a native HTTP client.
6. Register actual authenticated connector only after HTTPS/OAuth/tenant
   acceptance. Do not publish media publicly, log URLs, or pass signed URL
   credentials to AI tools.

Cloudflare primary references (checked 2026-12-27):
- [Presigned URLs](https://developers.cloudflare.com/r2/api/s3/presigned-urls/)
- [Multipart upload limits](https://developers.cloudflare.com/r2/objects/upload-objects/)
- [S3 compatibility](https://developers.cloudflare.com/r2/api/s3/api/)
- [Atomic conditional writes and ambiguous completion](https://developers.cloudflare.com/r2/api/s3/conditional-operations/)
- [CORS](https://developers.cloudflare.com/r2/buckets/cors/)
