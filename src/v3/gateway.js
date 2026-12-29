// Composition root for the localhost-only production API.
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import * as c from './core.js';
import * as p from './production.js';
import { mediaPath, integrity, assetExtension } from './media.js';
import { role, validateOrigin } from './security.js';
import { createStorageQuota } from './storage-quota.js';
import { startLocalWorker } from './local-worker.js';
import { createToolService } from './tool-service.js';
import { createMcpHttp } from './mcp-http.js';
import { createOwnerApi } from './owner-api.js';
import { createMediaApi } from './media-api.js';

async function backfillReceipts(dir, view, tx) {
  const receipts = [];
  for (const asset of view().assets.filter(x => !x.sha256 || !Number.isSafeInteger(x.bytes))) {
    try {
      const observed = await integrity(mediaPath(dir, asset.id, assetExtension(asset)));
      // Never replace a historical digest with different observed bytes.
      if (!asset.sha256 || asset.sha256 === observed.sha256) {
        receipts.push({
          id: asset.id,
          integritySource: asset.integritySource ?? 'migration_observed_bytes',
          ...observed
        });
      }
    } catch {
      // Missing or unsafe bytes remain unavailable.
    }
  }
  await tx(state => {
    for (const receipt of receipts) Object.assign(c.find(state.assets, receipt.id), receipt);
  });
}

export async function createV3({ dataDir, mutate, getState, json, body, cfg }) {
  const dir = resolve(dataDir, 'media');
  await mkdir(dir, { recursive: true, mode: 0o700 });

  const tx = fn => mutate(state => {
    state.v3 ??= c.init();
    p.upgrade(state.v3);
    return fn(state.v3);
  });
  const view = () => getState().v3 ?? c.init();

  await backfillReceipts(dir, view, tx);
  const { reserve, quota } = createStorageQuota({ view, maxStorage: cfg.maxStorage });
  const worker = await startLocalWorker({ dir, view, tx, quota });
  const tools = createToolService({ dir, view, tx, cfg, checkedHealth: worker.checkedHealth });
  const rpc = createMcpHttp({ json, body, ...tools });
  const ownerApi = createOwnerApi({ view, tx, dir, json, body, callTool: tools.call });
  const mediaApi = createMediaApi({ view, tx, dir, json, reserve, quota });
  let mcpBusy = 0;

  async function route(req, res, path) {
    if (path !== '/mcp' && !path.startsWith('/api/v3/')) return false;
    if (!validateOrigin(req)) {
      json(res, 403, { error: 'Origin rejected' });
      return true;
    }

    if (path === '/mcp' && cfg.localMcpDisabled) { json(res, 404, { error: 'MCP disabled in local owner-only mode' }); return true; }
    const actor = role(req, cfg);
    if (!actor) {
      res.setHeader('www-authenticate', 'Bearer realm="thuyens-office-local"');
      json(res, 401, { error: 'Bearer token required' });
      return true;
    }

    if (path === '/mcp') {
      if (mcpBusy >= 8) {
        json(res, 429, { error: 'MCP concurrency limit' });
        return true;
      }
      mcpBusy++;
      try { await rpc(req, res, actor); } finally { mcpBusy--; }
      return true;
    }

    if (actor !== 'owner') {
      json(res, 403, { error: 'Owner route' });
      return true;
    }
    if (await ownerApi(req, res, path) || await mediaApi(req, res, path)) return true;
    json(res, 404, { error: 'Not found' });
    return true;
  }

  return Object.assign(route, { stop: worker.stop });
}
