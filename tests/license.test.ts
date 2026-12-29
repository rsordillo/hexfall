import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const OFFICIAL_SHA256 = 'ffcca38841adb694b6f380647e15f17c446a4d1656fed51a1e2041d064c94cc8';

describe('project licence', () => {
  it('keeps the official PolyForm Noncommercial text unmodified', () => {
    const text = readFileSync('LICENSE');
    expect(createHash('sha256').update(text).digest('hex')).toBe(OFFICIAL_SHA256);
    expect(text.toString('utf8')).toContain('PolyForm Noncommercial License 1.0.0');
    expect(text.toString('utf8')).not.toContain('Required Notice: Copyright 2026 Roberto Sordillo');
  });

  it('publishes the required notice and the SPDX identifier', () => {
    expect(readFileSync('NOTICE', 'utf8')).toBe('Required Notice: Copyright 2026 Roberto Sordillo\n');
    expect(JSON.parse(readFileSync('package.json', 'utf8')).license).toBe('PolyForm-Noncommercial-1.0.0');
    const readme = readFileSync('README.md', 'utf8');
    expect(readme).toContain('source available');
    expect(readme).not.toMatch(/open source/i);
    expect(readme).toContain('COMMERCIAL.md');
    expect(readme).toContain('AUDIO_CREDITS.md');
    expect(readme).toContain('FONT_CREDITS.md');
  });
});
