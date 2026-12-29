import { config } from '../src/v3/security.js';
import { workerHealth } from '../src/v3/media.js';
import { spawnSync } from 'node:child_process';

const checkCommand = (name, args) => {
  const result = spawnSync(name, args, { timeout: 5000, windowsHide: true, stdio: 'ignore' });
  return result.status === 0;
};

const result = {
  node: Number(process.versions.node.split('.')[0]) >= 20,
  localConfig: false,
  authConfigured: false,
  localOnly: ['127.0.0.1', 'localhost', '::1'].includes(process.env.HOST || '127.0.0.1'),
  media: await workerHealth(),
  googleCloudCli: process.platform === 'win32' ? checkCommand('cmd.exe', ['/d','/s','/c','gcloud.cmd --version']) : checkCommand('gcloud', ['--version']),
  cloudTickEnabled: process.env.THUYEN_CLOUD_TICK === 'enabled'
};

try {
  const cfg = config();
  result.localConfig = true;
  result.authConfigured = Boolean(cfg.owner && (cfg.ai || cfg.localMcpDisabled));
} catch {
  // Never print configuration or credentials.
}

console.log(JSON.stringify(result, null, 2));
if (!result.node || !result.localConfig || !result.localOnly || !result.media.ready) {
  process.exitCode = 1;
}
