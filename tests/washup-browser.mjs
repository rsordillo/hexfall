import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';
import { io } from 'socket.io-client';
import { createServer, preview } from 'vite';
import { BRAWL_MINI_GAME_KINDS } from '../server/src/game/miniGameRotation.ts';
import { createHexpulsionServer } from '../server/src/server.ts';
import { FIGHTER_LINEUP_MS } from '../shared/presentation.ts';

const backend = createHexpulsionServer({ persist: false, timerScale: 0.25 });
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

async function bufferStateSync(page) {
  const buffer = { hold: false, deliver: null };
  await page.routeWebSocket(/\/socket\.io\//, (route) => {
    const peer = route.connectToServer();
    peer.onMessage((message) => {
      if (buffer.hold && typeof message === 'string' && message.startsWith('42["state:sync",')) {
        buffer.deliver = () => route.send(message);
      } else {
        route.send(message);
      }
    });
  });
  return buffer;
}

try {
  await new Promise((resolve) => backend.httpServer.listen(0, '127.0.0.1', resolve));
  const target = `http://127.0.0.1:${backend.httpServer.address().port}`;
  const configFile = 'web/vite.config.ts';
  const settings = { host: '127.0.0.1', port: 0, proxy: { '/socket.io': { target, ws: true } } };
  if (process.argv.includes('--dev')) {
    web = await createServer({ configFile, server: settings });
    await web.listen();
  } else {
    web = await preview({ configFile, preview: settings });
  }
  browser = await chromium.launch();
  const host = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const joinForm = await browser.newPage({ viewport: { width: 375, height: 667 } });
  await joinForm.goto(web.resolvedUrls.local[0]);
  await joinForm.getByRole('textbox', { name: 'Room code' }).waitFor({ timeout: 5000 });
  await joinForm.close();
  const production = !process.argv.includes('--dev');
  let acksToDrop = production ? 1 : 0;
  if (production) {
    await host.addInitScript(() => {
      if (!sessionStorage.getItem('hexpulsion.host')) sessionStorage.setItem('hexpulsion.host', '{invalid');
    });
    await host.routeWebSocket(/\/socket\.io\//, (route) => {
      const peer = route.connectToServer();
      peer.onMessage((message) => {
        if (acksToDrop > 0 && typeof message === 'string' && message.startsWith('43')) {
          acksToDrop--;
          return;
        }
        route.send(message);
      });
    });
  }
  await host.goto(`${web.resolvedUrls.local[0]}host`);
  const roomCode = await host.getByRole('heading', { name: /^[A-Z0-9]{4}$/ }).innerText({ timeout: 5000 });
  const room = backend.rooms.get(roomCode);
  const nodeSocketIds = () => new Set(phones.filter((entry) => entry.socket.connected).map((entry) => entry.socket.id));
  const refreshHostSocketId = () => [...backend.io.sockets.sockets.keys()].find((id) => !nodeSocketIds().has(id));
  let hostSocketId = refreshHostSocketId();
  assert.ok(await host.evaluate(() => JSON.parse(sessionStorage.getItem('hexpulsion.host')).hostToken));
  assert.equal(backend.rooms.size, 1);
  if (production) {
    acksToDrop = 1;
    await host.reload();
    await host.getByRole('heading', { name: roomCode, exact: true }).waitFor({ timeout: 5000 });
    assert.equal(backend.rooms.size, 1);
    hostSocketId = refreshHostSocketId();
  }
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
    phone.token = joined.playerToken;
    socket.emit('player:onboarded');
    if (name === 'Alex') token = joined.playerToken;
  }
  const [oldHost] = backend.io.sockets.sockets.values();
  assert.ok(oldHost);
  oldHost.conn.close();
  await host.getByText('Host disconnected. Reconnecting…', { exact: true }).waitFor({ timeout: 5000 });
  await host.getByText('Host disconnected. Reconnecting…', { exact: true }).waitFor({ state: 'hidden', timeout: 10000 });
  assert.equal(backend.rooms.size, 1, 'Host recovery must not create another room');
  hostSocketId = refreshHostSocketId();
  const phone = await browser.newPage({ viewport: { width: 375, height: 667 }, hasTouch: true });
  const phoneSync = await bufferStateSync(phone);
  await phone.goto(`${web.resolvedUrls.local[0]}join/${roomCode}`);
  await phone.getByRole('textbox', { name: 'Your name' }).waitFor({ timeout: 5000 });
  const ageChoice = phone.getByRole('group', { name: 'Age bracket' }).getByRole('button').first();
  await phone.getByRole('textbox', { name: 'Your name' }).fill('Test name');
  await phone.getByRole('button', { name: 'Join', exact: true }).press('Enter');
  await phone.getByRole('alert').getByText('Pick an age').waitFor({ timeout: 5000 });
  assert.ok(await ageChoice.evaluate((button) => button === document.activeElement));
  await phone.keyboard.press('Space');
  assert.equal(await ageChoice.getAttribute('aria-pressed'), 'true');
  await phone.getByRole('alert').waitFor({ state: 'hidden', timeout: 5000 });
  await phone.addInitScript(({ roomCode, token }) => {
    localStorage.setItem('hexpulsion.roomCode', roomCode);
    localStorage.setItem('hexpulsion.playerToken', token);
    localStorage.setItem('hexpulsion.onboarded', '1');
  }, { roomCode, token });
  await phone.goto(`${web.resolvedUrls.local[0]}join/${roomCode}`);
  await host.getByRole('button', { name: /^Start/ }).click();
  await waitForPhase(room, 'ROLE_REVEAL');
  if (!room.murdererId) {
    room.players[0].role = 'MURDERER';
    room.murdererId = room.players[0].id;
  }
  const board = host.getByLabel('Hex map', { exact: true });
  const washup = host.getByRole('region', { name: /Round \d+ wash-up/i });
  const originalMurdererId = room.murdererId;
  for (const kind of ['precision', 'speed_tap', 'quick_draw']) {
    let latePhone, lateSync;
    if (kind === 'speed_tap') {
      const sockets = [...backend.io.sockets.sockets.values()];
      const authed = sockets.filter((s) => s.handshake.auth.playerToken === token);
      const nodeIds = new Set(phones.filter((entry) => entry.socket.connected).map((entry) => entry.socket.id));
      hostSocketId = refreshHostSocketId() ?? hostSocketId;
      const phoneSockets = authed.length > 0
        ? authed
        : sockets.filter((s) => s.id !== hostSocketId && !nodeIds.has(s.id));
      assert.equal(phoneSockets.length, 1);
      await phone.context().setOffline(true);
      phoneSockets[0].conn.close();
      await phone.getByText('Reconnecting', { exact: true }).waitFor({ timeout: 2000 });
    }
    await phone.getByRole('button', { name: kind === 'precision' ? 'Got it' : 'Ready for Next Round' }).click();
    if (kind === 'speed_tap') {
      const sending = phone.getByRole('button', { name: 'Sending…', exact: true });
      await sending.waitFor({ timeout: 1500 });
      assert.ok(await sending.isDisabled(), 'Waiting for reconnect must not allow duplicate Ready taps');
      await phone.context().setOffline(false);
      await phone.getByRole('button', { name: 'Ready - waiting for others' }).waitFor({ timeout: 5000 });
      assert.equal(await phone.getByText('Join a room first').count(), 0, 'A tap made while offline must land after reconnect');
    }
    for (const { socket } of phones.slice(1)) socket.emit('player:ready');
    if (kind === 'precision') {
      const intro = host.getByRole('dialog', { name: 'Cast intro' });
      await intro.waitFor({ timeout: 2000 });
      await intro.getByRole('heading', { name: 'Meet the players', exact: true }).waitFor();
      const castCount = room.players.length;
      await intro.getByText(`Player 1 of ${castCount}`, { exact: true }).waitFor({ timeout: 4000 });
      const slideNames = intro.getByRole('heading', { level: 2 });
      assert.equal(await slideNames.count(), 1, 'The intro shows one player at a time');
      const firstName = await slideNames.textContent();
      await intro.getByRole('button', { name: 'Next', exact: true }).click();
      await intro.getByText(`Player 2 of ${castCount}`, { exact: true }).waitFor({ timeout: 1000 });
      assert.notEqual(await slideNames.textContent(), firstName);
      assert.equal(room.phase, 'ROLE_REVEAL');
      await phone.getByRole('button', { name: 'Ready - watch the host screen' }).waitFor({ timeout: 2000 });
      await delay(300);
      assert.equal(room.phase, 'ROLE_REVEAL', 'The server holds Role Reveal while the slideshow plays');
      await intro.getByRole('button', { name: 'Skip Intro', exact: true }).click();
      await intro.waitFor({ state: 'hidden', timeout: 2000 });
      await host.locator('#host-phase-heading:focus').waitFor({ timeout: 1000 });
    }
    await waitForPhase(room, 'MOVEMENT');
    if (kind === 'precision') {
      assert.equal(await host.getByRole('dialog', { name: 'Cast intro' }).count(), 0);
      if (room.murdererId !== phones[0].id) {
        room.playerById(room.murdererId).role = 'SURVIVOR';
        room.murdererId = phones[0].id;
        room.playerById(room.murdererId).role = 'MURDERER';
      }
      await host.emulateMedia({ reducedMotion: 'reduce' });
      const help = phone.getByRole('button', { name: 'Craft key', exact: true });
      await help.tap({ timeout: 2000 });
      const key = phone.getByLabel('Craft key', { exact: true }).filter({ hasText: 'Lasts until it saves you' });
      for (const effect of ['Lasts until it saves you', '+1 Life (max 4)', 'Move 2 hexes']) {
        await key.getByText(effect, { exact: true }).waitFor();
      }
      await phone.keyboard.press('Escape');
      await key.waitFor({ state: 'hidden' });
    }
    room.recentMiniGameKinds = BRAWL_MINI_GAME_KINDS.filter((item) => item !== kind);
    if (kind === 'quick_draw') {
      room.timerScale = 1;
      for (const player of room.living()) player.lives = 4;
      await phone.evaluate(() => {
        window.realDateNow = Date.now;
        Date.now = () => window.realDateNow() + 10_000;
      });
      latePhone = await browser.newPage({ viewport: { width: 375, height: 667 }, hasTouch: true });
      lateSync = await bufferStateSync(latePhone);
      await latePhone.addInitScript(({ roomCode, token }) => {
        localStorage.setItem('hexpulsion.roomCode', roomCode);
        localStorage.setItem('hexpulsion.playerToken', token);
        localStorage.setItem('hexpulsion.onboarded', '1');
      }, { roomCode, token: phones[2].token });
      await latePhone.goto(`${web.resolvedUrls.local[0]}join/${roomCode}`);
    }
    for (const { id } of phones) room.placePlayer(id, 0, 0);
    for (const { socket } of phones.slice(1)) {
      if (latePhone && socket === phones[2].socket) room.submitMove(phones[2].id, { q: 0, r: 0 });
      else socket.emit('player:move', { q: 0, r: 0 });
    }
    room.submitMove(phones[0].id, { q: 0, r: 0 });
    await waitForPhase(room, 'ENCOUNTER_DECISION');
    if (kind === 'precision' && phones[0].id === room.murdererId) {
      const skipPoison = phone.getByRole('button', { name: 'Skip', exact: true });
      await skipPoison.waitFor({ timeout: 2000 });
      phoneSync.hold = true;
      await skipPoison.click();
      assert.equal(await skipPoison.getAttribute('aria-pressed'), 'true');
      assert.ok(await skipPoison.isDisabled());
      await phone.getByText('Sending…', { exact: true }).waitFor({ timeout: 1000 });
      phoneSync.hold = false;
      phoneSync.deliver?.();
      phoneSync.deliver = null;
      await phone.getByText('No poison this round', { exact: true }).waitFor({ timeout: 1000 });
    } else if (latePhone && phones[2].id === room.murdererId) await latePhone.getByRole('button', { name: 'Skip', exact: true }).click();
    else if (phones[0].id === room.murdererId) await phone.getByRole('button', { name: 'Skip', exact: true }).click();
    else phones.find(({ id }) => id === room.murdererId).socket.emit('player:skipPoison');
    if (room.phase === 'ENCOUNTER_DECISION') await host.getByRole('button', { name: 'Skip', exact: true }).click();
    await waitForPhase(room, 'MINIGAMES_AND_BOXES');
    const [contest] = room.miniGames;
    assert.equal(contest.kind, kind);
    for (const { socket, id } of phones) {
      if (id !== phones[0].id) socket.emit('player:minigame', { gameId: contest.id, tapToStart: true });
    }
    await board.waitFor({ timeout: 2500 });
    assert.equal(await washup.count(), 0, 'Results must not replace the board during a contest');
    for (const [index, { socket, id }] of phones.entries()) {
      if (kind === 'precision' || kind === 'speed_tap') {
        if (index === 0) {
          await phone.getByRole('button', { name: 'Tap to Start', exact: true }).click();
          if (kind === 'precision') {
            await phone.getByRole('button', { name: 'Stop', exact: true }).click({ timeout: 4000 });
            await phone.getByRole('heading', { name: 'Locked in', exact: true }).and(phone.locator(':focus')).waitFor({ timeout: 2000 });
            await phone.getByText('Answer received. Waiting for the other players…').waitFor();
          }
          else {
            await phone.getByRole('button', { name: 'TAP!', exact: true }).click();
            await phone.getByRole('button', { name: 'TAP!', exact: true }).click();
            await phone.getByRole('button', { name: 'TAP!', exact: true }).click();
            socket.emit('player:minigame', { gameId: contest.id, speedTapDone: true });
          }
        } else if (kind === 'precision') {
          socket.emit('player:minigame', { gameId: contest.id, precisionPos: index === 1 ? 0.5 : 0.1 });
        } else {
          for (let tap = 0; tap < index; tap++) socket.emit('player:minigame', { gameId: contest.id, speedTap: true });
          socket.emit('player:minigame', { gameId: contest.id, speedTapDone: true });
        }
      }
    }
    if (kind === 'quick_draw') {
      await Promise.all([phone, latePhone].map((page) => page.getByRole('button', { name: 'Tap to Start', exact: true }).click()));
      await phone.getByText('Waiting for everyone to start…', { exact: true }).waitFor({ timeout: 1000 });
      await phone.getByRole('button', { name: 'WAIT...', exact: true }).waitFor({ timeout: FIGHTER_LINEUP_MS + 1000 });
      assert.ok(Date.now() < contest.quickDraw.goAt, 'A skewed phone must still show WAIT before the cue');
      await Promise.all([phone, latePhone].map((page) => page.getByRole('button', { name: 'TAP!', exact: true }).waitFor({ timeout: 6000 })));
      phoneSync.hold = true;
      lateSync.hold = true;
      phones[1].socket.emit('player:minigame', { gameId: contest.id, quickDrawTap: true });
      await delay(550);
      assert.ok(phoneSync.deliver, 'Received a state update to deliver after a delay');
      phoneSync.hold = false;
      phoneSync.deliver();
      await phone.getByRole('button', { name: 'TAP!', exact: true }).click({ timeout: 1000 });
      await phone.getByText('1 taps', { exact: true }).waitFor({ timeout: 1000 });
      assert.equal(contest.quickDraw.penalties[phones[0].id] ?? 0, 0);
      const lateButton = latePhone.getByRole('button', { name: 'Time!', exact: true });
      await lateButton.waitFor({ timeout: 12000 });
      assert.ok(contest.quickDraw.taps[phones[0].id] >= 1, 'A delayed state sync must not drop a counted tap');
      await latePhone.close();
      await phone.evaluate(() => {
        Date.now = window.realDateNow;
        delete window.realDateNow;
      });
      room.timerScale = 0.25;
    }
    await washup.waitFor({ timeout: kind === 'quick_draw' ? 20000 : 8000 });
    assert.equal(await board.count(), 0, 'Wash-up must replace the map rather than covering it');
    if (kind !== 'quick_draw') {
      const headers = await washup.getByRole('rowheader').allTextContents();
      for (const name of ['Alex', 'Blair', 'Casey']) {
        assert.ok(headers.some((text) => text.includes(name)), `Wash-up should list ${name}`);
      }
      assert.ok(await washup.locator('tbody .feed-name').count() >= 3, 'Contest rows must show player avatars');
      const washupBox = await washup.boundingBox();
      const resultHeader = washup.getByRole('columnheader', { name: 'Result' });
      const resultBox = await resultHeader.boundingBox();
      assert.ok(washupBox && resultBox && resultBox.x + resultBox.width <= washupBox.x + washupBox.width + 1, 'Result column must stay inside the wash-up card');
      await washup.getByText('Winner', { exact: true }).waitFor();
      await washup.getByText('Loser', { exact: true }).waitFor();
    }
    await washup.getByText('What changed', { exact: true }).waitFor();
    await host.getByRole('button', { name: 'Continue', exact: true }).click({ timeout: 2500 });
    await board.waitFor({ timeout: 5000 });
    assert.equal(await washup.count(), 0, 'Ready-up must restore the map');
    if (kind === 'precision' && originalMurdererId && originalMurdererId !== room.murdererId) {
      room.playerById(room.murdererId).role = 'SURVIVOR';
      room.murdererId = originalMurdererId;
      room.playerById(originalMurdererId).role = 'MURDERER';
    }
  }
  const skip = host.getByRole('button', { name: 'Skip', exact: true });
  for (const player of room.living()) player.lives = 4;
  await skip.click();
  await waitForPhase(room, 'MOVEMENT');
  for (const tile of room.map) {
    tile.tile = 'wood';
    tile.cracking = false;
  }
  room.damageFeed.push({ id: 'previous-murder', kind: 'murder', text: 'Previous-round murder on Centre' });
  const [accuser, accused] = room.living().filter((player) => player.id !== room.murdererId);
  room.accuse(accuser.id, accused.id);
  for (const [index, { id }] of phones.entries()) room.placePlayer(id, index - 1, 0);
  await skip.click();
  for (let i = 0; i < 6 && room.phase !== 'ROUND_SUMMARY_AND_COLLAPSE'; i++) await skip.click();
  await washup.getByText('What changed', { exact: true }).waitFor({ timeout: 8000 });
  const changeCard = washup.getByRole('listitem').filter({ hasText: accuser.name });
  try {
    await changeCard.getByText(/Lost \d+ li/).waitFor({ timeout: 5000 });
  } catch {
    await host.reload();
    await washup.getByText('What changed', { exact: true }).waitFor({ timeout: 8000 });
    await changeCard.getByText(/Lost \d+ li/).waitFor({ timeout: 8000 });
  }
  assert.ok(await changeCard.locator('.feed-name').count() >= 1, 'What changed cards must show player avatars');
  assert.equal(room.lastSummary.some((event) => event.kind === 'accusation' || event.text.includes('Previous-round murder')), false);
  await phone.getByRole('heading', { name: 'Summary' }).waitFor();
  assert.equal(await phone.getByText('Previous-round murder on Centre', { exact: true }).count(), 0);
  if (await host.getByRole('button', { name: 'Continue', exact: true }).count()) {
    await host.getByRole('button', { name: 'Continue', exact: true }).click();
  } else {
    await host.getByLabel('1 seconds left', { exact: true }).waitFor({ timeout: 3000 });
  }
  await board.waitFor({ timeout: 5000 });

  for (const tile of room.map) tile.collapsed = tile.q !== 0 || tile.r !== 0;
  assert.equal(room.living().length, 3);
  for (const player of room.living()) {
    player.lives = 1;
    player.shields = 0;
  }
  await skip.click();
  await waitForPhase(room, 'MINIGAMES_AND_BOXES');
  await host.getByText('Bottom half: 1 damage this clash.', { exact: false }).waitFor();
  await host.emulateMedia({ reducedMotion: 'no-preference' });
  await skip.click();
  const tribute = host.getByRole('dialog', { name: 'Fallen tribute' });
  await tribute.waitFor({ timeout: 2000 });
  const [fallen] = room.players.filter((player) => !player.isAlive);
  assert.ok(fallen);
  await tribute.getByText(fallen.name, { exact: true }).waitFor();
  await host.keyboard.press('Escape');
  await tribute.waitFor({ state: 'hidden' });
  await host.locator('#host-continue:focus').waitFor({ timeout: 1000 });
  await washup.getByText('What changed', { exact: true }).waitFor();
  assert.equal(await board.count(), 0);
  assert.equal(room.showdown, true);
  assert.equal(room.living().length, 2);
  assert.notEqual(room.phaseEndsAt, null);
  // Keep the recap up long enough to reconnect, but not long enough to replay tribute.
  room.phaseEndsAt = Date.now() + 5500;
  await host.reload();
  await washup.waitFor({ timeout: 5000 });
  assert.equal(await tribute.count(), 0, 'Late reconnects should show the recap rather than a cut-short tribute');
  await host.getByRole('button', { name: 'Skip', exact: true }).click();
  await waitForPhase(room, 'MINIGAMES_AND_BOXES');
  await host.locator('.fighter-title').first().waitFor({ timeout: 3000 });
  for (const game of room.miniGames) for (const id of game.playerIds) room.tapToStart(id, game.id);
  await host.getByText('SHOWDOWN', { exact: true }).waitFor({ timeout: FIGHTER_LINEUP_MS + 2000 });
  for (let i = 0; i < 16 && room.phase !== 'GAME_OVER'; i++) {
    if (room.phase === 'MINIGAMES_AND_BOXES') await skip.click();
    if (room.phase === 'GAME_OVER') break;
    if (i === 0 && !room.winnerId) {
      await waitForPhase(room, 'ROUND_SUMMARY_AND_COLLAPSE');
      room.phaseEndsAt = Date.now() + 5500;
      await host.reload();
      await washup.waitFor({ timeout: 5000 });
      assert.equal(await tribute.count(), 0, 'Reconnecting must not replay a previous round’s tribute');
    }
    await host.emulateMedia({ reducedMotion: 'reduce' });
    if (room.phase === 'ROUND_SUMMARY_AND_COLLAPSE') {
      await washup.getByText('What changed', { exact: true }).waitFor({ timeout: 4000 });
      await host.getByRole('button', { name: 'Skip', exact: true }).click();
    }
    if (room.winnerId) await waitForPhase(room, 'GAME_OVER');
    else await waitForPhase(room, 'MINIGAMES_AND_BOXES');
  }
  await waitForPhase(room, 'GAME_OVER');
  await host.getByRole('button', { name: 'Play again', exact: true }).waitFor();
  await host.locator('[data-winner-celebration="true"]').waitFor({ timeout: 3000 });
  await host.getByText('CHAMPION', { exact: true }).waitFor();
  assert.equal(await host.getByText('SHOWDOWN', { exact: true }).count(), 0);
  assert.equal(await host.getByText('Get ready', { exact: true }).count(), 0);
  await phone.close();
  phones.forEach(({ socket }) => socket.disconnect());
  for (let i = 0; i < 250 && backend.io.sockets.sockets.size > 1; i++) await delay(20);
  assert.equal(backend.io.sockets.sockets.size, 1);
  if (production) acksToDrop = 2;
  else backend.rooms.delete(roomCode);
  const [disconnectedHost] = backend.io.sockets.sockets.values();
  disconnectedHost.conn.close();
  if (production) {
    const retry = host.getByRole('button', { name: 'Retry', exact: true });
    await retry.waitFor({ timeout: 10000 });
    backend.rooms.delete(roomCode);
    await retry.click();
  }
  await host.getByRole('button', { name: 'Create new room', exact: true }).waitFor({ timeout: 5000 });
  assert.equal(backend.rooms.size, 0, 'An expired session must not silently create a replacement');
  await host.getByRole('button', { name: 'Create new room', exact: true }).click({ timeout: 10000 });
  await host.getByRole('heading', { name: /^[A-Z0-9]{4}$/ }).waitFor({ timeout: 5000 });
  assert.equal(backend.rooms.size, 1);
  const [timedRoom] = backend.rooms.values();
  await host.emulateMedia({ reducedMotion: 'reduce' });
  for (const name of ['Dana', 'Evan', 'Frankie', 'Gale', 'Harper']) {
    const player = timedRoom.addPlayer(name, { type: 'emoji', value: '🦊' }, '19-35');
    timedRoom.completeOnboarding(player.id);
  }
  timedRoom.startGame();
  for (const disconnect of [false, true]) {
    const now = Date.now();
    timedRoom.expirePhase(now);
    assert.equal(timedRoom.phase, 'MOVEMENT');
    for (const tile of timedRoom.map) {
      tile.tile = 'wood';
      tile.cracking = false;
    }
    const active = timedRoom.map.filter((hex) => !hex.collapsed);
    timedRoom.living().forEach((player, index) => {
      const hex = active[index] ?? active[0];
      timedRoom.placePlayer(player.id, hex.q, hex.r);
    });
    for (let i = 0; i < 6 && timedRoom.phase !== 'MINIGAMES_AND_BOXES'; i++) timedRoom.expirePhase(now);
    assert.equal(timedRoom.phase, 'MINIGAMES_AND_BOXES');
    const victims = timedRoom.living().slice(0, disconnect ? 1 : 2);
    for (const victim of victims) {
      victim.lives = 1;
      const falling = timedRoom.map.find((hex) => hex.q === victim.q && hex.r === victim.r);
      if (falling) falling.cracking = true;
    }
    timedRoom.phaseEndsAt = Date.now();
    await tribute.waitFor({ timeout: 5000 });
    if (disconnect) {
      const [hostPeer] = backend.io.sockets.sockets.values();
      hostPeer.conn.close();
      await host.getByText('Host disconnected. Reconnecting…', { exact: true }).waitFor({ timeout: 3000 });
      await host.locator('#host-phase-heading').waitFor({ timeout: 5000 });
      assert.equal(await tribute.count(), 0, 'Reconnecting in the same tab cannot restart a tribute');
      await washup.waitFor({ timeout: 1000 });
    } else {
      await tribute.getByText('Fallen 1 of 2', { exact: true }).waitFor({ timeout: 3000 });
      await tribute.getByText('has fallen', { exact: true }).waitFor();
      assert.equal(await tribute.locator('.cinematic-frame').evaluate((el) => getComputedStyle(el).animationName), 'none',
        'Reduced motion keeps the announcement but drops the movement');
      const live = tribute.locator('[aria-live="polite"]');
      await live.getByText(/^Fallen 1 of 2: .+ has fallen$/).waitFor();
      await live.evaluate((el) => {
        window.liveHistory = [];
        new MutationObserver((records) => {
          for (const record of records) {
            if (record.type === 'characterData') window.liveHistory.push(record.oldValue);
            record.addedNodes.forEach((node) => window.liveHistory.push(node.textContent));
          }
          window.liveHistory.push(el.textContent);
        }).observe(el, { childList: true, characterData: true, characterDataOldValue: true, subtree: true });
      });
      await tribute.getByRole('button', { name: 'Next', exact: true }).click();
      await live.getByText(/^Fallen 2 of 2: \S+$/).waitFor({ timeout: 1000 });
      assert.ok(!(await host.evaluate(() => window.liveHistory)).some((text) => /^Fallen 2 of 2: .+ has fallen$/.test(text)),
        'The next fallen slide must not inherit the previous slide\'s "has fallen"');
      await live.getByText(/^Fallen 2 of 2: .+ has fallen$/).waitFor({ timeout: 3000 });
      await tribute.waitFor({ state: 'hidden', timeout: 8000 });
      await host.locator('#host-continue:focus').waitFor({ timeout: 1000 });
      await washup.waitFor({ timeout: 1000 });
      const recapAt = performance.now();
      if (await host.getByRole('button', { name: 'Continue', exact: true }).count()) {
        await delay(800);
        await host.getByRole('button', { name: 'Continue', exact: true }).click();
      }
      await board.waitFor({ timeout: 6000 });
      assert.ok(performance.now() - recapAt >= 800, 'The map must leave time to read the recap after the tribute');
      assert.equal(timedRoom.phase, 'NEXT_ROUND_READY');
    }
  }
  const narrowHost = await browser.newPage({ viewport: { width: 375, height: 667 } });
  await narrowHost.goto(`${web.resolvedUrls.local[0]}host`);
  const narrowCode = await narrowHost.getByRole('heading', { name: /^[A-Z0-9]{4}$/ }).textContent();
  const narrowRoom = backend.rooms.get(narrowCode);
  assert.ok(narrowRoom);
  for (let i = 1; i <= 20; i++) {
    const player = narrowRoom.addPlayer(`Contestant ${i}`, { type: 'emoji', value: '🦊' }, '19-35');
    narrowRoom.completeOnboarding(player.id);
  }
  await narrowHost.reload();
  await narrowHost.getByRole('button', { name: /^Start/ }).click();
  const narrowIntro = narrowHost.getByRole('dialog', { name: 'Cast intro' });
  await narrowIntro.getByText('Player 1 of 20', { exact: true }).waitFor({ timeout: 4000 });
  const slideName = await narrowIntro.getByRole('heading', { name: 'Contestant 1', exact: true }).boundingBox();
  assert.ok(slideName.y + slideName.height <= 667, 'Each slide fits a narrow host screen without scrolling');
  const skipBox = await narrowIntro.getByRole('button', { name: 'Skip Intro', exact: true }).boundingBox();
  assert.ok(skipBox.x + skipBox.width <= 375, 'Skip stays reachable on a narrow host screen');
  console.log('Chromium: mobile Craft Key; ranked Brawl contests; recap, Centre Brawl, and Showdown wash-up.');
} finally {
  phones.forEach(({ socket }) => socket.disconnect());
  await browser?.close();
  await web?.close();
  await backend.close();
}
