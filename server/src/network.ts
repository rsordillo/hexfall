import os from 'node:os';
export interface HeaderBag {
  headers: Record<string, string | string[] | undefined>;
  secure?: boolean;
  protocol?: string;
}

const PREFER = /^(en0|en1|eth0|wlan0|wlan1|wi-?fi|enp|wlp|eno)/i;
const DEPRIORITIZE = /(vpn|docker|br-|veth|tun|tap|tailscale|utun|wg|hamachi|virtual|vbox|vmnet|zt|nordlynx|proton|wireguard|cni|flannel|kube)/i;

export interface LanCandidate {
  iface: string;
  address: string;
  score: number;
}

function scoreCandidate(iface: string, address: string): number {
  let score = 0;
  if (PREFER.test(iface)) score += 50;
  if (DEPRIORITIZE.test(iface)) score -= 120;
  if (address.startsWith('192.168.')) score += 25;
  else if (address.startsWith('10.')) score += 12;
  else if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(address)) score += 8;
  if (address.startsWith('100.')) score -= 40; // CGNAT / Tailscale-like
  return score;
}

export function listLanCandidates(): LanCandidate[] {
  const nets = os.networkInterfaces();
  const out: LanCandidate[] = [];
  for (const [iface, addrs] of Object.entries(nets)) {
    if (!addrs) continue;
    for (const addr of addrs) {
      const family = String(addr.family) === 'IPv4' || String(addr.family) === '4';
      if (!family || addr.internal) continue;
      out.push({ iface, address: addr.address, score: scoreCandidate(iface, addr.address) });
    }
  }
  return out.sort((a, b) => b.score - a.score || a.address.localeCompare(b.address));
}

export function detectLanIPv4(): string | null {
  return listLanCandidates()[0]?.address ?? null;
}

export function isLoopbackHost(host: string): boolean {
  const hostname = host.split(':')[0]?.replace(/^\[|\]$/g, '').toLowerCase() ?? '';
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1' || hostname === '0.0.0.0';
}

export function isPrivateHost(host: string): boolean {
  const hostname = host.split(':')[0]?.replace(/^\[|\]$/g, '') ?? '';
  return (
    isLoopbackHost(host) ||
    hostname.startsWith('192.168.') ||
    hostname.startsWith('10.') ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(hostname)
  );
}

export function requestOrigin(req: HeaderBag): string | null {
  const xfHost = headerValue(req.headers['x-forwarded-host']);
  const host = xfHost || headerValue(req.headers.host);
  if (!host) return null;
  const xfProto = headerValue(req.headers['x-forwarded-proto']);
  const proto = xfProto || (req.secure ? 'https' : 'http');
  return `${proto}://${host}`.replace(/\/$/, '');
}

export function resolveJoinBaseUrl(req: HeaderBag | null, port: number, override?: string | null): string {
  if (override) return override.replace(/\/$/, '');
  const envUrl = process.env.PUBLIC_URL?.trim();
  if (envUrl) return envUrl.replace(/\/$/, '');
  if (req) {
    const origin = requestOrigin(req);
    const host = headerValue(req.headers['x-forwarded-host']) || headerValue(req.headers.host) || '';
    if (origin && host && !isLoopbackHost(host)) return origin;
  }
  const lan = detectLanIPv4();
  if (lan) return `http://${lan}:${port}`;
  return `http://localhost:${port}`;
}

export function joinUrlForRoom(base: string, roomCode: string): string {
  return `${base.replace(/\/$/, '')}/join/${roomCode}`;
}

function headerValue(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}
