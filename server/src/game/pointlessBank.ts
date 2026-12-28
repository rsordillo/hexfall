import type { Rng } from './rng.ts';
import bankFile from './pointlessBank.json' with { type: 'json' };
import {
  matchPointlessInput,
  normalizePointlessInput,
  pointlessExamples,
  scorePointlessAnswer,
  type PointlessCategory,
} from '../../../shared/pointless.ts';
import { enrichPointlessCategory } from '../../../shared/pointlessAliases.ts';

export type { PointlessCategory };
export { matchPointlessInput, normalizePointlessInput, scorePointlessAnswer, pointlessExamples };

export const POINTLESS_BANK = (bankFile as { categories: PointlessCategory[] }).categories.map(enrichPointlessCategory);

export function pickPointless(rng: Rng, used: Set<string>): PointlessCategory {
  const unused = POINTLESS_BANK.filter((category) => !used.has(category.id));
  const pool = unused.length > 0 ? unused : POINTLESS_BANK;
  return rng.pick(pool);
}

export function pointlessCategoryById(id: string): PointlessCategory | undefined {
  return POINTLESS_BANK.find((category) => category.id === id);
}

export function publicPointlessCategory(category: PointlessCategory): { id: string; prompt: string; domain: string[] } {
  return { id: category.id, prompt: category.prompt, domain: [...category.domain] };
}

export function botPointlessAnswer(rng: Rng, category: PointlessCategory): string {
  if (rng.next() < 0.08) {
    const decoys = category.domain.filter((entry) => !category.answers.some((answer) => answer.canonical === entry));
    if (decoys.length > 0) return rng.pick(decoys);
  }
  const ranked = [...category.answers].sort((a, b) => a.score - b.score);
  const roll = rng.next();
  if (roll < 0.18) return rng.pick(ranked.slice(0, Math.max(1, Math.ceil(ranked.length * 0.25)))).canonical;
  if (roll < 0.7) return rng.pick(ranked.slice(Math.floor(ranked.length * 0.25), Math.max(1, Math.ceil(ranked.length * 0.75)))).canonical;
  return rng.pick(ranked.slice(Math.floor(ranked.length * 0.7))).canonical;
}

export function pointlessRevealMs(playerCount: number): number {
  return Math.max(1, playerCount) * 2800 + 4800;
}
