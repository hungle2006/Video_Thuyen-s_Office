import { createHash } from 'node:crypto';

// Standalone handoff helpers; no provider calls, publication or approval.
const SHA = /^[a-f0-9]{64}$/;
const ID = /^[A-Za-z0-9_-]{1,128}$/;
const STATES = new Set(['queued', 'running', 'uncertain', 'completed', 'failed']);
const FPS = new Set([24, 25, 30, 60]);
const integer = (v, min = 0) => Number.isSafeInteger(v) && v >= min;
const digest = v => typeof v === 'string' && SHA.test(v);
const identifier = v => typeof v === 'string' && ID.test(v);
const positive = v => integer(v, 1);

function requireThat(condition, message) {
  if (!condition) throw new Error(message);
}

// IDs are local opaque references; inputs include the sealed storyboard,
// approved references, exact dialogue revision and prompt in the hash.
export function renderKey(plan) {
  requireThat(plan && ['projectId', 'episodeId', 'shotId'].every(k => identifier(plan[k])),
    'Invalid project, episode or shot identity');
  requireThat(positive(plan.revision) && digest(plan.inputSha256), 'Invalid sealed input revision');
  return createHash('sha256').update(JSON.stringify([
    'thuyen-render-v1', plan.projectId, plan.episodeId, plan.shotId,
    plan.revision, plan.inputSha256
  ])).digest('hex');
}

// This is a routing decision, not permission to execute. Treat missing or
// uncertain job receipts as a recovery problem instead of a new submission.
export function routeRender(plan, ledger, budget) {
  requireThat(Array.isArray(ledger) && ledger.length <= 10000, 'Invalid private render ledger');
  const key = renderKey(plan);
  const matches = ledger.filter(row => row?.key === key);
  requireThat(matches.length <= 1, 'Conflicting registrations; reconcile first');
  const prior = matches[0];
  if (prior) {
    requireThat(STATES.has(prior.state), 'Unknown render state');
    if (prior.state === 'completed') return 'recover_or_review';
    if (prior.state === 'failed') return 'review_before_retry';
    return 'reconcile_without_resubmitting';
  }
  // Credits can be included in a plan and must be checked live. Missing
  // pricing/availability or a positive net charge blocks the route.
  if (budget?.liveVerified !== true || budget?.maximumAdditionalUsdMicros !== 0 ||
      budget?.estimatedAdditionalUsdMicros !== 0 ||
      !integer(budget?.availableCredits) || !integer(budget?.requiredCredits) ||
      budget.availableCredits < budget.requiredCredits) return 'blocked_budget';
  return 'register_once_before_submit';
}

// The caller supplies an independently obtained private job receipt AND
// observations from actual file reads/decodes. This function checks consistency,
// not authenticity; do not source observations from the receipt itself.
export function checkShotEvidence(plan, registration, receipt, observation) {
  const key = renderKey(plan);
  requireThat(registration?.key === key && identifier(registration.jobId), 'Missing exact private registration');
  requireThat(receipt?.key === key && receipt.jobId === registration.jobId &&
    receipt.state === 'completed', 'Stale or nonterminal job receipt');
  requireThat(receipt.additionalUsdMicros === 0, 'Unexpected additional provider charge');
  requireThat(digest(receipt.sha256) && positive(receipt.bytes) && positive(receipt.frames),
    'Invalid returned artifact metadata');
  requireThat(observation?.sha256 === receipt.sha256 && observation.bytes === receipt.bytes &&
    observation.frames === receipt.frames && observation.fullDecode === true,
    'Actual bytes, frames or decode differ from returned receipt');
  requireThat(positive(plan.minimumFrames) && observation.frames >= plan.minimumFrames,
    'Insufficient source frames for approved timeline');
  requireThat(observation.privateCopyReadback === true &&
    observation.privateCopySha256 === receipt.sha256 &&
    observation.privateCopyBytes === receipt.bytes,
    'Missing independent readback of durable private output');
  return Object.freeze({
    key, sha256: receipt.sha256, bytes: receipt.bytes, frames: receipt.frames,
    status: 'technical_evidence_consistent',
    humanReviewRequired: true, ownerApproved: false, publicationAuthorized: false
  });
}

// Validate the independently observed final MP4 against the approved frame
// plan. The cover (if selected) is a separate ending, after all story frames.
export function checkMasterEvidence(plan, observed) {
  requireThat(positive(plan?.storyFrames) && integer(plan.coverFrames) && FPS.has(plan.fps),
    'Invalid master timeline');
  const expectedFrames = plan.storyFrames + plan.coverFrames;
  requireThat(positive(expectedFrames) && digest(observed?.sha256) &&
    positive(observed.bytes) && observed.fullDecode === true &&
    observed.frames === expectedFrames && observed.fps === plan.fps,
    'Master hash, decode or timeline mismatch');
  requireThat(positive(observed.width) && positive(observed.height) &&
    observed.width / observed.height === 9 / 16,
    'Master must have the approved portrait aspect ratio');
  requireThat(typeof observed.audioDurationMs === 'number' && Number.isFinite(observed.audioDurationMs) &&
    Math.abs(observed.audioDurationMs - expectedFrames / plan.fps * 1000) <= 50,
    'Audio/video duration mismatch beyond 50ms');
  // Peak is independently measured on decoded PCM, not a loudness target.
  requireThat(typeof observed.peakDbFS === 'number' &&
    Number.isFinite(observed.peakDbFS) && observed.peakDbFS < 0,
    'Missing peak evidence or possible clipped audio');
  return Object.freeze({
    status: 'technical_evidence_consistent',
    sha256: observed.sha256, bytes: observed.bytes, frames: expectedFrames,
    humanReviewRequired: true, lipSyncVerified: false,
    ownerApproved: false, publicationAuthorized: false
  });
}

// Compare the *complete* expected decoded PCM line with a bounded window
// around its actual edit position. Caller resamples both to 4 kHz mono,
// gathers source and final mux bytes independently, and provides position
// of the expected start inside the actual window. No phoneme/lip inference.
export function compareDialoguePcm(expected, actualWindow, {
  startSample = 0, maxLagMs = 40, minCorrelation = 0.8
} = {}) {
  requireThat(expected instanceof Float32Array && actualWindow instanceof Float32Array &&
    expected.length >= 400 && expected.length <= 240000 &&
    actualWindow.length <= 240320 && integer(startSample) &&
    integer(maxLagMs) && maxLagMs <= 40 && typeof minCorrelation === 'number' &&
    Number.isFinite(minCorrelation) && minCorrelation >= 0.8 && minCorrelation <= 1,
    'Invalid or unbounded 4kHz PCM comparison');
  requireThat(expected.every(Number.isFinite) && actualWindow.every(Number.isFinite),
    'Nonfinite decoded audio');
  const n = expected.length;
  let ex = 0, ex2 = 0;
  for (const x of expected) { ex += x; ex2 += x * x; }
  const variance = ex2 - ex * ex / n;
  requireThat(variance > 1e-12, 'Expected line has insufficient signal');
  let best = null;
  for (let lag = -maxLagMs * 4; lag <= maxLagMs * 4; lag++) {
    const start = startSample + lag;
    // Never discard the start/end of the expected line to improve the score.
    if (start < 0 || start + n > actualWindow.length) continue;
    let ey = 0, ey2 = 0, cross = 0;
    for (let i = 0; i < n; i++) {
      const y = actualWindow[start + i];
      ey += y; ey2 += y * y; cross += expected[i] * y;
    }
    const actualVariance = ey2 - ey * ey / n;
    if (actualVariance <= 1e-12) continue;
    const coefficient = Math.max(-1, Math.min(1,
      (cross - ex * ey / n) / Math.sqrt(variance * actualVariance)));
    // Prefer the smallest delay on equal coefficients.
    if (!best || coefficient > best.correlation ||
        (coefficient === best.correlation && Math.abs(lag) < Math.abs(best.lagSamples))) {
      best = { correlation: coefficient, lagSamples: lag };
    }
  }
  requireThat(best !== null, 'No full-length measurable comparison window');
  return Object.freeze({
    correlation: best.correlation, approximateLagMs: best.lagSamples / 4,
    comparedSamples: n, sampleRate: 4000,
    matched: best.correlation >= minCorrelation, lipSyncVerified: false
  });
}
