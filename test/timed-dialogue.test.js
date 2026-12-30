import test from 'node:test';
import assert from 'node:assert/strict';
import {buildTimedDialogueManifest, timedDialogueSrt} from '../src/v3/dialogue/timed-manifest.js';
import {digest} from '../src/v3/production.js';

const wavSha = 'a'.repeat(64), reportSha = 'b'.repeat(64);
const fixture = () => {
  const wavAsset = {id: 'voice-1', kind: 'dialogue', episodeId: 'episode-1', sha256: wavSha, bytes: 1000,
    info: {duration: 4.5, codec: 'pcm_s16le', sampleRate: 48000, channels: 1, audioEvidence: {state: 'measured'}}};
  const input = {schemaVersion: 1, episodeId: 'episode-1', wav: {assetId: 'voice-1', sha256: wavSha, bytes: 1000},
    speakers: [{id: 'chestnut', name: 'Chestnut', locale: 'en-US'}, {id: 'berry', name: 'Strawberry', locale: 'en-US'}],
    lines: [
      {id: 'line-1', speakerId: 'chestnut', locale: 'en-US', startMs: 300, endMs: 1800,
        utterance: 'Please, listen!', emotion: 'urgent, voice rising', timing: {origin: 'measured', reportSha256: reportSha},
        subtitles: [{locale: 'vi', text: 'Xin em, hãy nghe anh!'}],
        alignments: [{kind: 'phoneme', evidence: {origin: 'measured', reportSha256: reportSha},
          segments: [{startMs: 300, endMs: 450, label: 'p'}, {startMs: 450, endMs: 550, label: 'l'}]},
          {kind: 'viseme', evidence: {origin: 'authored'}, segments: [{startMs: 300, endMs: 450, label: 'closed'}]}]},
      {id: 'line-2', speakerId: 'berry', locale: 'en-US', startMs: 1800, endMs: 4500,
        utterance: 'I never stopped waiting!', emotion: 'relieved, tears', timing: {origin: 'authored'},
        subtitles: [{locale: 'vi', text: 'Em chưa bao giờ thôi chờ anh!'}]},
    ]};
  return {input, context: {wavAsset, episodeDurationMs: 5000, reportReceipts: [{sha256: reportSha, wavSha256: wavSha}]}};
};
const run = change => {
  const {input, context} = fixture();
  change(input, context);
  return buildTimedDialogueManifest(input, context);
};

test('typed ordered multilingual dialogue receipt, digest and deterministic SRT', () => {
  const manifest = run(() => {});
  assert.equal(manifest.sha256, digest(manifest.payload));
  assert.deepEqual(manifest, run(() => {}));
  assert.equal(manifest.payload.wav.durationMs, 4500);
  assert.equal(manifest.payload.lines[0].timing.verification, 'report_bound_only');
  assert.equal(manifest.payload.lines[0].alignments[1].evidence.origin, 'authored');
  assert.equal(manifest.payload.quality.lipSyncVerified, false);
  assert.equal(manifest.payload.execution.externalExecution, false);
  assert.equal(timedDialogueSrt(manifest, 'vi'), '1\n00:00:00,300 --> 00:00:01,800\nXin em, hãy nghe anh!\n\n2\n00:00:01,800 --> 00:00:04,500\nEm chưa bao giờ thôi chờ anh!\n');
  assert.match(timedDialogueSrt(manifest, 'en-US'), /Please, listen!/);
});
test('ordered lines must fit source WAV, not merely padded episode; speaker IDs unique', () => {
  for (const change of [
    i => {i.lines[1].startMs = 1799;}, i => {i.lines.reverse();},
    i => {i.lines[1].endMs = 4501;}, i => {i.lines[0].endMs = 300;},
    i => {i.lines[0].startMs = 0.5;}, i => {i.lines[0].startMs = -1;},
    i => {i.lines[1].id = i.lines[0].id;}, i => {i.lines[1].speakerId = 'missing';},
    i => {i.speakers.push(i.speakers[0]);}, i => {i.lines[1].locale = 'en_US';},
  ]) assert.throws(() => run(change));
});
test('bind exact WAV hash, bytes, episode and independently probed PCM duration', () => {
  for (const change of [
    i => {i.wav.sha256 = 'c'.repeat(64);}, i => {i.wav.bytes++;}, i => {i.wav.assetId = 'other';},
    (_,c) => {c.wavAsset.episodeId = 'other';}, (_,c) => {c.wavAsset.kind = 'video';},
    (_,c) => {c.episodeDurationMs = 4499;}, (_,c) => {c.wavAsset.info.audioEvidence.state = 'near_silent';},
    (_,c) => {c.wavAsset.info.codec = 'mp3';}, (_,c) => {c.wavAsset.info.duration = Infinity;},
  ]) assert.throws(() => run(change));
});
test('authored timing never masquerades as measured; reports pinned to same WAV', () => {
  for (const change of [
    (_,c) => {c.reportReceipts = [];}, (_,c) => {c.reportReceipts[0].wavSha256 = 'c'.repeat(64);},
    i => {delete i.lines[0].timing.reportSha256;}, i => {i.lines[0].timing.origin = 'authored';},
    i => {i.lines[0].alignments[0].evidence.reportSha256 = 'd'.repeat(64);},
    i => {i.lines[1].timing = {origin: 'verified'};},
  ]) assert.throws(() => run(change));
});
test('strict alignment boundaries, segment ordering and no duplicate kind', () => {
  for (const change of [
    i => {i.lines[0].alignments[0].segments[0].startMs = 299;},
    i => {i.lines[0].alignments[0].segments[1].startMs = 449;},
    i => {i.lines[0].alignments[0].segments[1].endMs = 1801;},
    i => {i.lines[0].alignments[1].kind = 'phoneme';},
    i => {i.lines[0].alignments[0].segments = [];},
    i => {i.lines[0].alignments[0].segments[0].label = '<x>';},
  ]) assert.throws(() => run(change));
});
test('reject SRT/control/tag injection and unknown fields', () => {
  for (const value of ['abc\n\n1\n00:00:00,000 --> 00:00:01,000', '<b>hi</b>', 'x\u0000', 'abc\u202e', '\nhello', 'a --> b']) {
    assert.throws(() => run(i => {i.lines[0].subtitles[0].text = value;}));
    assert.throws(() => run(i => {i.lines[0].utterance = value;}));
  }
  assert.throws(() => run(i => {i.lines[0].externalExecution = true;}));
  assert.throws(() => run(i => {i.lines[0].subtitles.push(i.lines[0].subtitles[0]);}));
  const tampered = run(() => {});
  tampered.payload.lines[0].subtitles[0].text = 'changed';
  assert.throws(() => timedDialogueSrt(tampered, 'vi'));
  tampered.payload.lines[0].subtitles[0].text = '<b>bad</b>';
  tampered.sha256 = digest(tampered.payload);
  assert.throws(() => timedDialogueSrt(tampered, 'vi'));
});
test('require explicit translation or deliberate omission; no automatic locale fallback', () => {
  const incomplete = run(i => {i.lines[0].subtitles = [];});
  assert.throws(() => timedDialogueSrt(incomplete, 'vi'));
  assert.match(timedDialogueSrt(incomplete, 'vi', {allowMissing: true}), /^1\n00:00:01,800/);
  assert.throws(() => timedDialogueSrt(incomplete, 'de', {allowMissing: true}));
});
