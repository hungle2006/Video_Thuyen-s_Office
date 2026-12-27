import { createRemoteMcp } from './remote-mcp.js';
import { createFirestoreReadBackend } from './firestore-read.js';
import { createFirestoreRest } from './firestore.js';

// Cache only per environment/configuration. A stable Worker isolate can reuse
// its bounded JWKS cache, while different bindings or changed config never
// share auth state. No static credentials or caller token forwarding.
const handlers = new WeakMap();
function handlerFor(env) {
  const binding = env?.FIRESTORE_GCP;
  if (typeof binding?.fetch !== 'function') {
    throw new Error('Missing federated identity binding');
  }
  const fingerprint = JSON.stringify([
    env.FIRESTORE_PROJECT_ID, env.MCP_RESOURCE_URL, env.OAUTH_ISSUER,
    env.OAUTH_JWKS_URL, env.OAUTH_ALLOWED_CLIENT_IDS, env.MCP_ALLOWED_ORIGINS
  ]);
  const cached = handlers.get(env);
  if (cached?.fingerprint === fingerprint && cached.binding === binding) return cached.handler;
  const db = createFirestoreRest({
    projectId: env.FIRESTORE_PROJECT_ID,
    fetcher: (url, options) => binding.fetch(url, options)
  });
  const handler = createRemoteMcp({
    oauth: {
      resource: env.MCP_RESOURCE_URL,
      issuer: env.OAUTH_ISSUER,
      jwksUrl: env.OAUTH_JWKS_URL,
      allowedClientIds: JSON.parse(env.OAUTH_ALLOWED_CLIENT_IDS)
    },
    data: createFirestoreReadBackend({ db, issuer: env.OAUTH_ISSUER }),
    allowedOrigins: JSON.parse(env.MCP_ALLOWED_ORIGINS || '[]')
  });
  handlers.set(env, { fingerprint, binding, handler });
  return handler;
}

export default {
  async fetch(request, env) {
    try {
      return await handlerFor(env)(request);
    } catch {
      return new Response(JSON.stringify({ error: 'service_not_configured' }), {
        status: 503,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff'
        }
      });
    }
  }
};
