// Project-local serial fiction. Only exact owner-approved snapshots become canon.
import { find, integer, str, requireThat, uid, now, event } from '../core.js';
import { digest, approvedPackage } from '../production.js';
const own = (a, k) => Object.hasOwn(a, k);
const fields = (o, allowed) => {
  requireThat(o && typeof o === 'object' && !Array.isArray(o), 'Object required');
  requireThat(
    Object.keys(o).every((k) => allowed.includes(k)),
    'Unexpected series field'
  );
};
const bounded = (o, n = 120000) => {
  requireThat(Buffer.byteLength(JSON.stringify(o)) <= n, 'Series metadata limit');
  return o;
};
const series = (p) => p.serialStory ?? null;
const actions = {
  series_get: ['action', 'projectId'],
  series_get_plan: ['action', 'projectId', 'planId'],
  series_set_bible: ['action', 'projectId', 'bible', 'expectedRevision', 'requestId'],
  series_plan: ['action', 'projectId', 'episodePlan', 'planId', 'expectedRevision', 'requestId']
};
export const isSeriesAction = (a) => own(actions, a);
function payload(p, b) {
  return { schemaVersion: 1, projectId: p.id, revision: b.revision, ...structuredClone(b.content) };
}
export function bibleSnapshot(p) {
  const b = series(p)?.bible;
  if (!b) return null;
  const data = payload(p, b);
  return { ...data, sha256: digest(data), approval: b.approval ?? null };
}
function requireBible(p) {
  const r = bibleSnapshot(p);
  requireThat(r && r.approval?.sha256 === r.sha256, 'Approved series bible required');
  return r;
}
function pinCharacters(s, p, ids) {
  requireThat(
    Array.isArray(ids) &&
      ids.length >= 1 &&
      ids.length <= 12 &&
      ids.every((x) => x && typeof x === 'object' && !Array.isArray(x)) &&
      new Set(ids.map((x) => x.characterId)).size === ids.length,
    '1–12 distinct characters required'
  );
  return ids.map((x) => {
    fields(x, ['characterId', 'versionId']);
    const c = find(p.characters, x.characterId),
      v = find(c.versions, x.versionId);
    requireThat(v.referenceAssetIds.length > 0, 'Character needs at least one reference image');
    const receipts = v.referenceAssetIds.map((id) => {
      const a = find(s.assets, id),
        e = find(s.episodes, a.episodeId);
      requireThat(
        a.kind === 'reference' &&
          e.projectId === p.id &&
          /^[a-f0-9]{64}$/.test(a.sha256) &&
          Number.isSafeInteger(a.bytes),
        'Character reference integrity required'
      );
      return { assetId: id, sha256: a.sha256, bytes: a.bytes };
    });
    return {
      characterId: c.id,
      versionId: v.id,
      name: c.name,
      profileSha256: digest(v),
      referenceReceipts: receipts
    };
  });
}
function setBible(s, p, a) {
  const old = series(p)?.bible;
  requireThat(!old?.approval, 'Approved bible is locked; create a separate series for changes');
  requireThat(
    integer(a.expectedRevision, 'expectedRevision', 0, 1e6) === (old?.revision ?? 0),
    'Bible revision changed'
  );
  const b = a.bible;
  fields(b, [
    'title',
    'premise',
    'visualStyle',
    'setting',
    'audience',
    'initialWorldState',
    'characters',
    'artPackSha256'
  ]);
  if(b.artPackSha256!==undefined)requireThat(/^[a-f0-9]{64}$/.test(b.artPackSha256),'Art pack SHA-256 required');
  const content = bounded(
    {
      title: str(b.title, 'title', 200),
      premise: str(b.premise, 'premise', 4000),
      visualStyle: str(b.visualStyle, 'visualStyle', 3000),
      setting: str(b.setting, 'setting', 3000),
      audience: str(b.audience, 'audience', 400),
      initialWorldState: str(b.initialWorldState, 'initialWorldState', 4000),
      characters: pinCharacters(s, p, b.characters),
      ...(b.artPackSha256!==undefined?{artPackSha256:str(b.artPackSha256,'artPackSha256',64)}:{})
    },
    80000
  );
  p.serialStory ??= { plans: [] };
  p.serialStory.bible = { revision: (old?.revision ?? 0) + 1, content };
  event(s, 'series.bible_drafted', { projectId: p.id, revision: p.serialStory.bible.revision });
  return bibleSnapshot(p);
}
export function approveBible(s, p, a) {
  fields(a, ['projectId', 'expectedSha256', 'confirmed']);
  const b = bibleSnapshot(p);
  requireThat(
    b && !b.approval && a.confirmed === true && a.expectedSha256 === b.sha256,
    'Exact bible approval required'
  );
  p.serialStory.bible.approval = { sha256: b.sha256, at: now() };
  event(s, 'series.bible_approved', { projectId: p.id });
  return bibleSnapshot(p);
}
function selectedPlan(p, id) {
  return find(series(p)?.plans ?? [], id);
}
function planSnapshot(p, x) {
  const content = {
    schemaVersion: 1,
    planId: x.id,
    projectId: p.id,
    number: x.number,
    revision: x.revision,
    bibleSha256: x.bibleSha256,
    priorCheckpointSha256: x.priorCheckpointSha256,
    startWorldState: x.startWorldState,
    priorHook: x.priorHook,
    content: structuredClone(x.content)
  };
  return {
    ...content,
    sha256: digest(content),
    approval: x.approval ?? null,
    episodeId: x.episodeId ?? null,
    checkpoint: x.checkpoint ?? null
  };
}
function nextState(p) {
  const b = requireBible(p),
    last = series(p).plans.at(-1);
  if (!last)
    return {
      number: 1,
      priorCheckpointSha256: null,
      startWorldState: b.initialWorldState,
      priorHook: null
    };
  requireThat(last.checkpoint, 'Previous episode requires final and owner continuity checkpoint');
  const { sha256, ...body } = last.checkpoint;
  requireThat(digest(body) === sha256, 'Previous checkpoint integrity mismatch');
  return {
    number: last.number + 1,
    priorCheckpointSha256: sha256,
    startWorldState: last.checkpoint.worldState,
    priorHook: last.checkpoint.hook
  };
}
const shotInput = (x) => {
  fields(x, ['duration', 'prompt', 'acceptance']);
  return {
    duration: integer(x.duration, 'duration', 1, 60),
    prompt: str(x.prompt, 'prompt', 8000),
    acceptance: str(x.acceptance, 'acceptance', 4000)
  };
};
function planEpisode(s, p, a) {
  const b = requireBible(p),
    input = a.episodePlan;
  fields(input, ['title', 'synopsis', 'script', 'shots', 'endingIntent']);
  requireThat(
    Array.isArray(input.shots) && input.shots.length >= 1 && input.shots.length <= 60,
    '1–60 shots required'
  );
  const shots = input.shots.map(shotInput),
    durationSeconds = shots.reduce((n, x) => n + x.duration, 0);
  integer(durationSeconds, 'short duration', 5, 180);
  const content = bounded(
    {
      title: str(input.title, 'title', 200),
      synopsis: str(input.synopsis, 'synopsis', 3000),
      script: str(input.script, 'script', 40000),
      shots,
      durationSeconds,
      endingIntent: str(input.endingIntent, 'endingIntent', 3000)
    },
    120000
  );
  if (a.planId) {
    const x = selectedPlan(p, a.planId);
    requireThat(
      series(p).plans.at(-1) === x &&
        !x.approval &&
        !x.episodeId &&
        integer(a.expectedRevision, 'expectedRevision', 1, 1e6) === x.revision,
      'Draft plan revision changed or locked'
    );
    x.content = content;
    x.revision++;
    event(s, 'series.plan_revised', { projectId: p.id, planId: x.id, revision: x.revision });
    return planSnapshot(p, x);
  }
  requireThat(a.expectedRevision === 0, 'New plan expectedRevision must be zero');
  const context = nextState(p);
  requireThat(context.number <= 100, 'Series episode limit');
  const x = { id: uid(), revision: 1, bibleSha256: b.sha256, ...context, content };
  series(p).plans.push(x);
  event(s, 'series.plan_drafted', { projectId: p.id, planId: x.id, number: x.number });
  return planSnapshot(p, x);
}
export function approveSeriesPlan(s, p, a) {
  fields(a, ['projectId', 'planId', 'expectedSha256', 'confirmed']);
  const x = selectedPlan(p, a.planId),
    r = planSnapshot(p, x);
  requireThat(
    series(p).plans.at(-1) === x &&
      !x.approval &&
      a.confirmed === true &&
      a.expectedSha256 === r.sha256 &&
      requireBible(p).sha256 === r.bibleSha256,
    'Exact current series plan approval required'
  );
  x.approval = { sha256: r.sha256, at: now() };
  event(s, 'series.plan_approved', { projectId: p.id, planId: x.id });
  return planSnapshot(p, x);
}
export function seriesOperation(s, p, a) {
  requireThat(p.id === a.projectId && isSeriesAction(a.action), 'Not found');
  fields(a, actions[a.action]);
  if (a.action === 'series_set_bible') return setBible(s, p, a);
  if (a.action === 'series_plan') return planEpisode(s, p, a);
  if (a.action === 'series_get_plan') return planSnapshot(p, selectedPlan(p, a.planId));
  const story = series(p);
  return {
    bible: bibleSnapshot(p),
    plans: (story?.plans ?? []).map((x) => ({
      id: x.id,
      number: x.number,
      title: x.content.title,
      revision: x.revision,
      episodeId: x.episodeId ?? null,
      approved: !!x.approval,
      checkpoint: x.checkpoint ?? null
    })),
    nextEpisodeBlocked:
      !story?.bible?.approval || !!(story.plans.at(-1) && !story.plans.at(-1).checkpoint),
    latestPlan: story?.plans.length ? planSnapshot(p, story.plans.at(-1)) : null
  };
}
export function bindSeriesEpisode(s, p, e, a) {
  const x = selectedPlan(p, a.seriesPlanId),
    r = planSnapshot(p, x),
    b = requireBible(p);
  requireThat(
    series(p).plans.at(-1) === x &&
      !x.episodeId &&
      x.approval?.sha256 === r.sha256 &&
      b.sha256 === r.bibleSha256,
    'Approved unused current series plan required'
  );
  const observed = {
    title: e.title,
    script: e.script,
    shots: e.shots.map(({ duration, prompt, acceptance }) => ({ duration, prompt, acceptance }))
  };
  requireThat(
    digest(observed) ===
      digest({ title: x.content.title, script: x.content.script, shots: x.content.shots }) &&
      e.budgetUsdMicros === 0,
    'Episode must match exact reviewed script and shots with $0 budget'
  );
  requireThat(
    e.productionPlan?.pipelineId === 'character' || e.productionPlan?.pipelineId === 'story-short',
    'Serial animation pipeline required'
  );
  x.episodeId = e.id;
  return {
    planId: x.id,
    episodeNumber: x.number,
    bibleSha256: b.sha256,
    planSha256: r.sha256,
    priorCheckpointSha256: x.priorCheckpointSha256,
    startWorldState: x.startWorldState,
    priorHook: x.priorHook,
    endingIntent: x.content.endingIntent,
    visualStyle: b.visualStyle,
    setting: b.setting,
    characters: structuredClone(b.characters),
    ...(b.artPackSha256?{artPackSha256:b.artPackSha256}:{})
  };
}
export function checkpoint(s, p, a) {
  fields(a, [
    'projectId',
    'planId',
    'episodeId',
    'worldState',
    'hook',
    'expectedFinalSha256',
    'confirmed'
  ]);
  const x = selectedPlan(p, a.planId),
    e = find(s.episodes, a.episodeId);
  requireThat(
    series(p).plans.at(-1) === x &&
      x.episodeId === e.id &&
      e.projectId === p.id &&
      e.phase === 'final' &&
      a.confirmed === true &&
      !x.checkpoint,
    'Completed current episode and owner confirmation required'
  );
  const pkg = approvedPackage(e),
    asset = find(s.assets, e.final.assetId);
  requireThat(
    asset.episodeId === e.id &&
      asset.sha256 === a.expectedFinalSha256 &&
      pkg.payload.seriesHandoff?.planId === x.id &&
      pkg.payload.seriesHandoff.planSha256 === x.approval?.sha256,
    'Final/plan evidence mismatch'
  );
  const body = {
    episodeId: e.id,
    episodeNumber: x.number,
    finalAssetId: asset.id,
    finalSha256: asset.sha256,
    packageSha256: pkg.sha256,
    worldState: str(a.worldState, 'worldState', 4000),
    hook: str(a.hook, 'hook', 2000),
    at: now()
  };
  x.checkpoint = { ...body, sha256: digest(body) };
  event(s, 'series.checkpoint_approved', { projectId: p.id, episodeId: e.id, number: x.number });
  return x.checkpoint;
}
