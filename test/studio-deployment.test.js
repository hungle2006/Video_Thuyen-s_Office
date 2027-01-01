import test from 'node:test';
import assert from 'node:assert/strict';
import { cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const config = JSON.parse(await readFile(join(root, 'vercel.json'), 'utf8'));
const files = [
  'index.html', 'studio.css', 'studio.js', 'studio-model.js', 'studio-views.js', 'studio-tasks.js',
  'art-assets/v2/miko-luna-hero.jpg',
  'character-assets/character-families-hero.jpg',
  'animation-assets/cinematic/energy-cell-preview.mp4', 'vercel.json'
];

test('Git-linked Vercel selects the isolated Studio build rather than the legacy public directory', async () => {
  assert.equal(config.framework, null);
  assert.equal(config.buildCommand, 'node scripts/build-studio-preview.mjs');
  assert.equal(config.outputDirectory, 'dist-studio');
  assert.equal(config.cleanUrls, true);
  assert.ok(config.headers.some(route => route.headers.some(h =>
    h.key === 'Content-Security-Policy' && h.value.includes("media-src 'self' blob:"))));
  const fixture = await mkdtemp(join(tmpdir(), 'studio-build-test-'));
  try {
    await mkdir(join(fixture, 'scripts'));
    await cp(join(root, 'scripts/build-studio-preview.mjs'), join(fixture, 'scripts/build-studio-preview.mjs'));
    await cp(join(root, 'src'), join(fixture, 'src'), { recursive: true });
    await cp(join(root, 'vercel.json'), join(fixture, 'vercel.json'));
    await cp(join(root, 'public'), join(fixture, 'public'), { recursive: true });
    await mkdir(join(fixture, config.outputDirectory));
    await writeFile(join(fixture, config.outputDirectory, 'stale-legacy.js'), 'stale build');
    execFileSync(process.execPath, ['scripts/build-studio-preview.mjs'], { cwd: fixture });
    const out = join(fixture, config.outputDirectory);
    const published = (await readdir(out, { recursive: true, withFileTypes: true }))
      .filter(x => x.isFile()).map(x => join(x.parentPath ?? x.path, x.name).slice(out.length + 1).replaceAll('\\', '/')).sort();
    assert.deepEqual(published, [...files].sort());
    assert.equal(await readFile(join(out, 'index.html'), 'utf8'), await readFile(join(root, 'public/studio.html'), 'utf8'));
    for (const path of files.filter(x => !['index.html', 'vercel.json'].includes(x))) {
      assert.deepEqual(await readFile(join(out, path)), await readFile(join(root, 'public', path)));
    }
    assert.deepEqual(JSON.parse(await readFile(join(out, 'vercel.json'), 'utf8')), {
      cleanUrls: config.cleanUrls, headers: config.headers
    });
    const html = await readFile(join(out, 'index.html'), 'utf8');
    assert.match(html, /<script type="module" src="\/studio\.js"/);
    for (const file of ['studio.js', 'studio-views.js', 'studio-tasks.js']) {
      const code = await readFile(join(out, file), 'utf8');
      for (const [, dependency] of code.matchAll(/from ['"]\.\/([^'"]+)['"]/g)) {
        assert.ok(published.includes(dependency), 'Missing browser module: ' + dependency);
      }
    }
  } finally {
    await rm(fixture, { recursive: true, force: true });
  }
});

test('Studio interface color tokens are strictly grayscale', async () => {
  const css = await readFile(join(root, 'public/studio.css'), 'utf8');
  for (const [hex] of css.matchAll(/#[0-9a-f]{6,8}\b/gi)) {
    assert.equal(hex.slice(1,3), hex.slice(3,5), hex);
    assert.equal(hex.slice(3,5), hex.slice(5,7), hex);
  }
});


test('Monochrome UI does not desaturate production media', async () => {
  const css = await readFile(join(root, 'public/studio.css'), 'utf8');
  assert.doesNotMatch(css, /\bgrayscale\s*\(/i, 'Do not apply grayscale to source media');
  assert.doesNotMatch(css, /\bsaturate\s*\(/i, 'Do not alter production media saturation');
  assert.doesNotMatch(css, /\b(?:hue-rotate|sepia|invert)\s*\(/i, 'Do not recolor source media');
});

test('Horizontal task deck remains inside the Studio grid track', async () => {
  const css = await readFile(join(root, 'public/studio.css'), 'utf8');
  assert.match(css, /\.view\.stack,\.task-content\{grid-template-columns:minmax\(0,1fr\);min-width:0\}/);
  assert.match(css, /\.office-intro,\.work-deck,\.task-rail\{min-width:0\}/);
  assert.match(css, /\.task-rail\{width:100%;max-width:100%\}/);
});
