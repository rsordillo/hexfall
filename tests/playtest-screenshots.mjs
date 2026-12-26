import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const BASE = 'http://127.0.0.1:3000';
const OUT = '/opt/cursor/artifacts';
fs.mkdirSync(OUT, { recursive: true });

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

async function clickIf(page, name, exact = false) {
  const btn = page.getByRole('button', { name, exact });
  if (await btn.count()) {
    await btn.first().click({ timeout: 1500 }).catch(() => {});
    return true;
  }
  return false;
}

async function joinPhone(browser, roomCode, name) {
  const phone = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await phone.goto(`${BASE}/join/${roomCode}`, { waitUntil: 'domcontentloaded' });
  await phone.getByPlaceholder('Your name').fill(name);
  await phone.getByRole('button', { name: '19-35' }).click();
  await phone.getByRole('button', { name: 'Join', exact: true }).click();
  for (let i = 0; i < 8; i++) {
    if (await phone.getByRole('button', { name: 'Ready', exact: true }).count()) break;
    if (await clickIf(phone, 'Join Lobby')) continue;
    if (await clickIf(phone, 'Skip')) continue;
    if (await clickIf(phone, 'Next')) continue;
    await phone.waitForTimeout(200);
  }
  await phone.getByRole('button', { name: 'Ready', exact: true }).click();
  return phone;
}

async function act(phone) {
  if (await phone.locator('svg[aria-label="Move map"]').count()) {
    await clickIf(phone, 'Stay', true);
  }
  await clickIf(phone, 'Open');
  await clickIf(phone, 'Fight');
  await clickIf(phone, 'Skip');
  await clickIf(phone, 'Ready for Next Round');
  await clickIf(phone, 'Got it');
  for (const heading of ['Trivia', 'Math', 'Higher or Lower']) {
    if (await phone.getByRole('heading', { name: heading, exact: true }).count()) {
      const opts = phone.locator('section.card button.btn');
      if (await opts.count()) await opts.first().click().catch(() => {});
    }
  }
  if (await phone.getByRole('heading', { name: 'Tic-Tac-Toe', exact: true }).count()) {
    const square = phone.locator('button[aria-label^="Square"]:not([disabled])').first();
    if (await square.count()) await square.click().catch(() => {});
  }
  if (await phone.getByRole('heading', { name: 'Close Enough', exact: true }).count()) {
    const input = phone.getByLabel('Estimate guess');
    if (await input.count()) {
      await input.fill('100');
      await clickIf(phone, 'Submit');
    }
  }
}

const browser = await chromium.launch({ headless: true });
const host = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
await host.goto(`${BASE}/host`, { waitUntil: 'domcontentloaded' });
await host.locator('h1').waitFor({ timeout: 15000 });
const roomCode = (await host.locator('h1').innerText()).trim();

const phone = await joinPhone(browser, roomCode, 'Alex');
const other = await joinPhone(browser, roomCode, 'Blair');
const start = host.getByRole('button', { name: 'Start' });
if (await start.count()) await start.click({ timeout: 3000 }).catch(() => {});
await phone.getByRole('button', { name: 'Got it' }).click({ timeout: 12000 });
await other.getByRole('button', { name: 'Got it' }).click({ timeout: 12000 });
await clickIf(phone, 'Ready for Next Round');
await clickIf(other, 'Ready for Next Round');
await phone.locator('svg[aria-label="Move map"]').waitFor({ timeout: 20000 });
await phone.locator('svg[aria-label="Move map"] [data-here="true"]').waitFor({ timeout: 8000 });
await phone.screenshot({ path: path.join(OUT, 'join_move_you_hex_390.png'), fullPage: true });

await phone.getByRole('button', { name: 'Map' }).click();
await phone.locator('svg[aria-label="Hex map"] [data-here="true"]').waitFor({ timeout: 5000 });
await phone.screenshot({ path: path.join(OUT, 'join_overlay_you_hex_390.png'), fullPage: true });
await phone.getByRole('button', { name: 'Close' }).click();

const seen = new Set();
const games = [
  ['Memory', 'memory', 'join_memory_flash_390.png'],
  ['Math', 'math', 'join_math_sprint_390.png'],
  ['Higher or Lower', 'higher_lower', 'join_higher_lower_390.png'],
  ['Tic-Tac-Toe', 'tic_tac_toe', 'join_tic_tac_toe_390.png'],
];

for (let i = 0; i < 360; i++) {
  await act(phone);
  await act(other);

  for (const page of [phone, other]) {
    for (const [heading, key, file] of games) {
      if (await page.getByRole('heading', { name: heading, exact: true }).count()) {
        if (!seen.has(key)) {
          if (key === 'memory') await page.waitForTimeout(2700);
          await page.screenshot({ path: path.join(OUT, file), fullPage: true });
          seen.add(key);
        }
      }
    }
    if (await page.locator('[data-feed-kind="murder"]').count()) {
      await page.screenshot({ path: path.join(OUT, 'join_murder_feed_390.png'), fullPage: true });
      seen.add('murder');
    }
  }

  const hostText = await host.locator('body').innerText();
  if (!hostText.includes('Play ·')) await clickIf(host, 'Skip');
  await phone.waitForTimeout(280);

  const captured = ['memory', 'math', 'higher_lower', 'tic_tac_toe'].filter((k) => seen.has(k));
  if (captured.length >= 2) break;
}

const captured = ['memory', 'math', 'higher_lower', 'tic_tac_toe'].filter((k) => seen.has(k));
assert(captured.length >= 2, `Need two new mini-game screenshots, got ${captured.join(',') || 'none'}; saw ${[...seen]}`);

await browser.close();
console.log('screenshots ok', [...seen]);
