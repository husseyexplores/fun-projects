// Runs wrangler pinned to the Cloudflare account in .env (CLOUDFLARE_ACCOUNT_ID).
// The login can reach more than one account, so this refuses to run without it.
// Usage (via package.json): bun tools/cf.mjs pages deploy | bun tools/cf.mjs whoami
import { existsSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const envFile = join(root, '.env');
const env = { ...process.env };

if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !(m[1] in process.env)) env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
}

if (!/^[0-9a-f]{32}$/.test(env.CLOUDFLARE_ACCOUNT_ID || '')) {
  console.error('Set CLOUDFLARE_ACCOUNT_ID in .env (copy .env.example; the ID is on the Cloudflare dashboard).');
  process.exit(1);
}

const bin = join(root, 'node_modules', '.bin', process.platform === 'win32' ? 'wrangler.cmd' : 'wrangler');
const r = spawnSync(existsSync(bin) ? bin : 'wrangler', process.argv.slice(2), { stdio: 'inherit', env, cwd: root });
process.exit(r.status ?? 1);
