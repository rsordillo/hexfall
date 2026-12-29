import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PRODUCT_NAME } from '../shared/product.ts';

const VISIBLE_FILES = [
  'web/index.html',
  'web/src/landing/Landing.tsx',
  'web/src/App.tsx',
  'web/src/host/HostApp.tsx',
  'web/src/player/PlayerApp.tsx',
  'README.md',
  'CHANGELOG.md',
  'AUDIO_CREDITS.md',
  'FONT_CREDITS.md',
  'COMMERCIAL.md',
  'PLAN.md',
];

describe('product name', () => {
  it('uses Hexpulsion as the shared player-facing name', () => {
    expect(PRODUCT_NAME).toBe('Hexpulsion');
  });

  it('keeps the retired product name out of visible pages and public docs', () => {
    for (const file of VISIBLE_FILES) {
      const text = readFileSync(file, 'utf8');
      expect(text, file).not.toMatch(/hexfall/i);
    }
    expect(readFileSync('web/index.html', 'utf8')).toContain('Hexpulsion');
    expect(readFileSync('README.md', 'utf8')).toContain('# Hexpulsion');
  });

  it('uses the hexpulsion package, service, and session key names', () => {
    expect(readFileSync('web/src/lib/session.ts', 'utf8')).toContain('hexpulsion.playerToken');
    expect(readFileSync('package.json', 'utf8')).toContain('"name": "hexpulsion"');
    expect(readFileSync('render.yaml', 'utf8')).toContain('name: hexpulsion');
  });
});
