// The owner's art files (art-and-theme Req 2.1-2.3). Every file in apps/garden-of-echoes/public/art is the WebP of an
// art file name, the registry lists it as delivered, and docs/licenses.md has its row.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ART_NAMES, DELIVERED, type ArtName } from '../apps/garden-of-echoes/src/scene/artRegistry';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ART_DIR = path.join(repoRoot, 'apps', 'garden-of-echoes', 'public', 'art');

function shipped(): string[] {
  return readdirSync(ART_DIR).sort();
}

describe('art files (art-and-theme 2)', () => {
  it('every file in public/art is <art file name>.webp', () => {
    for (const file of shipped()) {
      expect(file.endsWith('.webp'), file).toBe(true);
      expect((ART_NAMES as readonly string[]).includes(file.slice(0, -'.webp'.length)), file).toBe(true);
    }
  });

  it('the delivered set of the registry is exactly the shipped files', () => {
    expect(shipped().map((file) => file.slice(0, -'.webp'.length))).toEqual([...DELIVERED].sort());
  });

  it('every shipped file has a row in docs/licenses.md', () => {
    const licences = readFileSync(path.join(repoRoot, 'docs', 'licenses.md'), 'utf8');
    for (const file of shipped()) {
      expect(licences.includes(`| \`apps/garden-of-echoes/public/art/${file}\` |`), file).toBe(true);
    }
  });

  it('the registry names are the 41 names of art-and-motion.md', () => {
    const steering = readFileSync(path.join(repoRoot, '.kiro', 'steering', 'art-and-motion.md'), 'utf8');
    const section = steering.slice(steering.indexOf('## Art files'), steering.indexOf('**Uncoloured versions'));
    const names = new Set<string>();
    for (const match of section.matchAll(/`([a-z0-9-]+?)(?:\.\.(\d))?`/g)) {
      const base = match[1] ?? '';
      const upTo = match[2];
      if (upTo === undefined) names.add(base);
      else for (let i = 1; i <= Number(upTo); i++) names.add(base.replace(/-\d$/, `-${i}`));
    }
    names.delete('art/incoming');
    expect([...names].sort()).toEqual([...(ART_NAMES as readonly ArtName[])].sort());
  });
});
