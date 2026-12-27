import { randomUUID } from 'node:crypto';
import { mkdir, open, readFile, rename, unlink } from 'node:fs/promises';
import { resolve } from 'node:path';

/**
 * Single-process, atomic JSON repository. Mutators are serialized, receive a
 * private draft and must be synchronous. Readers receive immutable-by-contract
 * snapshots; callers that need to edit use mutate().
 */
export async function createStateStore(dataDir) {
  await mkdir(dataDir, { recursive: true, mode: 0o700 });
  const file = resolve(dataDir, 'state.json');
  let state = { trends: [], projects: [] };
  try {
    state = JSON.parse(await readFile(file, 'utf8'));
    if (!state || !Array.isArray(state.trends) || !Array.isArray(state.projects)) {
      throw new Error('Invalid persisted state; restore a verified backup');
    }
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }

  let queue = Promise.resolve();
  function mutate(fn) {
    const job = queue.then(async () => {
      const draft = structuredClone(state);
      const result = fn(draft);
      if (result && typeof result.then === 'function') {
        throw new Error('State mutations must be synchronous');
      }
      const tmp = file + '.' + randomUUID() + '.tmp';
      try {
        const handle = await open(tmp, 'wx', 0o600);
        try {
          await handle.writeFile(JSON.stringify(draft, null, 2));
          await handle.sync();
        } finally {
          await handle.close();
        }
        await rename(tmp, file);
        state = draft;
      } finally {
        await unlink(tmp).catch(() => {});
      }
      // Rename committed the data. A directory-sync failure must not cause
      // a media caller to delete bytes now referenced by committed state.
      if (process.platform !== 'win32') {
        try {
          const directory = await open(dataDir, 'r');
          try { await directory.sync(); } finally { await directory.close(); }
        } catch {
          console.error('State committed; directory durability sync unavailable');
        }
      }
      return structuredClone(result);
    });
    queue = job.catch(() => {});
    return job;
  }

  return { getState: () => state, mutate };
}
