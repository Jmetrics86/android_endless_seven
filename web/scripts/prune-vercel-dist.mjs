import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distCardArtDir = path.resolve(__dirname, '../dist/card-art');

const UNUSED_SPRITE_SHEETS = [
  'Avatars of light/Avatars of Light.png',
  'Celestial/Celestials.png',
  'Daemon/Daemon.png',
  'Darkness/Avatar of Darkness.png',
  'Lycan/Lycan.png',
  'Vampyre/Vampyre.png',
];

let prunedCount = 0;
let prunedBytes = 0;

for (const relPath of UNUSED_SPRITE_SHEETS) {
  const fullPath = path.join(distCardArtDir, relPath);
  if (fs.existsSync(fullPath)) {
    const stat = fs.statSync(fullPath);
    fs.rmSync(fullPath, { force: true });
    prunedCount += 1;
    prunedBytes += stat.size;
  }
}

const prunedMb = (prunedBytes / (1024 * 1024)).toFixed(1);
console.log(`[prune-vercel-dist] Removed ${prunedCount} unreferenced sprite sheet(s) (${prunedMb} MB).`);
