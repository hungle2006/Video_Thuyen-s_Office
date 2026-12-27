# Remote OAuth/MCP read-only gateway — staging candidate

`src/cloud/worker.js` is a separate Fetch-compatible Cloudflare Workers entrypoint. It does not proxy the existing local MCP server, serve local files, invoke generation providers, or accept arbitrary webhooks. It exposes only two read tools (`list_projects`, `get_project_context`), with an OAuth `office.read` scope and database membership restrictions. Local 23-tool server is unchanged. **This code is not a deployed or registered connector.**

## Required infrastructure and configuration

Reserve an isolated free staging project and Worker. Verify plan, quota, budget and identity provider costs first. Use your selected Cloudflare deployment tooling with `src/cloud/worker.js` as a module Worker entrypoint; do not switch production routes. Configure a dedicated HTTPS endpoint (for example, `https://<staging-worker>.workers.dev/mcp`) and server-side bindings:

| Environment variable | Meaning |
|---|---|
| `MCP_RESOURCE_URL` | Exact canonical HTTPS MCP URL with `/mcp` path, no trailing slash/query/hash |
| `OAUTH_ISSUER` | Exact OAuth authorization server issuer |
| `OAUTH_JWKS_URL` | Exact HTTPS signing-key URL on the issuer origin |
| `OAUTH_ALLOWED_CLIENT_IDS` | JSON array of explicitly approved OAuth public/confidential client IDs; obtain registered IDs or supported CIMD URL from provider |
| `MCP_ALLOWED_ORIGINS` | Optional JSON array of exact HTTPS origins (server-to-server requests normally have no Origin) |
| `SUPABASE_URL` | Isolated authorized project HTTPS URL under `*.supabase.co` |
| `SUPABASE_SECRET_KEY` | Store dedicated `sb_secret_...` as a secret binding; no legacy JWT/API key in source |

Apply and test the companion `thuyen` schema before exposing its Data API. Add `thuyen` to permitted exposed schemas only after grants/RLS and service-only RPC tests. Owner/admin records the trusted OAuth `(issuer, subject)` -> Supabase user UUID mapping explicitly, with actual project membership. No user can map themselves via the MCP. The gateway only calls the two named membership-filtering RPCs and passes verified actor identifiers; the user's MCP access token never flows to the Data API. The Supabase server credential is broad and must remain in this isolated backend; direct RLS and RPC privilege tests are mandatory before deployment. No production media/assets are returned by this gateway.

## Identity provider requirements (not implemented here)

Use an OAuth 2.1 identity provider with HTTPS RFC 8414 or OIDC discovery, authorization-code grant, S256 PKCE, a valid OAuth client registration (CIMD/DCR or approved pre-registration) and callback URI accepted by the ChatGPT configuration UI. The authorization server must honor RFC 8707 resource indicators and issue RFC 9068-style signed access tokens (`typ=at+jwt`, `iss`, audience **equal to the canonical MCP URL only**, `sub`, `client_id`, `jti`, `iat`, `exp`, `scope=office.read`), RS256 or ES256, maximum lifetime one hour. The configured issuer JWKS must publish matching verification keys. The gateway validates these independently every request. Tokens issued to Supabase’s normal `authenticated` audience or ID tokens are rejected. Supabase Auth by itself is not assumed to support this exact resource binding or token profile; validate a compatible provider rather than relaxing audience checks. This resource server does not implement an authorization server or OAuth login UI, token exchange, token issuance, token introspection or refresh-token storage. The owner must choose and approve the real authorization server/client before live registration; provider-level session revocation can otherwise take until access-token expiry. Configure any rate/abuse limits and redact sensitive request/result logging at the infrastructure edge before exposing a staging endpoint.

## Acceptance sequence

1. Apply migrations to dedicated staging, verify identity mappings/RLS/grants, run SQL cross-tenant negatives. Insert only synthetic test records initially.
2. Configure the authorized OAuth provider, confirm metadata and S256 PKCE/resource indicator requests. Use the exact issuer and resource. Set all backend secrets through secret bindings; do not add values to Git.
3. Deploy only staging. `GET /.well-known/oauth-protected-resource/mcp` returns RFC 9728 metadata; unauthenticated MCP `POST` returns `401` with `WWW-Authenticate` pointing there. Invalid token, wrong audience, issuer, scope and expired token must fail. Confirm TLS and no redirects.
4. Complete authenticated authorization code/PKCE in ChatGPT custom connector UI using the actual staging MCP URL. Approve only read scope. Verify actual `initialize`, `tools/list`, `list_projects`, `get_project_context` on a synthetic member; separate nonmember cannot read the same project. Verify reauthentication and revoke-session behavior. Record only sanitized receipts, no token or project content in logs.
5. Owner reviews scope and actual receipt before production; this gateway's 2 tools are a subset, not full remote parity with the local 23 tools. GET SSE and session DELETE are explicitly unsupported (HTTP 405) in this stateless JSON-response implementation. No write routes or media sharing, no hosted connector acceptance claim before step 4.

## Local evidence

`node --test test/cloud-oauth.test.js` uses real RSA and EC signatures with local test-only keys, real Fetch Request/Response semantics and a mocked outbound JWKS/PostgREST network. Covers protocol/discovery, negative signatures/audience/issuer/expiry/client/scope, key rotation, tenant RPC request shape, absent membership, cross-project denial and missing config. The network mock is not hosted Supabase or Cloudflare execution; companion SQL tests establish database-side policy behavior independently. No token goes downstream, and the logs do not contain payloads.

References: [OpenAI OAuth requirements](https://developers.openai.com/plugins/build/auth), [MCP 2025-11-25 authorization](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization), [RFC 9728](https://www.rfc-editor.org/rfc/rfc9728), [RFC 8707](https://www.rfc-editor.org/rfc/rfc8707), [RFC 9068](https://www.rfc-editor.org/rfc/rfc9068), [Supabase API keys](https://supabase.com/docs/guides/getting-started/api-keys), [Supabase custom schemas](https://supabase.com/docs/guides/api/using-custom-schemas).
