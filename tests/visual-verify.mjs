import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const BASE = 'http://127.0.0.1:3000';
const OUT = '/opt/cursor/artifacts';
fs.mkdirSync(OUT, { recursive: true });

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

const browser = await chromium.launch({ headless: true });
const host = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
await host.goto(`${BASE}/host`, { waitUntil: 'networkidle' });
await host.locator('h1').waitFor();
const roomCode = (await host.locator('h1').innerText()).trim();
await host.getByRole('button', { name: 'Fill bots' }).click();
await host.getByText('Ash').waitFor({ timeout: 5000 });
await host.screenshot({ path: path.join(OUT, 'host_lobby_bots_16x9.png'), fullPage: true });

const phone = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
await phone.goto(`${BASE}/join/${roomCode}`, { waitUntil: 'networkidle' });
await phone.getByPlaceholder('Your name').fill('Alex');
await phone.getByRole('button', { name: '19-35' }).click();
await phone.getByRole('button', { name: 'Join', exact: true }).click();
await phone.getByRole('button', { name: 'Next' }).click();
await phone.getByRole('button', { name: 'Next' }).click();
await phone.getByRole('button', { name: 'Next' }).click();
await phone.getByRole('button', { name: 'Join Lobby' }).click();
await phone.getByText('Alex').waitFor();
await phone.screenshot({ path: path.join(OUT, 'phone_lobby_390.png'), fullPage: true });

await host.getByRole('button', { name: 'Start' }).click();
await phone.getByRole('button', { name: 'Got it' }).click();
const nextReady = phone.getByRole('button', { name: 'Ready for Next Round' });
if (await nextReady.count()) await nextReady.click();
await host.waitForTimeout(800);
await host.screenshot({ path: path.join(OUT, 'host_match_16x9.png'), fullPage: true });
await phone.screenshot({ path: path.join(OUT, 'phone_match_390.png'), fullPage: true });

const mapBtn = phone.getByRole('button', { name: 'Map' });
if (await mapBtn.count()) {
  await mapBtn.click();
  await phone.screenshot({ path: path.join(OUT, 'phone_map_390.png'), fullPage: true });
  await phone.getByRole('button', { name: 'Close' }).click();
}

// Advance a few phases so the board and phone controls are visible.
for (let i = 0; i < 8; i++) {
  const stay = phone.getByRole('button', { name: 'Stay', exact: true });
  if (await stay.count()) await stay.click().catch(() => {});
  const skip = host.getByRole('button', { name: 'Skip' });
  if (await skip.count()) await skip.click().catch(() => {});
  await host.waitForTimeout(350);
}
await host.screenshot({ path: path.join(OUT, 'host_midmatch_16x9.png'), fullPage: true });
await phone.screenshot({ path: path.join(OUT, 'phone_midmatch_390.png'), fullPage: true });

const hostBox = await host.locator('svg[viewBox="0 0 640 560"]').boundingBox();
assert(hostBox && hostBox.width > 400 && hostBox.height > 300, `Host map is cramped: ${JSON.stringify(hostBox)}`);

const stayBtn = phone.getByRole('button', { name: 'Stay', exact: true });
if (await stayBtn.count()) {
  const box = await stayBtn.boundingBox();
  assert(box && box.height >= 40 && box.width >= 60, 'Mobile Stay control is cramped');
}

const moveMap = phone.locator('svg[aria-label="Move map"]');
if (await moveMap.count()) {
  const box = await moveMap.boundingBox();
  assert(box && box.height >= 240 && box.width >= 280, `Inline move map is cramped: ${JSON.stringify(box)}`);
  const compass = phone.getByRole('button', { name: 'NE' });
  assert((await compass.count()) === 0, 'Compass buttons should be gone during Movement');
}

const overlapping = await host.evaluate(() => {
  const svg = document.querySelector('svg');
  if (!svg) return false;
  const texts = [...svg.querySelectorAll('text')].map((t) => t.getBoundingClientRect());
  for (let i = 0; i < texts.length; i++) {
    for (let j = i + 1; j < texts.length; j++) {
      const a = texts[i];
      const b = texts[j];
      const overlap = !(a.right < b.left || a.left > b.right || a.bottom < b.top || a.top > b.bottom);
      if (overlap && a.width > 0 && b.width > 0) return true;
    }
  }
  return false;
});
assert(!overlapping, 'Host hex labels overlap');

console.log(JSON.stringify({ ok: true, roomCode }, null, 2));
await browser.close();
