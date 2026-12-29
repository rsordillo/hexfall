#!/usr/bin/env node
/**
 * Refresh the Pointless category bank from 12 months of English Wikipedia pageviews.
 *
 *   node scripts/build-pointless-source.py   # optional: rebuild closed lists
 *   node scripts/build-pointless-bank.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = path.join(ROOT, 'scripts/pointless-source.json');
const OUT = path.join(ROOT, 'server/src/game/pointlessBank.json');
const CACHE = path.join(ROOT, 'scripts/.pointless-pageview-cache.json');
const UA = 'HexpulsionObscureBank/1.0 (https://github.com/rsordillo/hexpulsion; educational party game)';

function monthStamp(date) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  return `${y}${m}0100`;
}

function pageviewWindow(now = new Date()) {
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const start = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() - 12, 1));
  return { start: monthStamp(start), end: monthStamp(end) };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function encodeArticle(title) {
  return encodeURIComponent(title.replace(/ /g, '_'));
}

async function fetchViews(article, start, end, cache) {
  if (cache[article] != null) return cache[article];
  const url = `https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia/all-access/user/${encodeArticle(article)}/monthly/${start}/${end}`;
  let delay = 800;
  for (let attempt = 0; attempt < 8; attempt++) {
    const response = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
    if (response.status === 404) {
      cache[article] = 0;
      return 0;
    }
    if (response.status === 429 || response.status >= 500) {
      const retryHeader = response.headers.get('retry-after');
      const retryAfter = retryHeader == null || retryHeader === '' ? NaN : Number(retryHeader);
      await sleep(Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : delay);
      delay = Math.min(delay * 2, 12_000);
      continue;
    }
    if (!response.ok) {
      throw new Error(`Pageviews ${response.status} for ${article}`);
    }
    const body = await response.json();
    const views = (body.items ?? []).reduce((sum, item) => sum + (item.views ?? 0), 0);
    cache[article] = views;
    return views;
  }
  throw new Error(`Rate-limited fetching ${article}`);
}

function normalizeScores(views) {
  if (views.length === 0) return [];
  const logs = views.map((value) => Math.log(Math.max(0, value) + 1));
  const min = Math.min(...logs);
  const max = Math.max(...logs);
  const span = Math.max(1e-9, max - min);
  const scores = logs.map((value) => Math.round(((value - min) / span) * 90));
  if (Math.min(...scores) > 0) scores[scores.indexOf(Math.min(...scores))] = 0;
  return scores.map((score) => Math.max(0, Math.min(100, score)));
}

async function mapPool(items, limit, worker) {
  const out = new Array(items.length);
  let next = 0;
  async function run() {
    while (next < items.length) {
      const index = next++;
      out[index] = await worker(items[index], index);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, run));
  return out;
}

async function main() {
  if (!fs.existsSync(SOURCE)) {
    throw new Error('Missing scripts/pointless-source.json - run python3 scripts/build-pointless-source.py first');
  }
  const source = JSON.parse(fs.readFileSync(SOURCE, 'utf8'));
  const { start, end } = pageviewWindow();
  const cached = fs.existsSync(CACHE) ? JSON.parse(fs.readFileSync(CACHE, 'utf8')) : {};
  const cache = cached.start === start && cached.end === end && cached.views ? cached.views : {};
  const articles = [...new Set(source.categories.flatMap((category) => category.answers.map((answer) => answer.wiki)))];
  console.log(`Fetching ${articles.length} Wikipedia articles for ${start}–${end}`);
  let done = 0;
  await mapPool(articles, 2, async (article) => {
    await fetchViews(article, start, end, cache);
    done += 1;
    if (done % 25 === 0 || done === articles.length) {
      fs.writeFileSync(CACHE, JSON.stringify({ start, end, views: cache }));
      console.log(`  ${done}/${articles.length}`);
    }
    await sleep(120);
  });
  fs.writeFileSync(CACHE, JSON.stringify({ start, end, views: cache }));

  const categories = source.categories.map((category) => {
    const views = category.answers.map((answer) => cache[answer.wiki] ?? 0);
    const scores = normalizeScores(views);
    return {
      id: category.id,
      prompt: category.prompt,
      domain: category.domain,
      answers: category.answers.map((answer, index) => ({
        canonical: answer.canonical,
        aliases: answer.aliases ?? [],
        wiki: answer.wiki,
        views: views[index],
        score: scores[index],
      })),
    };
  });

  const bank = {
    generatedAt: new Date().toISOString(),
    pageviews: {
      start,
      end,
      source: 'https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia/all-access/user',
    },
    categories,
  };
  fs.writeFileSync(OUT, JSON.stringify(bank, null, 2) + '\n');
  console.log(`Wrote ${OUT} (${categories.length} categories)`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
