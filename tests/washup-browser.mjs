import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';
import { io } from 'socket.io-client';
import { preview } from 'vite';
import { FFA_MINI_GAME_KINDS } from '../server/src/game/miniGameRotation.ts';
import { createHexfallServer } from '../server/src/server.ts';

const backend = createHexfallServer({ persist: false, timerScale: 0.25 });
const phones = [];
let browser;
let web;

async function waitForPhase(room, phase) {
  for (let i = 0; i < 250; i++) {
    if (room.phase === phase) return;
    await delay(20);
  }
  assert.fail(`Expected ${phase}, got ${room.phase}`);
}

try {
  await new Promise((resolve) => backend.httpServer.listen(0, '127.0.0.1', resolve));
  const target = `http://127.0.0.1:${backend.httpServer.address().port}`;
  web = await preview({
    configFile: 'web/vite.config.ts',
    preview: { host: '127.0.0.1', port: 0, proxy: { '/socket.io': { target, ws: true } } },
  });
  browser = await chromium.launch();
  const host = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  await host.goto(`${web.resolvedUrls.local[0]}host`);
  const roomCode = await host.getByRole('heading', { name: /^[A-Z0-9]{4}$/ }).innerText({ timeout: 5000 });
  const room = backend.rooms.get(roomCode);
  let token;
  for (const name of ['Alex', 'Blair', 'Casey']) {
    const socket = io(target);
    const phone = { socket };
    phones.push(phone);
    const joined = await socket.timeout(3000).emitWithAck('player:join', {
      roomCode, name, avatar: { type: 'emoji', value: '🦊' }, ageBracket: '19-35',
    });
    assert.equal(joined.ok, true, joined.message);
    phone.id = joined.playerId;
    socket.emit('player:onboarded');
    if (name === 'Alex') token = joined.playerToken;
  }
  const phone = await browser.newPage({ viewport: { width: 375, height: 667 }, hasTouch: true });
  await phone.addInitScript(({ roomCode, token }) => {
    localStorage.setItem('hexfall.roomCode', roomCode);
    localStorage.setItem('hexfall.playerToken', token);
    localStorage.setItem('hexfall.onboarded', '1');
  }, { roomCode, token });
  await phone.goto(`${web.resolvedUrls.local[0]}join/${roomCode}`);
  await host.getByRole('button', { name: 'Start', exact: true }).click();
  await waitForPhase(room, 'ROLE_REVEAL');
  const board = host.getByLabel('Hex map', { exact: true });
  const washup = host.getByRole('region', { name: /Round \d+ wash-up/i });
  for (const kind of ['estimate', 'trivia']) {
    await phone.getByRole('button', { name: kind === 'estimate' ? 'Got it' : 'Ready for Next Round' }).click();
    for (const { socket } of phones.slice(1)) socket.emit('player:ready');
    await waitForPhase(room, 'MOVEMENT');
    if (kind === 'estimate') {
      const help = phone.getByRole('button', { name: 'Craft key', exact: true });
      await help.tap({ timeout: 2000 });
      const key = phone.getByLabel('Craft key', { exact: true }).filter({ hasText: 'Blocks 1 hit' });
      for (const effect of ['Blocks 1 hit', '+1 Life (max 4)', 'Move 2 hexes']) {
        await key.getByText(effect, { exact: true }).waitFor();
      }
      await phone.keyboard.press('Escape');
      await key.waitFor({ state: 'hidden' });
    }
    room.recentMiniGameKinds = FFA_MINI_GAME_KINDS.filter((item) => item !== kind);
    for (const { id } of phones) room.placePlayer(id, 0, 0);
    for (const { socket } of phones.slice(1)) {
      socket.emit('player:move', { q: 0, r: 0 });
    }
    room.submitMove(phones[0].id, { q: 0, r: 0 });
    await waitForPhase(room, 'ENCOUNTER_DECISION');
    if (phones[0].id === room.murdererId) await phone.getByRole('button', { name: 'Skip', exact: true }).click();
    else phones.find(({ id }) => id === room.murdererId).socket.emit('player:skipPoison');
    await waitForPhase(room, 'MINIGAMES_AND_BOXES');
    const [contest] = room.miniGames;
    assert.equal(contest.kind, kind);
    await board.waitFor({ timeout: 2500 });
    assert.equal(await washup.count(), 0, 'Results must not replace the board during a contest');
    for (const [index, { socket, id }] of phones.entries()) {
      if (kind === 'estimate') {
        if (index === 0) {
          await phone.getByLabel('Estimate guess').fill(String(contest.estimate.answer));
          await phone.getByRole('button', { name: 'Submit', exact: true }).click();
          await phone.getByRole('heading', { name: 'Locked' }).waitFor({ timeout: 2000 });
          assert.equal(await phone.getByText(/Answer:.*You guessed/).count(), 0);
        } else socket.emit('player:minigame', { gameId: contest.id, estimateGuess: contest.estimate.answer + index * 10 });
      } else {
        for (const question of contest.triviaViews[id]) {
          const triviaIndex = index === 0 ? question.answer : (question.answer + 1) % question.options.length;
          if (index === 0) {
            await phone.getByText(question.prompt, { exact: true }).waitFor();
            await phone.getByRole('button', { name: question.options[triviaIndex], exact: true }).click();
          } else socket.emit('player:minigame', { gameId: contest.id, triviaIndex, elapsedMs: 200 + index * 100 });
        }
      }
    }
    await washup.waitFor({ timeout: 3000 });
    assert.equal(await board.count(), 0, 'Wash-up must replace the map rather than covering it');
    assert.deepEqual(await washup.getByRole('rowheader').allTextContents(), ['Alex', 'Blair', 'Casey']);
    await washup.getByText('Winner', { exact: true }).waitFor();
    await washup.getByText('Loser', { exact: true }).waitFor();
    await washup.getByText(kind === 'estimate' ? 'Correct answer' : 'Answer key', { exact: true }).waitFor();
    await washup.getByText('What changed', { exact: true }).waitFor();
    if (kind === 'estimate') await phone.getByText(/Answer:.*You guessed.*off by/).waitFor({ timeout: 2000 });
    await host.getByRole('button', { name: 'Continue', exact: true }).click({ timeout: 2500 });
    await board.waitFor({ timeout: 5000 });
    assert.equal(await washup.count(), 0, 'Ready-up must restore the map');
  }
  const skip = host.getByRole('button', { name: 'Skip', exact: true });
  for (const player of room.living()) player.lives = 4;
  await skip.click();
  await waitForPhase(room, 'MOVEMENT');
  for (const tile of room.map) {
    tile.tile = 'safe';
    tile.danger = false;
    tile.cracking = false;
  }
  room.damageFeed.push({ id: 'previous-murder', kind: 'murder', text: 'Previous-round murder on Centre' });
  const [accuser, accused] = room.living().filter((player) => player.id !== room.murdererId);
  room.accuse(accuser.id, accused.id);
  for (const [index, { id }] of phones.entries()) room.placePlayer(id, index - 1, 0);
  await skip.click();
  if (room.phase === 'REVEAL_AND_BOX') await skip.click();
  await washup.getByText('No contests this round.').waitFor({ timeout: 5000 });
  await washup.getByText(`${accuser.name} · Lost 1 life`, { exact: true }).waitFor();
  assert.deepEqual(room.lastSummary, []);
  await phone.getByRole('heading', { name: 'Summary' }).waitFor();
  assert.equal(await phone.getByText('Previous-round murder on Centre', { exact: true }).count(), 0);
  await host.getByLabel('1 seconds left', { exact: true }).waitFor({ timeout: 3000 });
  await board.waitFor({ timeout: 3000 });

  for (const tile of room.map) tile.collapsed = tile.q !== 0 || tile.r !== 0;
  assert.equal(room.living().length, 3);
  for (const player of room.living()) {
    player.lives = 1;
    player.shields = 0;
  }
  await skip.click();
  await waitForPhase(room, 'MINIGAMES_AND_BOXES');
  await host.getByText('Bottom half: 1 damage this clash.', { exact: false }).waitFor();
  await skip.click();
  await washup.getByText('What changed', { exact: true }).waitFor();
  assert.equal(await board.count(), 0);
  assert.equal(room.phaseEndsAt, null);
  await host.getByRole('button', { name: 'Continue', exact: true }).click();
  await waitForPhase(room, 'MINIGAMES_AND_BOXES');
  assert.equal(room.showdown, true);
  assert.equal(room.living().length, 2);
  await host.getByText('SHOWDOWN', { exact: true }).waitFor({ timeout: 3000 });
  for (let i = 0; i < 16 && room.phase !== 'GAME_OVER'; i++) {
    if (room.phase === 'MINIGAMES_AND_BOXES') await skip.click();
    await washup.getByText('What changed', { exact: true }).waitFor({ timeout: 4000 });
    await host.getByRole('button', { name: 'Continue', exact: true }).click();
    if (room.winnerId) await waitForPhase(room, 'GAME_OVER');
    else await waitForPhase(room, 'MINIGAMES_AND_BOXES');
  }
  await waitForPhase(room, 'GAME_OVER');
  await host.getByRole('button', { name: 'Play again', exact: true }).waitFor();
  console.log('Chromium: mobile Craft Key and safe Estimate reveal; ranked Quiz and Estimate; empty recap, Centre Brawl, and Showdown wash-up.');
} finally {
  phones.forEach(({ socket }) => socket.disconnect());
  await browser?.close();
  await web?.close();
  await backend.close();
}
