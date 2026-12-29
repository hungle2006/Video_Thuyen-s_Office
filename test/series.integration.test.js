import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { mkdtemp, readFile, writeFile, rm, copyFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { once } from 'node:events';
const owner = 'owner-' + 'o'.repeat(32),
  ai = 'agent-' + 'a'.repeat(32),
  sleep = (ms) => new Promise((r) => setTimeout(r, ms));
test(
  'two consecutive serial animation episodes: actual FFmpeg render, immutable look, canon and security gates',
  { timeout: 120000 },
  async () => {
    const dir = await mkdtemp(join(tmpdir(), 'office-series-'));
    let server;
    try {
      const base = 'http://127.0.0.1:31420';
      server = spawn(process.execPath, ['src/server.js'], {
        env: { ...process.env, PORT: '31420', DATA_DIR: dir, OWNER_TOKEN: owner, MCP_TOKEN: ai },
        stdio: ['ignore', 'pipe', 'pipe']
      });
      for (let i = 0; i < 60; i++) {
        try {
          if ((await fetch(base + '/api/health')).ok) break;
        } catch {}
        await sleep(100);
      }
      const raw = (path, data, token = owner) =>
        fetch(base + path, {
          method: 'POST',
          headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
          body: JSON.stringify(data)
        });
      const op = async (name, args) => {
        const r = await raw('/api/v3/owner/' + name, args);
        assert.ok(r.ok, await r.clone().text());
        return r.json();
      };
      const tool = async (name, args, fail = false) => {
        const r = await raw(
            '/mcp',
            { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } },
            ai
          ),
          v = (await r.json()).result;
        assert.equal(!!v.isError, fail, JSON.stringify(v));
        return fail ? v : JSON.parse(v.content[0].text);
      };
      const series = 'Miko & Luna — Tiny Workshop (synthetic pilot)',
        library = await tool('create_episode', {
          title: 'Reference library (not numbered)',
          series,
          script: 'Original character design test',
          budgetCredits: 0,
          shots: [{ duration: 1, prompt: 'Original robot duo', acceptance: 'Both figures visible' }]
        });
      const projectId = library.projectId;
      // Original geometrical artwork; no outside media, voice, music, or model.
      const jpeg = join(dir, 'bible.jpg');
      execFileSync('ffmpeg', [
        '-loglevel',
        'error',
        '-f',
        'lavfi',
        '-i',
        'color=c=0x0d1526:s=360x640',
        '-vf',
        'drawbox=x=35:y=275:w=135:h=175:color=0x38b9b3:t=fill,drawbox=x=52:y=295:w=100:h=65:color=0x172438:t=fill,drawbox=x=65:y=315:w=18:h=18:color=white:t=fill,drawbox=x=118:y=315:w=18:h=18:color=white:t=fill,drawbox=x=205:y=310:w=95:h=130:color=0xe58fb8:t=fill,drawbox=x=215:y=325:w=75:h=45:color=0x172438:t=fill,drawbox=x=226:y=338:w=12:h=12:color=white:t=fill,drawbox=x=268:y=338:w=12:h=12:color=white:t=fill,drawbox=x=170:y=455:w=25:h=25:color=yellow:t=fill',
        '-frames:v',
        '1',
        '-threads',
        '1',
        jpeg
      ]);
      const bytes = await readFile(jpeg),
        nextImage = join(dir, 'door.jpg');
      execFileSync('ffmpeg', [
        '-loglevel',
        'error',
        '-i',
        jpeg,
        '-vf',
        'drawbox=x=127:y=70:w=106:h=190:color=0xffd76a:t=fill,drawbox=x=137:y=80:w=86:h=170:color=0x354b62:t=fill,drawbox=x=201:y=155:w=9:h=9:color=yellow:t=fill',
        '-frames:v',
        '1',
        '-threads',
        '1',
        nextImage
      ]);
      const nextBytes = await readFile(nextImage);
      async function upload(episodeId, source = bytes) {
        const r = await fetch(base + '/api/v3/reference/' + episodeId, {
          method: 'PUT',
          headers: { authorization: 'Bearer ' + owner, 'content-type': 'image/jpeg' },
          body: source
        });
        assert.ok(r.ok, await r.clone().text());
        return r.json();
      }
      const ref = await upload(library.id),
        profiles = [];
      for (const [name, appearance] of [
        ['Miko', 'Teal rectangle robot, two square white eyes'],
        ['Luna', 'Rose rectangle robot, two square white eyes']
      ])
        profiles.push(
          await tool('save_character_profile', {
            projectId,
            name,
            appearance,
            voice: 'Unassigned; silent pilot',
            personality: 'Helpful',
            expectedVersion: 0,
            referenceAssetIds: [ref.id]
          })
        );
      const cw = (action, extra = {}, fail = false) =>
        tool('factory_workspace', { projectId, action, ...extra }, fail);
      const v1 = await cw('art_verify');
      const art = await cw('art_verify',{packId:'miko-luna-3d-v2'});
      assert.ok(art.fileIntegrityVerified);
      assert.notEqual(art.manifestSha256,v1.manifestSha256);
      const ownerArt=await fetch(base+'/api/v3/art-pack/miko-luna-3d-v2',{headers:{authorization:'Bearer '+owner}});
      assert.equal(ownerArt.status,200);
      assert.equal((await ownerArt.json()).manifestSha256,art.manifestSha256);
      assert.equal((await fetch(base+'/api/v3/art-pack/miko-luna-3d-v2')).status,401);
      assert.equal((await fetch(base+'/api/v3/art-pack/unknown',{headers:{authorization:'Bearer '+owner}})).status,400);
      const model=await fetch(base+'/art-assets/v2/miko-luna-rig.glb');assert.equal(model.status,200);
      assert.equal(Buffer.from(await model.arrayBuffer()).subarray(0,4).toString(),'glTF');

    const b = await cw('series_set_bible', {
        expectedRevision: 0,
        bible: {
          title: 'Xưởng tí hon',
          premise: 'Two helpful robots make a broken workshop glow.',
          visualStyle: 'Navy, teal and rose original geometric figures',
          setting: 'Night workshop',
          audience: 'Family',
          initialWorldState: 'Workshop dark; robots find a yellow battery.',
        artPackSha256: art.manifestSha256,
          characters: profiles.map((x) => ({ characterId: x.characterId, versionId: x.id }))
        }
      });
      assert.equal(b.characters[0].referenceReceipts[0].sha256, ref.sha256);
      const catalog=await cw('animation_catalog');
      assert.equal(catalog.scenes[0].frames,180);
      assert.equal(catalog.scenes[1].frames,360);
      const preview=await cw('animation_verify',{sceneId:'energy-cell-v1'});
      assert.equal(preview.technical.frameCount,180);
      assert.equal(preview.productionReady,false);
      await cw('animation_plan',{sceneId:'energy-cell-v1'},true);
      await cw('animation_verify',{sceneId:'unknown'},true);
      const api=await fetch(base+'/api/v3/animation-pack',{headers:{authorization:'Bearer '+owner}});
      assert.equal(api.status,200);
      assert.equal((await api.json()).manifestSha256,preview.manifestSha256);
      assert.equal((await fetch(base+'/api/v3/animation-pack')).status,401);
      assert.equal((await fetch(base+'/animation-assets/energy-cell-preview.mp4')).status,200);
      const args = { projectId, expectedSha256: b.sha256, confirmed: true };
      assert.equal((await raw('/api/v3/owner/approve_series_bible', args, ai)).status, 403);
      assert.equal(
        (
          await raw('/api/v3/owner/approve_series_bible', {
            ...args,
            expectedSha256: '0'.repeat(64)
          })
        ).status,
        400
      );
      await op('approve_series_bible', args);
      const animation=await cw('animation_plan',{sceneId:'energy-cell-v1'});
      assert.equal(animation.payload.bibleSha256,b.sha256);
      assert.equal(animation.payload.previewManifestSha256,preview.manifestSha256);
      assert.equal(animation.executionAuthorized,false);
      assert.equal(animation.approved,false);
      const high=await cw('animation_verify',{sceneId:'energy-cell-cinematic-v1'});
      assert.equal(high.technical.frameCount,360);
      const higherPlan=await cw('animation_plan',{sceneId:'energy-cell-cinematic-v1'});
      assert.equal(higherPlan.payload.bibleSha256,b.sha256);
      assert.equal(higherPlan.payload.previewManifestSha256,high.manifestSha256);
      assert.equal(higherPlan.executionAuthorized,false);
      assert.notEqual(higherPlan.sha256,animation.sha256);
      const highApi=await fetch(base+'/api/v3/animation-pack/energy-cell-cinematic-v1',{headers:{authorization:'Bearer '+owner}});
      assert.equal(highApi.status,200);
      assert.equal((await highApi.json()).manifestSha256,high.manifestSha256);
      assert.equal((await fetch(base+'/animation-assets/cinematic/energy-cell-preview.mp4')).status,200);

      assert.equal((await raw('/api/v3/owner/approve_series_bible', args)).status, 400);
      // The approved bible must remain pinned even when a newer profile exists.
      await tool('save_character_profile', {
        projectId,
        name: 'Miko',
        appearance: 'Candidate purple redesign; not canon',
        voice: 'Test',
        personality: 'Helpful',
        expectedVersion: 1,
        referenceAssetIds: [ref.id]
      });
      const wait = async (id) => {
        for (let i = 0; i < 150; i++) {
          const r = await tool('get_job_status', { jobId: id });
          if (r.status === 'succeeded') return r;
          if (r.status === 'dead') assert.fail(r.error);
          await sleep(200);
        }
        assert.fail('Timed out');
      };
      const content = (number) => ({
        title: `Pilot ${number} — ${number === 1 ? 'The lost battery' : 'The glowing door'}`,
        synopsis:
          number === 1 ? 'Miko and Luna find the battery.' : 'The battery opens a glowing door.',
        script:
          number === 1
            ? 'Miko: A battery! Luna: Let us carry it home.'
            : 'Luna: The door glows! Miko: Let us investigate.',
        shots: [
          {
            duration: 5,
            prompt: 'Miko and Luna in the original workshop; keep designs pinned',
            acceptance: 'Both geometric characters stay visible; no model or music'
          }
        ],
        endingIntent:
          number === 1
            ? 'Battery installed; door starts glowing.'
            : 'Glowing door reveals a new room.'
      });
      const reports = [];
      for (const n of [1, 2]) {
        const plan = await cw('series_plan', { expectedRevision: 0, episodePlan: content(n) });
        assert.equal(plan.number, n);
        if (n === 2) {
          assert.equal(plan.startWorldState, 'Battery installed; workshop door glowing.');
          assert.equal(plan.priorCheckpointSha256, reports[0].checkpoint.sha256);
          assert.equal(plan.priorHook, 'What is behind the glowing door?');
        }
        const create = {
          projectId,
          series,
          title: plan.content.title,
          script: plan.content.script,
          budgetCredits: 0,
          pipelineId: 'character',
          seriesPlanId: plan.planId,
          shots: plan.content.shots
        };
        await tool('create_episode', create, true);
        assert.equal(
          (
            await raw(
              '/api/v3/owner/approve_series_plan',
              { projectId, planId: plan.planId, expectedSha256: plan.sha256, confirmed: true },
              ai
            )
          ).status,
          403
        );
        await op('approve_series_plan', {
          projectId,
          planId: plan.planId,
          expectedSha256: plan.sha256,
          confirmed: true
        });
        await tool('create_episode', { ...create, script: 'Changed script' }, true);
        await tool('create_episode', { ...create, budgetUsdMicros: 1 }, true);
        const e = await tool('create_episode', create);
        assert.equal(e.seriesHandoff.episodeNumber, n);
      assert.equal(e.seriesHandoff.artPackSha256,art.manifestSha256);
        await tool('create_episode', create, true);
        await cw('series_plan', { expectedRevision: 0, episodePlan: content(n + 1) }, true);
        await op('set_production_plan', {
          episodeId: e.id,
          expectedRevision: 1,
          pipelineId: 'character',
          language: 'vi',
          captions: [
            {
              startMs: 0,
              endMs: 5000,
              text:
                n === 1
                  ? 'Miko và Luna tìm thấy viên pin bí ẩn.'
                  : 'Cánh cửa phát sáng mở ra căn phòng mới.'
            }
          ]
        });
        const image = await upload(e.id, n === 1 ? bytes : nextBytes),
          shotId = e.shots[0].id,
          reference = [{ shotId, assetIds: [image.id] }],
          preview = await op('preview_spec', { episodeId: e.id, references: reference });
        assert.equal(preview.payload.characters[0].version, 1);
        assert.equal(preview.payload.characters[0].id, profiles[0].id);
        assert.equal(preview.payload.characters[0].referenceReceipts[0].sha256, ref.sha256);
        await op('approve_spec', {
          episodeId: e.id,
          references: reference,
          expectedSha256: preview.sha256,
          confirmed: true
        });
        const clip = await wait(
          (
            await op('render_still', {
              episodeId: e.id,
              shotId,
              assetId: image.id,
              motion: 'gentle_zoom',
              confirmed: true
            })
          ).id
        );
        const versionId = clip.result.versionId;
        assert.ok(versionId);
        await op('record_source', {
          episodeId: e.id,
          shotId,
          versionId,
          kind: 'generated_original',
          license: 'Original procedural test fixture (no external media)',
          confirmed: true
        });
        const ij = await wait(
          (await tool('inspect_video', { episodeId: e.id, shotId, versionId })).id
        );
        assert.equal(ij.result.technicalPass, true);
        assert.equal(ij.result.frames.length, 3);
        await tool('save_quality_review', {
          episodeId: e.id,
          shotId,
          versionId,
          jobId: ij.id,
          score: 95,
          issues: [],
          notes: 'Synthetic technical verification, not human artistic rating'
        });
        await op('approve_shot', { episodeId: e.id, shotId, versionId, confirmed: true });
        const assembled = await wait((await tool('assemble_video', { episodeId: e.id })).id);
        assert.equal(assembled.result.width, 720);
        assert.equal(assembled.result.height, 1280);
        assert.ok(Math.abs(assembled.result.duration - 5) < 0.25);
        const final = await op('approve_final', {
          episodeId: e.id,
          jobId: assembled.id,
          rights: true,
          aiLabel: true,
          confirmed: true
        });
        const end = {
          projectId,
          planId: plan.planId,
          episodeId: e.id,
          worldState:
            n === 1
              ? 'Battery installed; workshop door glowing.'
              : 'Door opened; robots discover a new room.',
          hook: n === 1 ? 'What is behind the glowing door?' : 'What will they build next?',
          expectedFinalSha256: assembled.result.sha256,
          confirmed: true
        };
        assert.equal(
          (
            await raw('/api/v3/owner/series_checkpoint', {
              ...end,
              expectedFinalSha256: '0'.repeat(64)
            })
          ).status,
          400
        );
        const checkpoint = await op('series_checkpoint', end);
        assert.equal((await raw('/api/v3/owner/series_checkpoint', end)).status, 400);
        reports.push({ number: n, episodeId: e.id, final: final.final, checkpoint });
        if (process.env.THUYEN_SERIES_PILOT_DIR) {
          const dest = process.env.THUYEN_SERIES_PILOT_DIR;
          await mkdir(dest, { recursive: true });
          await copyFile(
            join(dir, 'media', final.final.assetId + '.mp4'),
            join(dest, `Pilot-Episode-${n}.mp4`)
          );
          const manifest = await (
            await fetch(base + '/api/v3/delivery/' + e.id, {
              headers: { authorization: 'Bearer ' + owner }
            })
          ).json();
          assert.ok(manifest.subtitlesSrt);
          await writeFile(join(dest, `Pilot-Episode-${n}.srt`), manifest.subtitlesSrt);
        }
      }
      const context = await cw('series_get');
      assert.equal(context.plans.length, 2);
      assert.equal(context.nextEpisodeBlocked, false);
      assert.equal(context.plans[1].checkpoint.episodeNumber, 2);
      assert.equal(context.bible.characters[0].versionId, profiles[0].id);
      assert.equal((await fetch(base + '/series')).status, 200);
      if (process.env.THUYEN_SERIES_PILOT_DIR)
        await writeFile(
          join(process.env.THUYEN_SERIES_PILOT_DIR, 'pilot-proof.json'),
          JSON.stringify({ synthetic: true, episodes: reports }, null, 2)
        );
    } finally {
      if (server && server.exitCode === null) {
        server.kill();
        await once(server, 'exit');
      }
      await rm(dir, { recursive: true, force: true });
    }
  }
);
