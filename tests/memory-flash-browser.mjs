import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';
import { io } from 'socket.io-client';
import { createServer } from 'vite';
import { BRAWL_MINI_GAME_KINDS, DUEL_MINI_GAME_KINDS } from '../server/src/game/miniGameRotation.ts';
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
  await page.addInitScript(({ roomCode: code, token: playerToken }) => {
    localStorage.setItem('hexpulsion.roomCode', code);
    localStorage.setItem('hexpulsion.playerToken', playerToken);
    localStorage.setItem('hexpulsion.onboarded', '1');
  }, { roomCode, token });
  await page.goto(`${web.resolvedUrls.local[0]}join/${roomCode}`);
  return page;
}

async function startMemoryContest(room, host, page, playerId, pool) {
  room.recentMiniGameKinds = pool.filter((item) => item !== 'memory');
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
  assert.equal(game?.kind, 'memory');
  for (const phone of phones) {
    if (phone.id !== playerId) room.tapToStart(phone.id, game.id);
  }
  await page.getByRole('heading', { name: 'Memory Flash' }).waitFor({ timeout: 8000 });
  const start = page.getByRole('button', { name: 'Tap to Start', exact: true });
  if (await start.count()) await start.click();
  await page.getByText(/Your turn! Repeat the 7-box pattern/).waitFor({ timeout: 15000 });
  return game;
}

async function assertGridVisible(page, tapped) {
  await page.getByRole('heading', { name: 'Memory Flash' }).waitFor();
  assert.equal(await page.getByRole('button', { name: /^Box [1-9]$/ }).count(), 9, 'Memory Flash grid must stay on screen');
  await page.getByText(`${tapped} / 7 tapped`).waitFor();
  assert.equal(await page.getByRole('heading', { name: 'Locked' }).count(), 0);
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
  await host.goto(`${web.resolvedUrls.local[0]}host`);
  const roomCode = await host.getByRole('heading', { name: /^[A-Z0-9]{4}$/ }).innerText({ timeout: 5000 });
  const room = backend.rooms.get(roomCode);
  assert.ok(room);

  const alex = await joinPhone(target, roomCode, 'Alex');
  const blair = await joinPhone(target, roomCode, 'Blair');
  const page = await openPlayerPage(roomCode, alex.token);
  await host.getByRole('button', { name: /^Start/ }).click();
  await waitForPhase(room, 'ROLE_REVEAL');
  await page.getByRole('button', { name: 'Got it' }).click();
  room.markReady(blair.id);
  await waitForPhase(room, 'MOVEMENT');

  const duel = await startMemoryContest(room, host, page, alex.id, DUEL_MINI_GAME_KINDS);
  const sequence = duel.memorySequences[alex.id] ?? duel.memorySequence;
  assert.equal(sequence.length, 7);

  const firstBox = page.getByRole('button', { name: `Box ${sequence[0] + 1}`, exact: true });
  await firstBox.click();
  await assertGridVisible(page, 1);
  await page.getByText(`You tapped: Box ${sequence[0] + 1}`).waitFor();
  assert.equal(
    await page.getByRole('button', { name: `Box ${sequence[0] + 1}`, exact: true }).evaluate((button) => button.classList.contains('is-tapped')),
    true,
    'A Memory Flash tap must light the square immediately',
  );

  for (let i = 1; i < sequence.length; i++) {
    await page.getByRole('button', { name: `Box ${sequence[i] + 1}`, exact: true }).click();
    await assertGridVisible(page, i + 1);
  }
  await page.getByText('Correct! You repeated the pattern').waitFor();
  assert.deepEqual(duel.memoryTaps[alex.id], sequence);

  // Wrong first tap on a fresh Brawl contest: grid stays and names the miss.
  for (const phone of phones) phone.socket.disconnect();
  phones.length = 0;
  await page.close();

  const brawlHost = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await brawlHost.goto(`${web.resolvedUrls.local[0]}host`);
  const brawlCode = await brawlHost.getByRole('heading', { name: /^[A-Z0-9]{4}$/ }).innerText({ timeout: 5000 });
  const brawlRoom = backend.rooms.get(brawlCode);
  assert.ok(brawlRoom);
  const casey = await joinPhone(target, brawlCode, 'Casey');
  await joinPhone(target, brawlCode, 'Drew');
  await joinPhone(target, brawlCode, 'Eden');
  const brawlPage = await openPlayerPage(brawlCode, casey.token);
  await brawlHost.getByRole('button', { name: /^Start/ }).click();
  await waitForPhase(brawlRoom, 'ROLE_REVEAL');
  const brawlIntro = brawlHost.getByRole('button', { name: 'Skip Intro', exact: true });
  if (await brawlIntro.count()) await brawlIntro.click();
  await brawlPage.getByRole('button', { name: 'Got it' }).click();
  for (const player of brawlRoom.living()) {
    if (player.id !== casey.id) brawlRoom.markReady(player.id);
  }
  if (brawlRoom.phase === 'ROLE_REVEAL') brawlRoom.expirePhase();
  await waitForPhase(brawlRoom, 'MOVEMENT');

  const brawl = await startMemoryContest(brawlRoom, brawlHost, brawlPage, casey.id, BRAWL_MINI_GAME_KINDS);
  const brawlSeq = brawl.memorySequences[casey.id] ?? brawl.memorySequence;
  const wrong = (brawlSeq[0] + 1) % 9;
  await brawlPage.getByRole('button', { name: `Box ${wrong + 1}`, exact: true }).click();
  await assertGridVisible(brawlPage, 1);
  await brawlPage.getByText(`Wrong - Box ${brawlSeq[0] + 1} was next`).waitFor();
  assert.equal(
    await brawlPage.getByRole('button', { name: `Box ${wrong + 1}`, exact: true }).evaluate((button) => button.classList.contains('is-miss')),
    true,
    'A wrong Memory Flash tap must keep the miss highlight',
  );
  await brawlPage.getByText(`You tapped: Box ${wrong + 1}`).waitFor();
  assert.equal(brawl.submitted[casey.id], true);
} finally {
  for (const phone of phones) phone.socket.disconnect();
  if (browser) await browser.close();
  if (web) await web.close();
  await backend.close();
}
