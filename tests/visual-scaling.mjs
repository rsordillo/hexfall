import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const BASE = process.env.HEXFALL_BASE ?? 'http://127.0.0.1:3000';
const OUT = '/opt/cursor/artifacts';
fs.mkdirSync(OUT, { recursive: true });

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

async function joinPlayer(page, name, { captureOnboarding = false } = {}) {
  await page.getByPlaceholder('Your name').fill(name);
  await page.getByRole('button', { name: '19-35' }).click();
  await page.getByRole('button', { name: 'Join', exact: true }).click();
  await page.getByRole('button', { name: 'Next' }).click();
  if (captureOnboarding) {
    await page.getByRole('button', { name: 'Back' }).click();
    await page.getByRole('heading', { name: 'Move & Gather' }).waitFor();
    await page.screenshot({ path: path.join(OUT, 'join_onboarding_back_390.png'), fullPage: true });
    await page.getByRole('button', { name: 'Next' }).click();
  }
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('heading', { name: 'Unlock Powers' }).waitFor();
  if (captureOnboarding) {
    await page.screenshot({ path: path.join(OUT, 'join_onboarding_powers_390.png'), fullPage: true });
  }
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Join Lobby' }).click();
  await page.getByText(name).waitFor({ timeout: 8000 });
}

async function skipUntil(host, pred, label, steps = 24) {
  for (let i = 0; i < steps; i++) {
    const text = await host.locator('header').innerText();
    if (pred(text)) return text;
    const skip = host.getByRole('button', { name: 'Skip' });
    if (await skip.count()) await skip.click().catch(() => {});
    await host.waitForTimeout(250);
  }
  throw new Error(`Timed out waiting for ${label}. Header: ${await host.locator('header').innerText()}`);
}

const browser = await chromium.launch({ headless: true });
const host = await (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
await host.goto(`${BASE}/host`, { waitUntil: 'networkidle' });
await host.locator('h1').waitFor();
const roomCode = (await host.locator('h1').innerText()).trim();

const phones = [];
for (const name of ['Alex', 'Blair', 'Casey']) {
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await page.goto(`${BASE}/join/${roomCode}`, { waitUntil: 'networkidle' });
  await joinPlayer(page, name, { captureOnboarding: name === 'Alex' });
  phones.push(page);
}

await host.getByText('Alex').waitFor();
await host.getByRole('button', { name: 'Start' }).click();
for (const phone of phones) {
  await phone.getByRole('button', { name: 'Got it' }).click();
}
await skipUntil(host, (text) => text.includes('Movement'), 'round 1 movement');

const activeHexes = await host.locator('svg [data-hex]').evaluateAll((nodes) =>
  nodes.filter((n) => n.getAttribute('opacity') !== '0.7' && !n.textContent?.includes('·')).length,
);
assert(activeHexes <= 8, `Expected a 7-hex small-group board, saw about ${activeHexes} active hexes`);

const danger = host.locator('[data-danger="true"]');
assert((await danger.count()) > 0, 'Host board is missing red-outlined Danger tiles');
assert(await host.getByLabel('Craft key').count(), 'Craft Key card missing on /host');
assert(await host.getByText('Double Move').count(), 'Craft Key is missing Double Move');
await host.screenshot({ path: path.join(OUT, 'host_7hex_danger_craftkey_1080p.png'), fullPage: true });

assert(await phones[0].getByLabel('Powers').count(), 'Phone Powers bar missing');
await phones[0].screenshot({ path: path.join(OUT, 'join_7hex_move_390.png'), fullPage: true });
await phones[0].screenshot({ path: path.join(OUT, 'join_powers_bar_390.png'), fullPage: true });

await skipUntil(host, (text) => text.includes('Movement') && text.includes('· 2'), 'round 2 movement');
await host.getByText('Tiles cracking this round').waitFor({ timeout: 5000 });
assert((await host.locator('[data-cracking="true"]').count()) > 0, 'Host board is missing cracking tiles');
await host.screenshot({ path: path.join(OUT, 'host_cracking_craftkey_1080p.png'), fullPage: true });

const moveMap = phones[0].locator('svg[aria-label="Move map"]');
await moveMap.waitFor({ timeout: 5000 });
assert((await phones[0].locator('[data-cracking="true"]').count()) > 0, 'Phone Move map is missing cracking tiles');
await phones[0].screenshot({ path: path.join(OUT, 'join_cracking_move_390.png'), fullPage: true });

await phones[0].getByRole('button', { name: 'Map' }).click();
await phones[0].getByRole('heading', { name: 'Map' }).waitFor();
await phones[0].screenshot({ path: path.join(OUT, 'join_cracking_overlay_390.png'), fullPage: true });

await phones[0].getByRole('button', { name: 'Close' }).click();
for (let i = 0; i < 30; i++) {
  const trivia = phones[0].getByText(/Q[12] \/ 2/);
  const estimate = phones[0].getByRole('heading', { name: 'Close Enough' });
  if (await trivia.count()) {
    await phones[0].screenshot({ path: path.join(OUT, 'join_trivia_q_390.png'), fullPage: true });
    break;
  }
  if (await estimate.count()) {
    await phones[0].screenshot({ path: path.join(OUT, 'join_estimate_390.png'), fullPage: true });
    break;
  }
  for (const phone of phones) {
    const stay = phone.getByRole('button', { name: 'Stay', exact: true });
    if (await stay.count()) await stay.click().catch(() => {});
    const open = phone.getByRole('button', { name: 'Open' });
    if (await open.count()) await open.click().catch(() => {});
    const fight = phone.getByRole('button', { name: 'Fight' });
    if (await fight.count()) await fight.click().catch(() => {});
    const ready = phone.getByRole('button', { name: 'Ready for Next Round' });
    if (await ready.count()) await ready.click().catch(() => {});
  }
  const skip = host.getByRole('button', { name: 'Skip' });
  if (await skip.count()) await skip.click().catch(() => {});
  await host.waitForTimeout(250);
}

const craftBox = await host.getByLabel('Craft key').boundingBox();
assert(craftBox && craftBox.width > 200 && craftBox.height > 30, `Craft Key is cramped: ${JSON.stringify(craftBox)}`);
const hostScroll = await host.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
assert(hostScroll < 80, `Host 1080p layout requires scrolling (${hostScroll}px)`);

console.log(JSON.stringify({
  ok: true,
  roomCode,
  screenshots: [
    'host_7hex_danger_craftkey_1080p.png',
    'host_cracking_craftkey_1080p.png',
    'join_7hex_move_390.png',
    'join_powers_bar_390.png',
    'join_cracking_move_390.png',
    'join_cracking_overlay_390.png',
    'join_onboarding_back_390.png',
    'join_onboarding_powers_390.png',
  ],
}, null, 2));
await browser.close();
