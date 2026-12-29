import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const BASE = process.env.HEXPULSION_BASE ?? 'http://127.0.0.1:3000';
const OUT = '/opt/cursor/artifacts';
fs.mkdirSync(OUT, { recursive: true });

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

async function joinPlayer(page, name, emoji) {
  await page.getByPlaceholder('Your name').fill(name);
  await page.getByRole('button', { name: emoji }).click();
  await page.getByRole('button', { name: '19-35' }).click();
  await page.getByRole('button', { name: 'Join', exact: true }).click();
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Join Lobby' }).click();
  await page.getByText(name).waitFor({ timeout: 8000 });
}

async function clickIfVisible(page, name) {
  const btn = page.getByRole('button', { name, exact: true });
  if (await btn.count()) {
    try {
      await btn.first().click({ timeout: 800 });
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

async function actPlayer(page) {
  if (await clickIfVisible(page, 'Got it')) return;
  if (await clickIfVisible(page, 'Ready for Next Round')) return;
  if (await clickIfVisible(page, 'Ready')) return;
  if (await clickIfVisible(page, 'Stay')) return;
  if (await clickIfVisible(page, 'Skip')) return;
  if (await clickIfVisible(page, 'Truce')) return;
  if (await clickIfVisible(page, 'Stop')) return;
  const go = page.getByRole('button', { name: /Wait|Go/ });
  if (await go.count()) {
    const text = await go.first().innerText();
    if (text.includes('Go')) await go.first().click();
    return;
  }
  const heading = page.getByText('Trivia');
  if (await heading.count()) {
    const options = page.locator('button.btn');
    if (await options.count()) await options.first().click();
  }
}

const browser = await chromium.launch({ headless: true });
const hostCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const host = await hostCtx.newPage();
await host.goto(`${BASE}/host`, { waitUntil: 'networkidle' });
await host.locator('h1').waitFor({ timeout: 10000 });
const roomCode = (await host.locator('h1').innerText()).trim();
assert(/^[A-Z]{4}$/.test(roomCode), `Bad room code ${roomCode}`);
await host.screenshot({ path: path.join(OUT, 'host_lobby_qr.png'), fullPage: true });

const landing = await hostCtx.newPage();
await landing.goto(`${BASE}/`, { waitUntil: 'networkidle' });
await landing.getByText('Hexpulsion').waitFor();
await landing.screenshot({ path: path.join(OUT, 'landing.png'), fullPage: true });
await landing.close();

const redirect = await hostCtx.newPage();
await redirect.goto(`${BASE}/?room=${roomCode}`, { waitUntil: 'networkidle' });
assert(redirect.url().includes(`/join/${roomCode}`), `Redirect failed: ${redirect.url()}`);
await redirect.close();

const names = [
  ['Alex', '🦊'],
  ['Blair', '🐻'],
  ['Casey', '🐼'],
];
const players = [];
for (const [name, emoji] of names) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/join/${roomCode}`, { waitUntil: 'networkidle' });
  await joinPlayer(page, name, emoji);
  players.push({ ctx, page, name });
}

await host.getByText('Alex').waitFor();
await host.getByText('Blair').waitFor();
await host.getByText('Casey').waitFor();
await host.screenshot({ path: path.join(OUT, 'host_lobby_roster.png'), fullPage: true });
await players[0].page.screenshot({ path: path.join(OUT, 'phone_lobby.png'), fullPage: true });

const startBtn = host.getByRole('button', { name: 'Start' });
await startBtn.waitFor();
if (await startBtn.isDisabled()) {
  throw new Error(`Start disabled. Host text:\n${await host.locator('body').innerText()}`);
}
await startBtn.click();
try {
  await players[0].page.getByText(/Murderer|Survivor/).waitFor({ timeout: 8000 });
} catch (err) {
  throw new Error(`Role reveal missing.\nHOST:\n${await host.locator('body').innerText()}\nPHONE:\n${await players[0].page.locator('body').innerText()}\n${err}`);
}
await players[0].page.screenshot({ path: path.join(OUT, 'phone_role_reveal.png'), fullPage: true });
await host.screenshot({ path: path.join(OUT, 'host_board.png'), fullPage: true });

for (let i = 0; i < 40; i++) {
  for (const p of players) await actPlayer(p.page);
  const phase = await host.locator('header').innerText();
  if (phase.includes('Movement') && i === 8) {
    await host.screenshot({ path: path.join(OUT, 'host_movement_map.png'), fullPage: true });
    await players[0].page.screenshot({ path: path.join(OUT, 'phone_movement.png'), fullPage: true });
    await players[0].page.getByRole('button', { name: 'Map' }).click();
    await players[0].page.getByText('Map').waitFor();
    await players[0].page.screenshot({ path: path.join(OUT, 'phone_map_overlay.png'), fullPage: true });
    await players[0].page.getByRole('button', { name: 'Close' }).click();
  }
  if (phase.includes('Play') && i === 12) {
    await host.screenshot({ path: path.join(OUT, 'host_minigames.png'), fullPage: true });
    await players[0].page.screenshot({ path: path.join(OUT, 'phone_minigame.png'), fullPage: true });
  }
  if (phase.includes('Done')) break;
  await host.waitForTimeout(400);
}

const hostBody = await host.locator('body').innerText();
assert(
  hostBody.includes('Movement') || hostBody.includes('Summary') || hostBody.includes('Play') || hostBody.includes('Done'),
  'Host never left lobby',
);
assert(!hostBody.toLowerCase().includes('murdererid'), 'Host leaked murdererId');

await players[1].page.reload({ waitUntil: 'networkidle' });
await players[1].page.getByText('Blair').waitFor({ timeout: 8000 });
await players[1].page.screenshot({ path: path.join(OUT, 'phone_reconnect.png'), fullPage: true });

await host.reload({ waitUntil: 'networkidle' });
await host.getByText(roomCode).waitFor({ timeout: 8000 });
await host.screenshot({ path: path.join(OUT, 'host_after_refresh.png'), fullPage: true });

console.log(JSON.stringify({ ok: true, roomCode, hostSnippet: hostBody.slice(0, 400) }, null, 2));
await browser.close();
