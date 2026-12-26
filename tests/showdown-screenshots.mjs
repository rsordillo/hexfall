import { chromium } from 'playwright';
import fs from 'node:fs';

const BASE = 'http://127.0.0.1:3000';
const OUT = '/opt/cursor/artifacts';
fs.mkdirSync(OUT, { recursive: true });

async function clickIf(page, name, exact = false) {
  const btn = page.getByRole('button', { name, exact });
  if (await btn.count()) {
    await btn.first().click({ timeout: 700 }).catch(() => {});
    return true;
  }
  return false;
}

async function finishOnboarding(page) {
  for (let i = 0; i < 12; i++) {
    if (await page.getByRole('button', { name: 'Ready', exact: true }).count()) return;
    if (await clickIf(page, 'Skip', true)) continue;
    if (await clickIf(page, "Let's Play")) continue;
    if (await clickIf(page, 'Next', true)) continue;
    await page.waitForTimeout(100);
  }
}

async function joinPhone(browser, roomCode, name) {
  const phone = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await phone.goto(`${BASE}/join/${roomCode}`, { waitUntil: 'domcontentloaded' });
  await phone.getByPlaceholder('Your name').fill(name);
  await phone.getByRole('button', { name: '19-35' }).click();
  await phone.getByRole('button', { name: 'Join', exact: true }).click();
  await finishOnboarding(phone);
  const ready = phone.getByRole('button', { name: 'Ready', exact: true });
  if (await ready.count()) await ready.click();
  return phone;
}

async function actPhone(page) {
  if (await clickIf(page, 'Got it')) return;
  if (await clickIf(page, 'Continue', true)) return;
  if (await clickIf(page, 'Ready for Next Round')) return;
  if (await clickIf(page, 'Ready', true)) return;
  if (await clickIf(page, 'Start', true)) return;
  if (await clickIf(page, 'Fight', true)) return;
  if (await clickIf(page, 'Stay', true)) return;
  if (await clickIf(page, 'Split', true)) return;
  if (await clickIf(page, 'Rock', true)) return;
  if (await clickIf(page, 'Drop')) return;
  if (await clickIf(page, 'Stop', true)) return;
  const any = page.locator('section.card button, button.aspect-square');
  if (await any.count()) await any.nth(0).click({ timeout: 400 }).catch(() => {});
}

async function openHost(browser, width = 1280) {
  const host = await (await browser.newContext({ viewport: { width, height: 800 } })).newPage();
  await host.goto(`${BASE}/host`, { waitUntil: 'domcontentloaded' });
  await host.evaluate(() => sessionStorage.clear());
  await host.goto(`${BASE}/host`, { waitUntil: 'domcontentloaded' });
  await host.waitForSelector('text=Fill bots', { timeout: 15000 });
  return host;
}

const browser = await chromium.launch();
const host = await openHost(browser, 1280);
const roomA = (await host.locator('h1').innerText()).trim();
const phone = await joinPhone(browser, roomA, 'Rae');
await host.getByRole('button', { name: 'Fill bots' }).click();
await host.waitForTimeout(400);
if (await host.getByRole('button', { name: 'Start', exact: true }).count()) {
  await host.getByRole('button', { name: 'Start', exact: true }).click().catch(() => {});
}

let capturedJoin = false;
let capturedHost = false;
for (let i = 0; i < 280; i++) {
  await actPhone(phone);
  if (i % 6 === 5) {
    if (!(await clickIf(host, 'Continue', true))) await clickIf(host, 'Skip', true);
  }
  const fallen = await host.getByText(/fallen/i).count();
  const duel = await host.locator('[data-duel-card="true"]').count();
  const over = await host.getByRole('button', { name: 'Play again' }).count();
  if (!capturedHost && duel && fallen && !over) {
    await host.locator('[data-duel-card="true"]').first().scrollIntoViewIfNeeded().catch(() => {});
    await host.screenshot({ path: `${OUT}/host_duel_fallen_1280.png`, fullPage: true });
    capturedHost = true;
  }
  if (!capturedJoin && (await phone.locator('svg[aria-label="Move map"]').count()) && (await phone.getByText(/fallen/i).count())) {
    const clues = phone.getByRole('button', { name: /Clues/ });
    if (await clues.count()) await clues.first().click().catch(() => {});
    await phone.screenshot({ path: `${OUT}/join_move_you_fallen_clues_390.png`, fullPage: true });
    capturedJoin = true;
  }
  if (capturedJoin && capturedHost) break;
  await host.waitForTimeout(150);
}

const hostB = await openHost(browser, 1280);
const roomB = (await hostB.locator('h1').innerText()).trim();
const duo = [await joinPhone(browser, roomB, 'Nia'), await joinPhone(browser, roomB, 'Omar')];
if (await hostB.getByRole('button', { name: 'Start', exact: true }).count()) {
  await hostB.getByRole('button', { name: 'Start', exact: true }).click().catch(() => {});
}

let capturedShowdown = false;
for (let i = 0; i < 320; i++) {
  for (const p of duo) await actPhone(p);
  const showdown = await hostB.locator('[data-showdown="true"]').count();
  const liveGame = await hostB.locator('[data-live-game]').count();
  if (showdown && liveGame) {
    await hostB.screenshot({ path: `${OUT}/host_showdown_1280.png`, fullPage: true });
    await hostB.setViewportSize({ width: 1440, height: 900 });
    await hostB.waitForTimeout(250);
    await hostB.screenshot({ path: `${OUT}/host_showdown_1440.png`, fullPage: true });
    capturedShowdown = true;
    break;
  }
  if (!showdown && i % 5 === 4) {
    if (!(await clickIf(hostB, 'Continue', true))) await clickIf(hostB, 'Skip', true);
  }
  await hostB.waitForTimeout(140);
}

await browser.close();
console.log(JSON.stringify({ roomA, roomB, capturedJoin, capturedHost, capturedShowdown }));
