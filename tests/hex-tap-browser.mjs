import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';
import { io } from 'socket.io-client';
import { createServer } from 'vite';
import { BRAWL_MINI_GAME_KINDS } from '../server/src/game/miniGameRotation.ts';
import { createHexpulsionServer } from '../server/src/server.ts';

const backend = createHexpulsionServer({ persist: false, timerScale: 1 });
const phones = [];
let browser;
let web;

async function waitForPhase(room, phase) {
  for (let i = 0; i < 400; i++) {
    if (room.phase === phase) return;
    await delay(25);
  }
  assert.fail(`Expected ${phase}, got ${room.phase}`);
}

async function joinPhone(target, roomCode, name) {
  const socket = io(target);
  const joined = await socket.timeout(4000).emitWithAck('player:join', {
    roomCode,
    name,
    avatar: { type: 'emoji', value: '🦊' },
    ageBracket: '19-35',
  });
  assert.equal(joined.ok, true, joined.message);
  socket.emit('player:onboarded');
  const phone = { socket, id: joined.playerId, token: joined.playerToken, name };
  phones.push(phone);
  return phone;
}

async function openPlayerPage(roomCode, token) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  await page.addInitScript(({ roomCode: code, token: playerToken }) => {
    localStorage.setItem('hexpulsion.roomCode', code);
    localStorage.setItem('hexpulsion.playerToken', playerToken);
    localStorage.setItem('hexpulsion.onboarded', '1');
  }, { roomCode, token });
  await page.goto(`${web.resolvedUrls.local[0]}join/${roomCode}`);
  return { page, errors };
}

async function startHexTap(room, host, page, playerId) {
  room.recentMiniGameKinds = BRAWL_MINI_GAME_KINDS.filter((item) => item !== 'hex_tap');
  for (const player of room.living()) {
    room.placePlayer(player.id, 0, 0);
    room.submitMove(player.id, { q: 0, r: 0 });
  }
  await waitForPhase(room, 'ENCOUNTER_DECISION');
  const skipPoison = page.getByRole('button', { name: 'Skip', exact: true });
  if (await skipPoison.count()) await skipPoison.click();
  else if (room.murdererId) {
    try { room.skipPoison(room.murdererId); } catch { /* poison may already be resolved */ }
  }
  if (room.phase === 'ENCOUNTER_DECISION') {
    const hostSkip = host.getByRole('button', { name: 'Skip', exact: true });
    if (await hostSkip.count()) await hostSkip.click();
    else room.expirePhase();
  }
  await waitForPhase(room, 'MINIGAMES_AND_BOXES');
  const game = room.miniGames[0];
  assert.equal(game?.kind, 'hex_tap');
  for (const phone of phones) {
    if (phone.id !== playerId) room.tapToStart(phone.id, game.id);
  }
  await page.getByRole('heading', { name: 'Hex Tap' }).waitFor({ timeout: 8000 });
  const start = page.getByRole('button', { name: 'Tap to Start', exact: true });
  if (await start.count()) await start.click();
  await page.locator('[data-hex-tap-board="true"]').waitFor({ timeout: 8000 });
  return game;
}

try {
  await new Promise((resolve) => backend.httpServer.listen(0, '127.0.0.1', resolve));
  const target = `http://127.0.0.1:${backend.httpServer.address().port}`;
  web = await createServer({
    configFile: 'web/vite.config.ts',
    server: { host: '127.0.0.1', port: 0, proxy: { '/socket.io': { target, ws: true } } },
  });
  await web.listen();
  browser = await chromium.launch();

  const host = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const hostErrors = [];
  host.on('pageerror', (error) => hostErrors.push(String(error)));
  host.on('console', (msg) => {
    if (msg.type() === 'error') hostErrors.push(msg.text());
  });
  await host.goto(`${web.resolvedUrls.local[0]}host`);
  await host.getByRole('heading', { name: /^[A-Z0-9]{4}$/ }).innerText({ timeout: 5000 });

  async function setRange(page, label, value) {
    const slider = page.getByRole('slider', { name: label, exact: true });
    await slider.evaluate((el, next) => {
      const input = el;
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set;
      setter?.call(input, String(next));
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    }, value);
  }

  await host.getByRole('button', { name: 'Audio settings', exact: true }).click();
  await host.getByRole('slider', { name: 'Music volume', exact: true }).waitFor();
  await host.getByRole('slider', { name: 'Sound FX volume', exact: true }).waitFor();
  await setRange(host, 'Music volume', 40);
  await setRange(host, 'Sound FX volume', 25);
  assert.equal(await host.locator('[data-music-volume]').innerText(), '40%');
  assert.equal(await host.locator('[data-sfx-volume]').innerText(), '25%');
  assert.equal(await host.evaluate(() => localStorage.getItem('hexpulsion.host.music')), '40');
  assert.equal(await host.evaluate(() => localStorage.getItem('hexpulsion.host.sfx')), '25');
  await host.reload();
  const liveCode = await host.getByRole('heading', { name: /^[A-Z0-9]{4}$/ }).innerText({ timeout: 5000 });
  const liveRoom = backend.rooms.get(liveCode);
  assert.ok(liveRoom);
  await host.getByRole('button', { name: 'Audio settings', exact: true }).click();
  assert.equal(await host.getByRole('slider', { name: 'Music volume', exact: true }).inputValue(), '40');
  assert.equal(await host.getByRole('slider', { name: 'Sound FX volume', exact: true }).inputValue(), '25');
  await setRange(host, 'Music volume', 1);
  await setRange(host, 'Sound FX volume', 1);
  await host.reload();
  await host.getByRole('heading', { name: /^[A-Z0-9]{4}$/ }).innerText({ timeout: 5000 });
  await host.getByRole('button', { name: 'Audio settings', exact: true }).click();
  assert.equal(await host.getByRole('slider', { name: 'Music volume', exact: true }).inputValue(), '1');
  assert.equal(await host.getByRole('slider', { name: 'Sound FX volume', exact: true }).inputValue(), '1');
  await setRange(host, 'Music volume', 40);
  await setRange(host, 'Sound FX volume', 25);
  await host.keyboard.press('Escape');
  assert.equal(await host.getByRole('button', { name: 'Audio settings', exact: true }).evaluate((el) => el === document.activeElement), true);

  const alex = await joinPhone(target, liveCode, 'Alex');
  await joinPhone(target, liveCode, 'Blair');
  await joinPhone(target, liveCode, 'Casey');
  const { page, errors } = await openPlayerPage(liveCode, alex.token);
  await page.getByRole('button', { name: 'Audio settings', exact: true }).click();
  await setRange(page, 'Music volume', 70);
  await setRange(page, 'Sound FX volume', 30);
  assert.equal(await page.evaluate(() => localStorage.getItem('hexpulsion.phone.music')), '70');
  assert.equal(await page.evaluate(() => localStorage.getItem('hexpulsion.phone.sfx')), '30');
  await page.reload();
  await page.getByRole('button', { name: 'Audio settings', exact: true }).click();
  assert.equal(await page.getByRole('slider', { name: 'Music volume', exact: true }).inputValue(), '70');
  assert.equal(await page.getByRole('slider', { name: 'Sound FX volume', exact: true }).inputValue(), '30');
  await page.keyboard.press('Escape');

  await host.getByRole('button', { name: /^Start/ }).click();
  await waitForPhase(liveRoom, 'ROLE_REVEAL');
  const skipIntro = host.getByRole('button', { name: 'Skip Intro', exact: true });
  if (await skipIntro.count()) await skipIntro.click();
  await page.getByRole('button', { name: 'Got it' }).click();
  for (const player of liveRoom.living()) {
    if (player.id !== alex.id) liveRoom.markReady(player.id);
  }
  if (liveRoom.phase === 'ROLE_REVEAL') liveRoom.expirePhase();
  await waitForPhase(liveRoom, 'MOVEMENT');

  const game = await startHexTap(liveRoom, host, page, alex.id);
  const deadline = Date.now() + 11000;
  while (Date.now() < deadline) {
    const golds = page.locator('[data-hex-tap-tone="gold"]');
    const count = await golds.count();
    for (let i = 0; i < count; i++) {
      try {
        await golds.nth(i).tap({ force: true, timeout: 250 });
      } catch {
        // The lit hex can expire between counting and tapping.
      }
    }
    await delay(30);
  }
  await delay(400);
  const clientScore = Number(await page.locator('[data-hex-tap-score]').getAttribute('data-hex-tap-score'));
  const serverScore = game.hexTap.scores[alex.id] ?? 0;
  const serverTaps = game.hexTap.tapped[alex.id]?.length ?? 0;
  const goldCount = game.hexTap.schedule.filter((beat) => beat.kind === 'gold').length;
  assert.ok(serverTaps >= Math.min(16, goldCount), `Expected rapid Hex Tap logging, got ${serverTaps} taps of ${goldCount} golds`);
  assert.equal(clientScore, serverScore, `Client score ${clientScore} drifted from server ${serverScore}`);
  assert.ok(await page.locator('[data-hex-tap-board="true"]').count(), 'Hex Tap board should still be visible for the narrow-phone hit-target check');
  await page.setViewportSize({ width: 320, height: 700 });
  const slotBoxes = await page.locator('.hex-tap-slot').evaluateAll((nodes) =>
    nodes.map((node) => {
      const rect = node.getBoundingClientRect();
      return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom };
    }),
  );
  assert.equal(slotBoxes.length, 7);
  for (let i = 0; i < slotBoxes.length; i++) {
    for (let j = i + 1; j < slotBoxes.length; j++) {
      const a = slotBoxes[i];
      const b = slotBoxes[j];
      const overlap = a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
      assert.equal(overlap, false, `Hex Tap hit targets ${i} and ${j} overlap on a 320px phone`);
    }
  }
  assert.equal(hostErrors.length, 0, hostErrors.join('\n'));
  assert.equal(errors.length, 0, errors.join('\n'));
} finally {
  for (const phone of phones) phone.socket.disconnect();
  if (browser) await browser.close();
  if (web) await web.close();
  await backend.close();
}
