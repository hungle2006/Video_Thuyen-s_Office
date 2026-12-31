// Standalone, fail-closed dialogue interchange. Pure validation only: this
// module does not synthesize audio, measure alignment, approve or publish it.
import {requireThat, integer, str} from '../core.js';
import {digest} from '../production.js';

const SHA = /^[a-f0-9]{64}$/;
const ID = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,119}$/;
const forbidden = /[\u0000-\u001f\u007f-\u009f<>\u2028\u2029\u202a-\u202e\u2066-\u2069]|-->/u;
const fields = (value, allowed, label) => {
  requireThat(value && typeof value === 'object' && !Array.isArray(value), label + ' object required');
  requireThat(Object.keys(value).every(k => allowed.includes(k)), 'Unknown ' + label + ' field');
};
const text = (value, field, max) => {
  const cleaned = str(value, field, max).normalize('NFC');
  requireThat(!forbidden.test(value) && !forbidden.test(cleaned), field + ' contains unsafe characters or markup');
  return cleaned;
};
const locale = value => {
  requireThat(typeof value === 'string' && /^[a-z]{2,3}(?:-[A-Z][a-z]{3})?(?:-(?:[A-Z]{2}|[0-9]{3}))?$/.test(value), 'Invalid locale');
  return value;
};
const id = (value, label) => {
  requireThat(typeof value === 'string' && ID.test(value), 'Invalid ' + label);
  return value;
};
const sha = (value, label) => {
  requireThat(typeof value === 'string' && SHA.test(value), 'Invalid ' + label);
  return value;
};
const safeDuration = seconds => {
  requireThat(typeof seconds === 'number' && Number.isFinite(seconds) && seconds >= 0.15 && seconds <= 600, 'Invalid WAV duration');
  return Math.floor(seconds * 1000 + 1e-7);
};

// Every measured *claim* must bind an independently supplied report receipt
// to this exact WAV hash. The caller owns the receipt's byte/provenance checks.
function provenance(value, reports, wavSha, label) {
  fields(value, ['origin', 'reportSha256'], label);
  requireThat(['authored', 'measured'].includes(value.origin), 'Unknown ' + label + ' origin');
  if (value.origin === 'authored') {
    requireThat(value.reportSha256 === undefined, 'Authored timing cannot claim a measurement report');
    return {origin: 'authored'};
  }
  const reportSha256 = sha(value.reportSha256, 'measurement report SHA');
  requireThat(reports.some(r => r.sha256 === reportSha256 && r.wavSha256 === wavSha), 'Measurement report receipt missing or for different WAV');
  return {origin: 'measured', reportSha256, verification: 'report_bound_only'};
}
function alignment(value, reports, wavSha, startMs, endMs) {
  fields(value, ['kind', 'evidence', 'segments'], 'alignment');
  requireThat(['phoneme', 'viseme'].includes(value.kind), 'Unknown alignment kind');
  const evidence = provenance(value.evidence, reports, wavSha, 'alignment evidence');
  requireThat(Array.isArray(value.segments) && value.segments.length >= 1 && value.segments.length <= 200, 'Invalid alignment segment count');
  let lastEnd = startMs;
  const segments = value.segments.map(segment => {
    fields(segment, ['startMs', 'endMs', 'label'], 'alignment segment');
    const start = integer(segment.startMs, 'segment start', lastEnd, endMs - 1);
    const end = integer(segment.endMs, 'segment end', start + 1, endMs);
    lastEnd = end;
    return {startMs: start, endMs: end, label: text(segment.label, 'segment label', 32)};
  });
  return {kind: value.kind, evidence, segments};
}

// wavAsset must be a trusted record for an independently byte-verified local
// dialogue asset. episodeDurationMs must come from the approved timeline.
// reportReceipts, if any, must be separately byte/provenance-verified records.
export function buildTimedDialogueManifest(input, {wavAsset, episodeDurationMs, reportReceipts = []} = {}) {
  fields(input, ['schemaVersion', 'episodeId', 'wav', 'speakers', 'lines'], 'timed dialogue');
  requireThat(input.schemaVersion === 1, 'Unsupported timed dialogue schema');
  const episodeId = id(input.episodeId, 'episode ID');
  requireThat(wavAsset && wavAsset.kind === 'dialogue' && wavAsset.episodeId === episodeId, 'Episode dialogue asset required');
  fields(input.wav, ['assetId', 'sha256', 'bytes'], 'WAV receipt');
  const wav = {assetId: id(input.wav.assetId, 'WAV asset ID'), sha256: sha(input.wav.sha256, 'WAV SHA'), bytes: integer(input.wav.bytes, 'WAV bytes', 1, 128 * 1024 * 1024)};
  requireThat(wav.assetId === wavAsset.id && wav.sha256 === wavAsset.sha256 && wav.bytes === wavAsset.bytes, 'WAV receipt mismatch');
  const durationMs = safeDuration(wavAsset.info?.duration);
  const episodeMs = integer(episodeDurationMs, 'episode duration', 1, 600000);
  requireThat(durationMs <= episodeMs && wavAsset.info.codec === 'pcm_s16le' &&
    [44100, 48000].includes(wavAsset.info.sampleRate) && [1, 2].includes(wavAsset.info.channels) &&
    ['measured', 'near_full_scale'].includes(wavAsset.info.audioEvidence?.state), 'WAV must be validated, audible PCM within the episode');

  requireThat(Array.isArray(reportReceipts) && reportReceipts.length <= 600, 'Measurement receipt limit');
  const reports = reportReceipts.map(report => {
    fields(report, ['sha256', 'wavSha256'], 'measurement receipt');
    return {sha256: sha(report.sha256, 'report SHA'), wavSha256: sha(report.wavSha256, 'report source WAV SHA')};
  });
  requireThat(Array.isArray(input.speakers) && input.speakers.length >= 1 && input.speakers.length <= 100, 'Invalid speaker count');
  const seenSpeakers = new Set();
  const speakers = input.speakers.map(speaker => {
    fields(speaker, ['id', 'name', 'locale'], 'speaker');
    const speakerId = id(speaker.id, 'speaker ID');
    requireThat(!seenSpeakers.has(speakerId), 'Duplicate speaker ID');
    seenSpeakers.add(speakerId);
    return {id: speakerId, name: text(speaker.name, 'speaker name', 120), locale: locale(speaker.locale)};
  });
  requireThat(Array.isArray(input.lines) && input.lines.length >= 1 && input.lines.length <= 300, 'Invalid spoken-line count');
  const seenLines = new Set();
  let lastEnd = 0, segmentCount = 0;
  const lines = input.lines.map(line => {
    fields(line, ['id', 'speakerId', 'locale', 'startMs', 'endMs', 'utterance', 'emotion', 'timing', 'subtitles', 'alignments'], 'spoken line');
    const lineId = id(line.id, 'line ID'), speakerId = id(line.speakerId, 'speaker ID');
    requireThat(!seenLines.has(lineId) && seenSpeakers.has(speakerId), 'Duplicate line or unknown speaker');
    seenLines.add(lineId);
    const startMs = integer(line.startMs, 'line start (ordered, non-overlapping)', lastEnd, durationMs - 1);
    const endMs = integer(line.endMs, 'line end', startMs + 1, durationMs);
    lastEnd = endMs;
    const spokenLocale = locale(line.locale);
    const utterance = text(line.utterance, 'spoken text', 500);
    const emotion = text(line.emotion, 'emotion/delivery', 160);
    const timing = provenance(line.timing, reports, wav.sha256, 'line timing');
    const subtitles = line.subtitles ?? [];
    requireThat(Array.isArray(subtitles) && subtitles.length <= 8, 'Subtitle language limit');
    const seenLocales = new Set();
    const translations = subtitles.map(subtitle => {
      fields(subtitle, ['locale', 'text'], 'subtitle');
      const subtitleLocale = locale(subtitle.locale);
      requireThat(!seenLocales.has(subtitleLocale), 'Duplicate subtitle locale');
      seenLocales.add(subtitleLocale);
      return {locale: subtitleLocale, text: text(subtitle.text, 'subtitle text', 180)};
    });
    const alignments = line.alignments ?? [];
    requireThat(Array.isArray(alignments) && alignments.length <= 2, 'Alignment kind limit');
    const aligned = alignments.map(a => alignment(a, reports, wav.sha256, startMs, endMs));
    requireThat(new Set(aligned.map(a => a.kind)).size === aligned.length, 'Duplicate alignment kind');
    segmentCount += aligned.reduce((n, a) => n + a.segments.length, 0);
    requireThat(segmentCount <= 10000, 'Total alignment segment limit');
    return {id: lineId, speakerId, locale: spokenLocale, startMs, endMs, utterance, emotion, timing,
      subtitles: translations, alignments: aligned};
  });
  const payload = {schemaVersion: 1, episodeId, wav: {...wav, durationMs}, episodeDurationMs: episodeMs,
    speakers, lines, quality: {timing: 'metadata_only', semanticQa: 'human_required', lipSyncVerified: false},
    execution: {externalExecution: false, automaticPublication: false}};
  return {payload, sha256: digest(payload)};
}

const clock = value => {
  const ms = integer(value, 'SRT time', 0, 600000);
  return [Math.floor(ms / 3600000), Math.floor(ms / 60000) % 60, Math.floor(ms / 1000) % 60]
    .map(n => String(n).padStart(2, '0')).join(':') + ',' + String(ms % 1000).padStart(3, '0');
};

// Exports only requested locale; never silently substitutes a different
// language. Captions share spoken timings and omitted lines fail by default.
// Revalidates the content at export rather than treating a digest as auth.
export function timedDialogueSrt(manifest, requestedLocale, {allowMissing = false} = {}) {
  const selected = locale(requestedLocale);
  requireThat(typeof allowMissing === 'boolean', 'Invalid missing-caption policy');
  requireThat(manifest && manifest.payload && sha(manifest.sha256, 'manifest SHA') === digest(manifest.payload), 'Timed dialogue manifest changed');
  const payload = manifest.payload;
  requireThat(payload.schemaVersion === 1 && Array.isArray(payload.lines) && payload.lines.length >= 1 && payload.lines.length <= 300, 'Invalid timed dialogue payload');
  const endBound = integer(payload.wav?.durationMs, 'WAV duration', 1, 600000);
  let previousEnd = 0;
  const cues = [];
  for (const line of payload.lines) {
    const start = integer(line.startMs, 'cue start', previousEnd, endBound - 1);
    const end = integer(line.endMs, 'cue end', start + 1, endBound);
    previousEnd = end;
    requireThat(Array.isArray(line.subtitles) && line.subtitles.length <= 8, 'Invalid subtitle array');
    const matches = line.subtitles.filter(s => locale(s.locale) === selected);
    requireThat(matches.length <= 1, 'Duplicate subtitle locale');
    const raw = matches[0]?.text ?? (locale(line.locale) === selected ? line.utterance : undefined);
    if (raw === undefined) {
      requireThat(allowMissing, 'Missing subtitle translation for requested locale');
      continue;
    }
    cues.push(clock(start) + ' --> ' + clock(end) + '\n' + text(raw, 'SRT caption', matches.length ? 180 : 500));
  }
  requireThat(cues.length > 0, 'No captions for requested locale');
  return cues.map((cue, i) => (i + 1) + '\n' + cue).join('\n\n') + '\n';
}
