import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const RETIRED = [
  'Hexfall',
  'HEXFALL',
  'hexfall',
  'Wordle',
  '4-Letter Wordle',
  'Pointless',
  'POINTLESS',
  'Connect Four',
  'Connect 4',
  'Split or Steal',
  'Jackbox',
  'Catan',
  'Hunger Games',
  'Among Us',
];

const PUBLIC_FILES = [
  'README.md',
  'CHANGELOG.md',
  'PLAN.md',
  'AUDIO_CREDITS.md',
  'FONT_CREDITS.md',
  'COMMERCIAL.md',
  'NOTICE',
  'web/index.html',
  'package.json',
];

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

function visibleSourceFiles(): string[] {
  return walk('web/src').filter((file) => /\.(ts|tsx|css|html)$/.test(file));
}

describe('public names', () => {
  it('keeps retired names out of public docs and user-visible source text', () => {
    const files = [...PUBLIC_FILES, ...visibleSourceFiles(), 'shared/gameRules.ts', 'shared/miniGameCatalog.ts', 'shared/product.ts']
      .filter((file) => file !== 'web/src/lib/storageMigration.ts');
    for (const file of files) {
      const text = readFileSync(file, 'utf8');
      for (const name of RETIRED) {
        expect(text, `${file} contains ${name}`).not.toMatch(new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`));
      }
    }
  });
});
