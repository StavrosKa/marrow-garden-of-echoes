// Converts the owner's PNG art files to WebP for the app (art-and-theme Req 2.1; design 2). Runs on the owner's machine
// only, with ffmpeg on the PATH; nothing runs at build time or in CI. The PNG masters stay in art/incoming (gitignored),
// and the WebP files in apps/garden-of-echoes/public/art are committed.
//
// Usage: node scripts/art-to-webp.mjs [name ...]   (no names: every PNG in art/incoming whose name is an art file name)
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const incoming = path.join(root, 'art', 'incoming');
const out = path.join(root, 'apps', 'garden-of-echoes', 'public', 'art');
const QUALITY = '85';

/** The art file names of art-and-motion.md, "Art files" (the registry in scene/artRegistry.ts lists the same names). */
const NAMES = new Set([
  'lantern-unlit', 'lantern-lit', 'spirit-blue', 'spirit-gold', 'echo-orb', 'echo-swirl',
  'forest-sky', 'forest-hills', 'forest-fartrees-a', 'fog-1', 'fog-2', 'foliage-1', 'foliage-2', 'foliage-3', 'grass-1', 'grass-2',
  'glade1-ground', 'glade1-trunk-left', 'glade1-trunk-right',
  'glade2-ground', 'forest-fartrees-b', 'glade2-trunk-left', 'glade2-trunk-right',
  'stones-1', 'stones-2', 'mushrooms-1', 'mushrooms-2', 'hall-exterior', 'hall-door-frame', 'hall-door-leaf',
  'hall-wall', 'hall-columns', 'hall-furniture', 'hall-arch', 'hall-drape-left', 'hall-drape-right',
  'hall-backdoor-frame', 'hall-backdoor-leaf', 'candle-unlit', 'candle-lit',
  'bloom-backdrop', 'bloom-ground',
]);

/** The pixel format of a PNG as ffprobe reports it, for example rgba or rgb24. */
function pixelFormat(file) {
  return execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=pix_fmt', '-of', 'csv=p=0', file], {
    encoding: 'utf8',
  }).trim();
}

const asked = process.argv.slice(2);
const names = asked.length > 0 ? asked : readdirSync(incoming).filter((f) => f.endsWith('.png')).map((f) => f.slice(0, -4)).filter((n) => NAMES.has(n));
mkdirSync(out, { recursive: true });
for (const name of names) {
  if (!NAMES.has(name)) throw new Error(`${name} is not an art file name`);
  const source = path.join(incoming, `${name}.png`);
  if (!existsSync(source)) throw new Error(`missing ${source}`);
  const target = path.join(out, `${name}.webp`);
  const alpha = pixelFormat(source).includes('a');
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', source, '-c:v', 'libwebp', '-quality', QUALITY, '-pix_fmt', alpha ? 'yuva420p' : 'yuv420p', target]);
  console.log(`${name}.webp ${(statSync(target).size / 1024).toFixed(0)} KB${alpha ? ' (alpha)' : ''}`);
}
