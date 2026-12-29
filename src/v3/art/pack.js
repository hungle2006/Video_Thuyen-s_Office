// Built-in, original Art Studio pack. No arbitrary path or remote fetch.
import { readFile, lstat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { requireThat } from '../core.js';
const dir = fileURLToPath(new URL('../../../public/art-assets/', import.meta.url));
export const packIds = Object.freeze(['miko-luna-3d-v1','miko-luna-3d-v2']);
export function artRoot(packId) {
  requireThat(packIds.includes(packId),'Unknown bundled art pack');
  return packId===packIds[0]?dir:resolve(dir,'v2');
}
export const names = Object.freeze([
  'miko-luna-hero.jpg', 'turnaround-sheet.jpg', 'expression-sheet.jpg',
  'miko-luna-rig.glb.gz', 'rig-metadata.json', 'expression-presets.json'
]);
export const packFiles = Object.freeze(['manifest.json', ...names]);
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const hex = s => typeof s === 'string' && /^[a-f0-9]{64}$/.test(s);
async function fixedRead(root, name, maxBytes = 8 * 1024 * 1024) {
  requireThat(packFiles.includes(name), 'Unknown bundled art asset');
  const p = resolve(root, name), st = await lstat(p);
  requireThat(st.isFile() && !st.isSymbolicLink() && st.size > 0 && st.size <= maxBytes, 'Art asset missing or oversized');
  const b = await readFile(p); requireThat(b.length === st.size, 'Art asset changed'); return b;
}
export function inspectGlb(buffer) {
  requireThat(buffer.length >= 20 && buffer.length <= 12 * 1024 * 1024 && buffer.subarray(0, 4).toString() === 'glTF' && buffer.readUInt32LE(4) === 2 && buffer.readUInt32LE(8) === buffer.length, 'Invalid GLB header');
  const n = buffer.readUInt32LE(12);
  requireThat(buffer.readUInt32LE(16) === 0x4e4f534a && n > 0 && n <= buffer.length - 20, 'Invalid GLB JSON chunk');
  let g; try { g = JSON.parse(buffer.subarray(20, 20 + n).toString('utf8')); } catch { requireThat(false, 'Invalid GLB JSON'); }
  requireThat(g.asset?.version === '2.0' && Array.isArray(g.nodes) && g.nodes.length <= 300 && Array.isArray(g.meshes) && g.meshes.length > 0, 'GLB model missing');
  requireThat([...(g.buffers ?? []), ...(g.images ?? [])].every(x => !Object.hasOwn(x, 'uri')), 'External GLB resources forbidden');
  const named = new Set(g.nodes.map(x => x.name));
  const descendants=(i,seen=new Set())=>{requireThat(Number.isInteger(i)&&i>=0&&i<g.nodes.length&&!seen.has(i),'Invalid GLB hierarchy');seen.add(i);for(const child of g.nodes[i].children??[])descendants(child,seen);return seen;};
  for (const name of ['MIKO', 'LUNA']) {
    const ri=g.nodes.findIndex(n=>n.name===name+'_ROOT');requireThat(ri>=0,'Missing robot root');const branch=descendants(ri);
    for (const suffix of ['ROOT', 'head', 'eye_L', 'eye_R', 'shoulder_L', 'elbow_L', 'knee_R', 'ankle_R']) requireThat(branch.has(g.nodes.findIndex(n=>n.name===name+'_'+suffix)), 'Required rig node missing from hierarchy');
  }
  return { version: g.asset.version, nodes: g.nodes.length, meshes: g.meshes.length, nodeNames: named };
}
export async function verifyArtPack(root = dir, expectedId = packIds[0]) {
  const manifestBytes = await fixedRead(root, 'manifest.json', 128 * 1024);
  let m; try { m = JSON.parse(manifestBytes.toString('utf8')); } catch { requireThat(false, 'Invalid art manifest'); }
  requireThat(m.schemaVersion === 1 && m.packId === expectedId && packIds.includes(expectedId) && m.originalAssets === true && m.externalProviders === false && Array.isArray(m.assets) && m.assets.length === names.length, 'Invalid art pack manifest');
  const assets = new Map();
  for (const r of m.assets) {
    requireThat(names.includes(r.name) && !assets.has(r.name) && hex(r.sha256) && Number.isSafeInteger(r.bytes), 'Invalid asset receipt');
    const b = await fixedRead(root, r.name);
    requireThat(b.length === r.bytes && hash(b) === r.sha256, 'Art asset hash mismatch'); assets.set(r.name, b);
  }
  for (const n of ['miko-luna-hero.jpg', 'turnaround-sheet.jpg', 'expression-sheet.jpg']) {
    const b = assets.get(n); requireThat(b[0] === 0xff && b[1] === 0xd8 && b.at(-2) === 0xff && b.at(-1) === 0xd9, 'Invalid JPEG preview');
  }
  let glb; try { glb = gunzipSync(assets.get('miko-luna-rig.glb.gz'), { maxOutputLength: 12 * 1024 * 1024 }); } catch { requireThat(false, 'Invalid GLB gzip'); }
  requireThat(hex(m.glbSha256) && hash(glb) === m.glbSha256 && glb.length === m.glbBytes, 'GLB decompressed hash mismatch');
  const rig = inspectGlb(glb); let meta, presets;
  try { meta = JSON.parse(assets.get('rig-metadata.json').toString()); presets = JSON.parse(assets.get('expression-presets.json').toString()); } catch { requireThat(false, 'Invalid rig metadata'); }
  requireThat(meta.model === expectedId && meta.rigType === 'rigid_joint_hierarchy' && meta.characters.length === 2 && meta.characters.every(c => Array.isArray(c.joints) && c.joints.length >= 14 && c.joints.every(j => rig.nodeNames.has(j))), 'Rig metadata does not match GLB');
  const keys = ['happy','curious','worried','surprised','determined','sad'];
  requireThat(keys.every(k => Object.hasOwn(presets,k)) && Object.keys(presets).length === keys.length && meta.expressions.length === 6, 'Six authored expressions required');
  return { pack: m, manifestSha256: hash(manifestBytes), geometry: { version: rig.version, nodes: rig.nodes, meshes: rig.meshes }, rig: meta, presets, fileIntegrityVerified: true, humanArtApproval: false, motionModelEnabled: false };
}
export async function verifyArtVersion(packId=packIds[0]) {
  return verifyArtPack(artRoot(packId),packId);
}
// Match the exact immutable manifest first, then verify every asset in that version.
export async function verifyPinnedArtPack(sha256) {
  requireThat(hex(sha256),'Art pack SHA-256 required');
  for(const id of packIds) {
    const root=artRoot(id), bytes=await fixedRead(root,'manifest.json',128*1024);
    if(hash(bytes)===sha256) {
      const result=await verifyArtPack(root,id);
      requireThat(result.manifestSha256===sha256,'Art pack hash mismatch');
      return result;
    }
  }
  const other=await (await import('../characters/pack.js')).verifyCharacterPin(sha256);
  if(other)return other;
  requireThat(false,'Art pack hash mismatch');
}
export function isArtAction(action) { return ['art_catalog','art_verify'].includes(action); }
export async function artAction(a) {
  requireThat(isArtAction(a.action) && Object.keys(a).every(k=>['action','projectId','packId'].includes(k)), 'Unsupported art action');
  return verifyArtVersion(a.packId);
}
