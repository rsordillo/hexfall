import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';
import { io } from 'socket.io-client';
import { preview } from 'vite';
import { createHexpulsionServer } from '../server/src/server.ts';

const artifacts = process.env.MURDERER_ARTIFACTS ?? '/opt/cursor/artifacts';
const backend = createHexpulsionServer({ persist: false, timerScale: 1 });
const phones = [];
let browser;
let web;

async function waitForPhase(room, phase) {
  for (let i = 0; i < 800; i++) {
    if (room.phase === phase) return;
    await delay(25);
  }
  assert.fail(`Expected ${phase}, got ${room.phase}`);
}

async function joinPhone(page, roomCode, token) {
  await page.addInitScript(({ roomCode, token }) => {
    localStorage.setItem('hexpulsion.roomCode', roomCode);
    localStorage.setItem('hexpulsion.playerToken', token);
    localStorage.setItem('hexpulsion.onboarded', '1');
  }, { roomCode, token });
  await page.goto(`${web.resolvedUrls.local[0]}join/${roomCode}`);
}

try {
  await mkdir(artifacts, { recursive: true });
  await new Promise((resolve) => backend.httpServer.listen(0, '127.0.0.1', resolve));
  const target = `http://127.0.0.1:${backend.httpServer.address().port}`;
  web = await preview({
    configFile: 'web/vite.config.ts',
    preview: { host: '127.0.0.1', port: 0, proxy: { '/socket.io': { target, ws: true } } },
  });
  browser = await chromium.launch();
  const host = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await host.goto(`${web.resolvedUrls.local[0]}host`);
  const roomCode = await host.getByRole('heading', { name: /^[A-Z0-9]{4}$/ }).innerText({ timeout: 8000 });
  const room = backend.rooms.get(roomCode);
  assert.ok(room);

  const seats = [];
  for (const [name, face] of [['Alex', '🦊'], ['Blair', '🐻'], ['Casey', '🐼']]) {
    const socket = io(target);
    phones.push(socket);
    const joined = await socket.timeout(3000).emitWithAck('player:join', {
      roomCode, name, avatar: { type: 'emoji', value: face }, ageBracket: '19-35',
    });
    assert.equal(joined.ok, true, joined.message);
    socket.emit('player:onboarded');
    seats.push({ name, id: joined.playerId, token: joined.playerToken });
  }

  await host.getByRole('button', { name: /^Start/ }).click();
  await waitForPhase(room, 'ROLE_REVEAL');
  const murderer = room.players.find((player) => player.role === 'MURDERER');
  const survivors = room.players.filter((player) => player.role === 'SURVIVOR');
  assert.ok(murderer && survivors.length === 2);
  const victim = survivors[0];
  const protectedPlayer = survivors[1];
  const murdererSeat = seats.find((seat) => seat.id === murderer.id);
  const survivorSeat = seats.find((seat) => seat.id === victim.id);
  assert.ok(murdererSeat && survivorSeat);

  const murdererPhone = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const survivorPhone = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
  await joinPhone(murdererPhone, roomCode, murdererSeat.token);
  await joinPhone(survivorPhone, roomCode, survivorSeat.token);

  const skipIntro = host.getByRole('button', { name: 'Skip Intro' });
  if (await skipIntro.count()) await skipIntro.click();

  await murdererPhone.getByRole('button', { name: 'Got it' }).click();
  await survivorPhone.getByRole('button', { name: 'Got it' }).click();
  const thirdReady = seats.find((seat) => seat.id !== murderer.id && seat.id !== victim.id);
  phones[seats.findIndex((seat) => seat.id === thirdReady.id)].emit('player:ready');
  await waitForPhase(room, 'MOVEMENT');

  await murdererPhone.getByLabel('Murderer actions').waitFor({ timeout: 8000 });
  assert.equal(await survivorPhone.getByLabel('Murderer actions').count(), 0, 'Survivors must never see the Murderer panel');
  await murdererPhone.getByText('Available after moving onto a shared hex').waitFor();

  protectedPlayer.lives = 1;
  await murdererPhone.locator('[data-hex="0,0"]').click();
  await survivorPhone.locator('[data-hex="0,0"]').click();
  const thirdSeat = seats.find((seat) => seat.id !== murderer.id && seat.id !== victim.id);
  const thirdSocket = phones[seats.findIndex((seat) => seat.id === thirdSeat.id)];
  thirdSocket.emit('player:move', { q: 0, r: 0 });
  await waitForPhase(room, 'REVEAL_AND_BOX');
  await waitForPhase(room, 'ENCOUNTER_DECISION');

  const strike = murdererPhone.getByRole('button', { name: 'Poison / Kill a player' });
  await strike.waitFor({ timeout: 8000 });
  await murdererPhone.getByText(/target/).waitFor({ timeout: 8000 });
  assert.equal(await strike.isDisabled(), false);
  await murdererPhone.screenshot({ path: `${artifacts}/murderer_ready_to_strike.png` });

  await strike.click();
  const picker = murdererPhone.getByRole('dialog', { name: 'Choose a player to poison' });
  await picker.waitFor();
  await picker.getByRole('button', { name: `Poison ${victim.name}` }).waitFor();
  await picker.getByText('1 life left (protected)').waitFor();
  assert.equal(await picker.getByRole('button', { name: `${protectedPlayer.name}, 1 life left (protected)` }).isDisabled(), true);
  await murdererPhone.screenshot({ path: `${artifacts}/murderer_target_picker.png` });

  await picker.getByRole('button', { name: `Poison ${victim.name}` }).click();
  await murdererPhone.getByRole('status').filter({ hasText: `Poisoned ${victim.name}` }).waitFor({ timeout: 5000 });
  await murdererPhone.getByText("Can't poison players on 1 life.").waitFor();
  await murdererPhone.getByText('Nothing is announced this round').waitFor();
  await murdererPhone.screenshot({ path: `${artifacts}/murderer_poison_confirmed.png` });

  assert.equal(await survivorPhone.getByLabel('Murderer actions').count(), 0);
  assert.equal(await survivorPhone.getByText('Poison / Kill a player').count(), 0);
  console.log('murderer phone UI checks passed');
} finally {
  for (const socket of phones) socket.disconnect();
  if (browser) await browser.close();
  if (web) await web.close();
  await backend.close();
}
