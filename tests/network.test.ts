import { describe, expect, it, vi } from 'vitest';
import { isLoopbackHost, isPrivateHost, joinUrlForRoom, parseJoinOrigin, resolveJoinBaseUrl } from '../server/src/network.ts';

describe('join URL helpers', () => {
  it('detects loopback and private hosts', () => {
    expect(isLoopbackHost('localhost:3000')).toBe(true);
    expect(isPrivateHost('192.168.1.20:3000')).toBe(true);
    expect(isPrivateHost('abcd.trycloudflare.com')).toBe(false);
  });

  it('builds a phone join URL', () => {
    expect(joinUrlForRoom('http://192.168.0.10:3000', 'ABCD')).toBe('http://192.168.0.10:3000/join/ABCD');
  });

  it('uses configured origins and requires bare HTTP(S) origins for overrides', () => {
    vi.stubEnv('PUBLIC_URL', 'https://phone.example/');
    try {
      expect(resolveJoinBaseUrl(3000)).toBe('https://phone.example');
      expect(resolveJoinBaseUrl(3000, 'http://192.168.1.20:3000')).toBe('http://192.168.1.20:3000');
      for (const invalid of ['ftp://phone.example', 'https://user@phone.example', 'https://phone.example/join/ABCD']) {
        expect(() => parseJoinOrigin(invalid)).toThrow(/origin/i);
      }
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
