import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const nextBin = path.join(process.cwd(), 'node_modules', 'next', 'dist', 'bin', 'next');
const result = spawnSync(process.execPath, [nextBin, 'build'], {
  stdio: 'inherit',
  env: { ...process.env, NEXT_STATIC_EXPORT: '1' },
});

if (result.error) throw result.error;
if ((result.status ?? 1) !== 0) process.exit(result.status ?? 1);

/**
 * Next.js 16 static export menggabungkan path segmen RSC dengan mengganti `/`
 * menjadi `.`, tetapi pada Windows path internal memakai `\` sehingga berkas
 * tertulis sebagai direktori bertingkat (mis. `status/__next.X/status/__PAGE__.txt`)
 * sementara router klien meminta nama datar (`status/__next.X.status.__PAGE__.txt`).
 * Ratakan nama berkas .txt di bawah `out` agar prefetch RSC tidak 404.
 */
function flattenWindowsRscSegments(outDir) {
  const moves = [];

  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
        continue;
      }
      if (!entry.name.endsWith('.txt')) continue;

      const relParts = path.relative(outDir, full).split(path.sep);
      const firstSegmentIndex = relParts.findIndex((part) => part.startsWith('__next.'));
      if (firstSegmentIndex === -1 || firstSegmentIndex === relParts.length - 1) {
        continue;
      }

      const routeDirParts = relParts.slice(0, firstSegmentIndex);
      const flatName = relParts.slice(firstSegmentIndex).join('.');
      const dest = path.join(outDir, ...routeDirParts, flatName);
      moves.push({ from: full, to: dest });
    }
  }

  walk(outDir);

  const touchedDirs = new Set();
  for (const { from, to } of moves) {
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.renameSync(from, to);
    let dir = path.dirname(from);
    while (dir !== outDir && dir.startsWith(outDir)) {
      touchedDirs.add(dir);
      dir = path.dirname(dir);
    }
  }

  const dirsDeepestFirst = [...touchedDirs].sort((a, b) => b.length - a.length);
  for (const dir of dirsDeepestFirst) {
    try {
      if (fs.readdirSync(dir).length === 0) fs.rmdirSync(dir);
    } catch {
      // Direktori mungkin sudah terhapus sebagai anak dari induknya.
    }
  }

  if (moves.length > 0) {
    console.log(`✓ Meratakan ${moves.length} berkas segmen RSC untuk static export.`);
  }
}

flattenWindowsRscSegments(path.join(process.cwd(), 'out'));
