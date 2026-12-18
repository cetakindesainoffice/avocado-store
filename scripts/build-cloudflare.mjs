import path from 'node:path';
import { spawnSync } from 'node:child_process';

const nextBin = path.join(process.cwd(), 'node_modules', 'next', 'dist', 'bin', 'next');
const result = spawnSync(process.execPath, [nextBin, 'build'], {
  stdio: 'inherit',
  env: { ...process.env, NEXT_STATIC_EXPORT: '1' },
});

if (result.error) throw result.error;
process.exit(result.status ?? 1);
