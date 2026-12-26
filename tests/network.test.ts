import { describe, expect, it } from 'vitest';
import { isLoopbackHost, isPrivateHost, joinUrlForRoom } from '../server/src/network.ts';

describe('join URL helpers', () => {
  it('detects loopback and private hosts', () => {
    expect(isLoopbackHost('localhost:3000')).toBe(true);
    expect(isPrivateHost('192.168.1.20:3000')).toBe(true);
    expect(isPrivateHost('abcd.trycloudflare.com')).toBe(false);
  });

  it('builds a phone join URL', () => {
    expect(joinUrlForRoom('http://192.168.0.10:3000', 'ABCD')).toBe('http://192.168.0.10:3000/join/ABCD');
  });
});
