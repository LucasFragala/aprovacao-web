import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const basePath = process.env.VITE_BASE_PATH || '/aprovacao-web/';

function run(cmd, args, extraEnv = {}) {
  const res = spawnSync(cmd, args, {
    cwd: ROOT,
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env: { ...process.env, ...extraEnv },
  });
  if (res.status !== 0) {
    process.exit(res.status || 1);
  }
}

run('node', ['scripts/prepare-pages-demo.mjs']);
run('npx', ['tsc', '-b']);
run('npx', ['vite', 'build'], {
  VITE_DEMO_MODE: 'true',
  VITE_BASE_PATH: basePath,
});
