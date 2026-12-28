export interface PointlessAnswerRecord {
  canonical: string;
  aliases: string[];
  score: number;
  wiki: string;
  views: number;
}

export interface PointlessCategory {
  id: string;
  prompt: string;
  answers: PointlessAnswerRecord[];
  domain: string[];
}

export interface PointlessBankFile {
  generatedAt: string;
  pageviews: { start: string; end: string; source: string };
  categories: PointlessCategory[];
}

export type PointlessMatch =
  | { kind: 'exact'; canonical: string }
  | { kind: 'suggest'; suggestion: string; distance: number }
  | { kind: 'none' };

export function normalizePointlessInput(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/^the\s+/, '')
    .replace(/\s+/g, ' ');
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let last = i - 1;
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const next = a[i - 1] === b[j - 1] ? last : Math.min(last, prev[j]!, prev[j - 1]!) + 1;
      last = prev[j]!;
      prev[j] = next;
    }
  }
  return prev[b.length]!;
}

export function fuzzyDistanceLimit(value: string): number {
  const compact = value.replace(/\s+/g, '');
  if (compact.length >= 5) return 2;
  if (compact.length === 4) return 1;
  return 0;
}

function tokens(value: string): string[] {
  return value.split(' ').filter(Boolean);
}

function prefixOrTokenClose(input: string, candidate: string): boolean {
  if (input.length >= 4 && (candidate.startsWith(input) || input.startsWith(candidate))) return true;
  const inputTokens = tokens(input);
  const candidateTokens = tokens(candidate);
  if (inputTokens.length === 0 || candidateTokens.length === 0) return false;
  if (inputTokens.length === 1 && candidateTokens.some((token) => token === inputTokens[0] && token.length >= 4)) {
    return true;
  }
  if (candidateTokens.length === 1 && inputTokens.some((token) => token === candidateTokens[0] && token.length >= 4)) {
    return true;
  }
  return false;
}

export function domainDistance(input: string, candidate: string): number {
  const a = normalizePointlessInput(input);
  const b = normalizePointlessInput(candidate);
  if (!a || !b) return Number.POSITIVE_INFINITY;
  if (a === b) return 0;
  const direct = levenshtein(a, b);
  const compact = levenshtein(a.replace(/\s+/g, ''), b.replace(/\s+/g, ''));
  return Math.min(direct, compact);
}

export function isCloseDomainMatch(input: string, candidate: string): boolean {
  const a = normalizePointlessInput(input);
  const b = normalizePointlessInput(candidate);
  if (!a || !b) return false;
  if (a === b) return true;
  const distance = domainDistance(a, b);
  const longest = Math.max(a.replace(/\s+/g, '').length, b.replace(/\s+/g, '').length);
  const limit = Math.max(
    fuzzyDistanceLimit(a),
    fuzzyDistanceLimit(b),
    longest >= 10 ? 4 : longest >= 8 ? 3 : 0,
  );
  if (distance <= limit) return true;
  return prefixOrTokenClose(a, b) && distance <= Math.max(limit, 3);
}

export function closestDomainMatch(input: string, pool: string[]): { suggestion: string; distance: number } | null {
  const normalized = normalizePointlessInput(input);
  if (!normalized) return null;
  let best: { suggestion: string; distance: number } | null = null;
  for (const entry of pool) {
    if (!isCloseDomainMatch(normalized, entry)) continue;
    const distance = domainDistance(normalized, entry);
    if (!best || distance < best.distance || (distance === best.distance && entry.length < best.suggestion.length)) {
      best = { suggestion: entry, distance };
    }
  }
  return best;
}

export function aliasIndex(category: Pick<PointlessCategory, 'answers'>): Map<string, string> {
  const index = new Map<string, string>();
  for (const answer of category.answers) {
    index.set(normalizePointlessInput(answer.canonical), answer.canonical);
    for (const alias of answer.aliases) {
      const key = normalizePointlessInput(alias);
      if (key && !index.has(key)) index.set(key, answer.canonical);
    }
  }
  return index;
}

const GENERIC_POINTLESS_TOKENS = new Set([
  'road', 'street', 'park', 'central', 'circus', 'gate', 'town', 'city', 'north', 'south',
  'east', 'west', 'the', 'and', 'of', 'saint', 'st', 'new', 'lake', 'ocean', 'mount',
  'united', 'great', 'station', 'tube', 'line', 'part', 'king', 'queen', 'lord', 'sir',
]);

function uniqueStrongMatches(
  normalized: string,
  category: Pick<PointlessCategory, 'answers' | 'domain'>,
): string[] {
  if (normalized.length < 4) return [];
  const aliases = aliasIndex(category);
  const hits = new Set<string>();
  const consider = (label: string, canonical: string) => {
    const key = normalizePointlessInput(label);
    if (!key) return;
    if (key === normalized) {
      hits.add(canonical);
      return;
    }
    if (key.startsWith(normalized) || (normalized.startsWith(key) && key.length >= 4)) {
      hits.add(canonical);
      return;
    }
    const keyTokens = tokens(key);
    if (tokens(normalized).length === 1 && keyTokens.includes(normalized) && !GENERIC_POINTLESS_TOKENS.has(normalized)) {
      hits.add(canonical);
    }
  };
  for (const answer of category.answers) {
    consider(answer.canonical, answer.canonical);
    for (const alias of answer.aliases) consider(alias, answer.canonical);
  }
  for (const entry of category.domain) {
    const canonical = aliases.get(normalizePointlessInput(entry)) ?? entry;
    consider(entry, canonical);
  }
  return [...hits];
}

export function matchPointlessInput(
  raw: string,
  category: Pick<PointlessCategory, 'answers' | 'domain'>,
): PointlessMatch {
  const normalized = normalizePointlessInput(raw);
  if (!normalized) return { kind: 'none' };
  const aliases = aliasIndex(category);
  const exact = aliases.get(normalized);
  if (exact) return { kind: 'exact', canonical: exact };
  const strong = uniqueStrongMatches(normalized, category);
  if (strong.length === 1) {
    const canonical = strong[0]!;
    if (aliases.get(normalizePointlessInput(canonical)) || category.answers.some((answer) => answer.canonical === canonical)) {
      return { kind: 'exact', canonical: aliases.get(normalizePointlessInput(canonical)) ?? canonical };
    }
    return { kind: 'suggest', suggestion: canonical, distance: domainDistance(normalized, canonical) };
  }
  const pool = [...new Set([...category.domain, ...category.answers.flatMap((answer) => [answer.canonical, ...answer.aliases])])];
  const close = closestDomainMatch(normalized, pool);
  if (!close) return { kind: 'none' };
  const suggestedCanonical = aliases.get(normalizePointlessInput(close.suggestion)) ?? close.suggestion;
  if (normalizePointlessInput(suggestedCanonical) === normalized) {
    return { kind: 'exact', canonical: aliases.get(normalized) ?? suggestedCanonical };
  }
  return { kind: 'suggest', suggestion: suggestedCanonical, distance: close.distance };
}

export function scorePointlessAnswer(
  raw: string,
  category: Pick<PointlessCategory, 'answers' | 'domain'>,
  acceptedSuggestion?: string | null,
): { score: number; canonical: string | null; display: string; correctedFrom: string | null; valid: boolean } {
  const typed = raw.trim();
  const chosen = (acceptedSuggestion ?? typed).trim();
  const match = matchPointlessInput(chosen, category);
  const canonical = match.kind === 'exact'
    ? match.canonical
    : match.kind === 'suggest' && acceptedSuggestion
      ? (aliasIndex(category).get(normalizePointlessInput(match.suggestion)) ?? null)
      : aliasIndex(category).get(normalizePointlessInput(chosen)) ?? null;
  const record = canonical ? category.answers.find((answer) => answer.canonical === canonical) : undefined;
  if (!record) {
    return { score: 100, canonical: null, display: chosen || typed, correctedFrom: null, valid: false };
  }
  const correctedFrom = typed && normalizePointlessInput(typed) !== normalizePointlessInput(record.canonical) ? typed : null;
  return {
    score: record.score,
    canonical: record.canonical,
    display: record.canonical,
    correctedFrom,
    valid: true,
  };
}

export function pointlessExamples(category: Pick<PointlessCategory, 'answers'>, count = 3): string[] {
  return [...category.answers]
    .filter((answer) => answer.score === 0)
    .sort((a, b) => a.views - b.views || a.canonical.localeCompare(b.canonical))
    .slice(0, count)
    .map((answer) => answer.canonical);
}

export function normalizeCategoryScores(views: number[]): number[] {
  if (views.length === 0) return [];
  const logs = views.map((value) => Math.log((Number.isFinite(value) ? Math.max(0, value) : 0) + 1));
  const min = Math.min(...logs);
  const max = Math.max(...logs);
  const span = Math.max(1e-9, max - min);
  const scores = logs.map((value) => Math.round(((value - min) / span) * 90));
  const lowest = Math.min(...scores);
  if (lowest > 0) {
    const minIndex = scores.indexOf(lowest);
    scores[minIndex] = 0;
  }
  return scores.map((score) => Math.max(0, Math.min(100, score)));
}
