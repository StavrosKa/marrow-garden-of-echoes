// font_files_match_licenses (art-and-theme Req 5.1): every file under apps/garden-of-echoes/public/fonts has a row in the
// "Fonts" table of docs/licenses.md with its source URL, date, an OFL-1.1 licence and its real SHA-256, and every row has a
// file. Each font family's OFL.txt ships beside its files. A missing row, a row with no file or a changed hash fails, with
// the file's path in the message.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FONTS_DIR = 'apps/garden-of-echoes/public/fonts';
const SECTION_HEADING = '## Fonts';

interface Row {
  readonly file: string;
  readonly source: string;
  readonly licence: string;
  readonly sha256: string;
}

/** The rows of the "Fonts" table, read from the section up to the next heading. */
function rows(): Row[] {
  const markdown = fs.readFileSync(path.join(repoRoot, 'docs/licenses.md'), 'utf8');
  const at = markdown.indexOf(SECTION_HEADING);
  if (at < 0) throw new Error(`docs/licenses.md has no "${SECTION_HEADING}" section`);
  const rest = markdown.slice(at + SECTION_HEADING.length);
  const next = rest.indexOf('\n## ');
  const section = next < 0 ? rest : rest.slice(0, next);
  return section
    .split(/\r?\n/)
    .filter((line) => line.trim().startsWith('| `'))
    .map((line) => {
      const cells = line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim());
      return { file: (cells[0] ?? '').replace(/`/g, ''), source: cells[1] ?? '', licence: cells[3] ?? '', sha256: cells[4] ?? '' };
    });
}

const files = fs.readdirSync(path.join(repoRoot, FONTS_DIR)).map((name) => `${FONTS_DIR}/${name}`);

describe('font_files_match_licenses (art-and-theme Req 5.1)', () => {
  it('every font file has a row, and every row has a file', () => {
    const listed = rows().map((row) => row.file);
    for (const file of files) expect(listed, `${file} has no row in the Fonts table`).toContain(file);
    for (const file of listed) expect(files, `${file} is listed but absent`).toContain(file);
  });

  it('every row names an https source, the OFL-1.1 licence and the real SHA-256', () => {
    for (const row of rows()) {
      expect(row.source, row.file).toMatch(/^https:\/\//);
      expect(row.licence, row.file).toMatch(/^OFL-1\.1/);
      const real = createHash('sha256').update(fs.readFileSync(path.join(repoRoot, row.file))).digest('hex');
      expect(row.sha256, row.file).toBe(real);
    }
  });

  it('each family ships its OFL text beside its woff2 files', () => {
    const fonts = files.filter((file) => file.endsWith('.woff2'));
    expect(fonts.length).toBeGreaterThan(0);
    for (const font of fonts) {
      const family = path.basename(font).replace(/-\d{3}-latin\.woff2$/, '');
      expect(files, `${font} has no ${family}-OFL.txt`).toContain(`${FONTS_DIR}/${family}-OFL.txt`);
    }
  });

  it('the stylesheet loads the fonts from the base path, never from a font host', () => {
    const css = fs.readFileSync(path.join(repoRoot, 'apps/garden-of-echoes/src/ui/fonts.css'), 'utf8');
    expect(css).not.toMatch(/fonts\.(googleapis|gstatic)\.com/);
    for (const font of files.filter((file) => file.endsWith('.woff2'))) expect(css).toContain(`/fonts/${path.basename(font)}`);
  });
});
