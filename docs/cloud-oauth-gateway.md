# Remote OAuth/MCP read-only gateway — Firebase staging candidate

`src/cloud/worker.js` is a separate Fetch-compatible Cloudflare Workers entrypoint. It does not proxy the existing local MCP server, serve local files, invoke generation providers, or accept arbitrary webhooks. It exposes only two read tools (`list_projects`, `get_project_context`), with an OAuth `office.read` scope and authoritative Firestore membership restrictions. Local 23-tool server is unchanged. **This code is not a deployed or registered connector.**

## Required infrastructure and configuration

Select a dedicated Firebase Firestore Spark project and a separate Cloudflare Worker. Confirm eligibility, free quotas and account requirements before provisioning. Do not grant broad roles in an unrelated project or enable billing. Configure a dedicated HTTPS endpoint (for example, `https://<staging-worker>.workers.dev/mcp`) and bindings:

| Environment variable / binding | Meaning |
|---|---|
| `MCP_RESOURCE_URL` | Exact canonical HTTPS MCP URL with `/mcp` path, no trailing slash/query/hash |
| `OAUTH_ISSUER` | Exact OAuth authorization server issuer |
| `OAUTH_JWKS_URL` | Exact HTTPS signing-key URL on the issuer origin |
| `OAUTH_ALLOWED_CLIENT_IDS` | JSON array of explicitly approved OAuth public/confidential client IDs; obtain registered IDs or supported CIMD URL from provider |
| `MCP_ALLOWED_ORIGINS` | Optional JSON array of exact HTTPS origins (server-to-server requests normally have no Origin) |
| `FIRESTORE_PROJECT_ID` | Isolated authorized Firebase Google Cloud project ID, not a demo emulator ID |
| `FIRESTORE_GCP` | Explicit GCP federated credential binding; Cloudflare signs the Firestore REST request without exposing credentials to Worker code |

### Keyless workload identity (not provisioned)

Cloudflare's [GCP federated credential binding](https://developers.cloudflare.com/workers/configuration/federated-credentials/google-cloud/) supports direct Workload Identity Federation. It is currently Beta; verify availability and free eligibility in the account before any configuration. No service account private key, static access token, API key or OAuth MCP user token is sent to Firestore by this Worker. Configure `provider: "gcp"`, `workload_identity_provider` for the dedicated Google project number/pool/provider, and the `https://www.googleapis.com/auth/datastore` scope. Pin the Workload Identity Pool OIDC provider issuer to `https://oidc.cloudflare.com/accounts/<ACCOUNT_ID>/federated`, map `google.subject=assertion.sub`, restrict the provider attribute condition to the exact deployed Worker subject (`assertion.sub == 'worker:<WORKER_ID>' && assertion.execution == 'deployed'`), and grant that principal only `roles/datastore.viewer` on this project's database. Validate the precise IAM grant with an administrator; direct access eligibility, provider/API activation, quota, billing policy and Cloudflare binding are not locally verifiable. Do not use a service-account key as a fallback. A separate server-side write-worker identity, if needed, must be authorized separately; this MCP binding is read-only.

Official binding shape for an existing Wrangler project (illustrative placeholders; do not deploy):

```toml
[[federated_credentials]]
binding = "FIRESTORE_GCP"
provider = "gcp"
workload_identity_provider = "projects/<PROJECT_NUMBER>/locations/global/workloadIdentityPools/<POOL>/providers/<PROVIDER>"
scopes = ["https://www.googleapis.com/auth/datastore"]
```

`env.FIRESTORE_GCP.fetch` injects the credentials outside the Worker. Local emulators and tests inject an explicit synthetic transport; they cannot attest live federation. The Worker refuses missing identity configuration, rather than falling back to an unprotected network connection. Google IAM-authenticated server calls bypass Firestore Security Rules; application authorization plus least-privilege IAM must both be verified.

### Tenant access and mapping

Owner/admin records `oauthIdentities/{sha256(JSON.stringify([issuer,subject]))}` with exactly matching `issuer`, `subject`, `uid` and, if used, explicit `active` status. This is server-only, never editable by an agent or client. Project membership indexes at `users/{uid}/projectMemberships/{pid}` are discovery hints, **not** authorization. Every project returned additionally verifies `projects/{pid}.ownerId` or a valid `projects/{pid}/members/{uid}` role. `get_project_context` revalidates actor and membership after reading context, and only uses fixed project subcollection paths. The projection is intentionally limited to display metadata, bounded text and revision numbers; opaque profiles, private object paths/URLs, provider keys, and documents with mismatched `projectId` never leave this adapter. Identity or membership revocation is rechecked on requests. It is not a multi-document consistent snapshot; concurrent authorization changes are still subject to normal request interleaving. The list is bounded to 15 project candidates by default and 20 items per context collection, with no unbounded scans. No client can supply arbitrary document paths, credentials, actor identity or query fields.

## Identity provider requirements (not implemented here)

Use an OAuth 2.1 identity provider with HTTPS RFC 8414/OIDC discovery, authorization-code grant, S256 PKCE, a valid OAuth client registration (CIMD/DCR or approved pre-registration) and callback URI accepted by the ChatGPT configuration UI. It must honor RFC 8707 resource indicators and issue RFC 9068-style signed access tokens (`typ=at+jwt`, `iss`, audience **equal to the canonical MCP URL only**, `sub`, `client_id`, `jti`, `iat`, `exp`, `scope=office.read`), RS256 or ES256, maximum lifetime one hour. Firebase Auth ID tokens and Google API access tokens are not accepted as MCP access tokens. This resource server does not implement an authorization server, token exchange, token issuance, introspection or refresh-token storage. The owner must choose and approve the real OAuth authorization server/client before live registration; provider-level revocation can otherwise take until token expiry. Configure edge request bounds and rate limiting; do not log access tokens or sensitive tool payloads.

## Acceptance sequence

1. Apply rules/index configuration in dedicated staging, verify identity mappings and emulator tenant negatives; seed synthetic test records only.
2. Confirm keyless Worker GCP federation in staging using the exact Workload Identity Pool subject and IAM viewer scope, no write permission. Confirm no billing or unrestricted resource exposure. Verify unauthorized identities fail.
3. Configure the authorized OAuth provider, confirm metadata and S256 PKCE/resource indicator requests. Use the exact issuer and resource. Configure only approved clients.
4. Deploy only staging. `GET /.well-known/oauth-protected-resource/mcp` returns RFC 9728 metadata; unauthenticated MCP `POST` returns `401` with `WWW-Authenticate` pointing there. Invalid token, wrong audience, issuer, scope and expired token must fail. Confirm TLS and no redirects.
5. Complete authenticated authorization-code/PKCE in ChatGPT custom connector UI using actual staging URL. Approve only read scope. Verify actual `initialize`, `tools/list`, `list_projects`, `get_project_context` on synthetic member; separate nonmember cannot read same project. Verify reauthentication/revocation and sanitized receipts.
6. Owner reviews real receipt before production. This gateway's 2 tools are a subset, not parity with the local 23 tools. GET SSE/session DELETE are unsupported (HTTP 405) in stateless JSON-response mode. No writes or media sharing; no hosted connector acceptance claim before step 5.

## Local evidence

`node --test test/cloud-oauth.test.js` exercises real RSA and EC signatures using synthetic keys, actual Fetch Request/Response semantics, mocked outbound JWKS and Firestore documents. Covers OAuth discovery, wrong signature/audience/issuer/expiry/client/scope, key rotation, actor mapping, stale index, cross-project denial, output filtering, missing configuration and revocation during reads. Emulator tests establish Security Rules separately. Mocked requests do not verify live Cloudflare or Google IAM/Firestore; hosted OAuth/ChatGPT setup has not occurred.

References: [OpenAI OAuth requirements](https://developers.openai.com/plugins/build/auth), [MCP 2025-11-25 authorization](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization), [RFC 9728](https://www.rfc-editor.org/rfc/rfc9728), [RFC 8707](https://www.rfc-editor.org/rfc/rfc8707), [RFC 9068](https://www.rfc-editor.org/rfc/rfc9068), [Cloudflare GCP federated credentials](https://developers.cloudflare.com/workers/configuration/federated-credentials/google-cloud/), [Google Workload Identity Federation](https://docs.cloud.google.com/iam/docs/workload-identity-federation-with-other-providers), [Firestore REST auth](https://firebase.google.com/docs/firestore/use-rest-api).
