// The single-process worker owns recovery, health checks and scheduling.
import { unlink } from 'node:fs/promises';
import * as c from './core.js';
import {validateStill} from './planning/still-job.js';
import { execute, mediaPath, workerHealth } from './media.js';

const isDue = job => job.status === 'queued' &&
  Date.parse(job.nextAttemptAt ?? job.createdAt) <= Date.now();

export async function startLocalWorker({ dir, view, tx, quota }) {
  await tx(state => {
    for (const job of state.jobs.filter(x => x.status === 'running')) {
      job.status = job.attempts >= 3 ? 'dead' : 'queued';
      job.error = 'Interrupted worker recovered';
      job.nextAttemptAt = c.now();
    }
  });

  let busy = false;
  let stopped = false;
  let healthCache = null;
  let healthFlight = null;

  async function checkedHealth() {
    if (healthCache && Date.now() - healthCache.checkedAtMs < 30000) return healthCache.result;
    if (!healthFlight) {
      healthFlight = workerHealth().then(result => {
        healthCache = { result: { ...result, checkedAt: c.now() }, checkedAtMs: Date.now() };
        return healthCache.result;
      }).finally(() => { healthFlight = null; });
    }
    return healthFlight;
  }

  async function pump() {
    if (busy || stopped || !view().jobs.some(isDue)) return;
    busy = true;
    try {
      // Missing tools are an operator setup problem, not a media failure.
      // Do not burn a job's retries while the worker is not ready.
      if (!(await checkedHealth()).ready || stopped) return;
      const job = await tx(state => {
        const next = state.jobs.find(isDue);
        if (next) {
          next.status = 'running';
          next.attempts++;
          next.startedAt = c.now();
        }
        return next;
      });
      if (!job) return;

      let output;
      try {
        output = await execute(dir, view(), job);
        await tx(state => {
          const current = c.find(state.jobs, job.id);
          quota(state, output.assets.reduce((total, asset) => total + asset.bytes, 0));
          current.status = 'succeeded';
          current.result = output.result;
          current.error = null;
          current.finishedAt = c.now();
          if(current.type==='still_render'){
            validateStill(state,current);
            const version=c.register(state,{episodeId:current.episodeId,shotId:current.shotId},output.assets[0]);
            current.result.versionId=version.id;
          }else state.assets.push(...output.assets);
          c.event(state, 'job.succeeded', { episodeId: current.episodeId, jobId: current.id });
        });
      } catch (error) {
        if (output) {
          await Promise.all(output.assets.map(asset =>
            unlink(mediaPath(dir, asset.id, asset.kind === 'video' ? 'mp4' : 'jpg')).catch(() => {})
          ));
        }
        await tx(state => {
          const current = c.find(state.jobs, job.id);
          current.status = current.attempts >= 3 ? 'dead' : 'queued';
          current.error = error instanceof c.InputError ? error.message : 'Media operation failed';
          current.nextAttemptAt = new Date(Date.now() + 1000 * 2 ** current.attempts).toISOString();
          c.event(state, 'job.failed', {
            episodeId: current.episodeId, jobId: current.id, attempt: current.attempts
          });
        });
      }
    } finally {
      busy = false;
    }
  }

  const timer = setInterval(() => pump().catch(() => console.error('Worker persistence failure')), 1000);
  timer.unref();
  return {
    checkedHealth,
    stop() { stopped = true; clearInterval(timer); }
  };
}
