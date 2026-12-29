import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium, webkit } from 'playwright';
import { io } from 'socket.io-client';
import { preview } from 'vite';
import { BRAWL_MINI_GAME_KINDS, DUEL_MINI_GAME_KINDS } from '../server/src/game/miniGameRotation.ts';
import { createHexpulsionServer } from '../server/src/server.ts';

const VIEWPORTS = [
  { width: 1280, height: 720 },
  { width: 1280, height: 660 },
];

async function waitFor(pred, label, tries = 240) {
  for (let i = 0; i < tries; i++) {
    if (await pred()) return;
    await delay(50);
  }
  assert.fail(`Timed out waiting for ${label}`);
}

async function assertFits(page, label) {
  const height = page.viewportSize().height;
  const width = page.viewportSize().width;
  const report = await page.evaluate(({ height, width }) => {
    const shell = document.querySelector('.host-shell');
    const root = document.documentElement;
    const box = shell?.getBoundingClientRect();
    const overflowY = Math.max(root.scrollHeight, document.body.scrollHeight) - window.innerHeight;
    const overflowX = Math.max(root.scrollWidth, document.body.scrollWidth) - window.innerWidth;
    const clipped = [];
    for (const node of document.querySelectorAll('.host-shell *')) {
      const style = getComputedStyle(node);
      if (style.display === 'none' || style.visibility === 'hidden') continue;
      const rect = node.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2) continue;
      if (rect.bottom > height + 2 || rect.right > width + 2 || rect.top < -2 || rect.left < -2) {
        if (node.closest('.audio-credits, .sr-only, [hidden]')) continue;
        let parent = node.parentElement;
        let inScroller = false;
        while (parent && parent !== shell) {
          const overflowY = getComputedStyle(parent).overflowY;
          const overflowX = getComputedStyle(parent).overflowX;
          if (overflowY === 'auto' || overflowY === 'scroll' || overflowX === 'auto' || overflowX === 'scroll') {
            inScroller = true;
            break;
          }
          parent = parent.parentElement;
        }
        if (inScroller) continue;
        clipped.push({
          tag: node.tagName,
          cls: String(node.className ?? '').slice(0, 80),
          text: (node.textContent ?? '').trim().slice(0, 40),
        });
      }
    }
    return {
      overflowX,
      overflowY,
      shellBottom: box?.bottom ?? 0,
      clipped: clipped.slice(0, 8),
    };
  }, { height, width });
  assert.ok(report.shellBottom > 0, `${label}: missing host shell`);
  assert.ok(report.overflowY <= 2, `${label}: vertical overflow ${report.overflowY}`);
  assert.ok(report.overflowX <= 2, `${label}: horizontal overflow ${report.overflowX}`);
  assert.ok(report.shellBottom <= height + 2, `${label}: shell taller than viewport`);
  assert.equal(report.clipped.length, 0, `${label}: clipped ${JSON.stringify(report.clipped)}`);
}

async function joinPlayers(target, roomCode, names) {
  const phones = [];
  for (const name of names) {
    const socket = io(target, { transports: ['websocket'], forceNew: true });
    const joined = await socket.timeout(4000).emitWithAck('player:join', {
      roomCode,
      name,
      avatar: { type: 'emoji', value: '🦊' },
      ageBracket: '19-35',
    });
    assert.equal(joined.ok, true, joined.message);
    socket.emit('player:onboarded');
    phones.push({ socket, id: joined.playerId, name });
  }
  return phones;
}

async function skipIntro(page) {
  const intro = page.getByRole('dialog', { name: 'Cast intro' });
  if (await intro.count()) {
    const skip = intro.getByRole('button', { name: /skip|close|got it/i });
    if (await skip.count()) await skip.first().click().catch(() => {});
    else await page.keyboard.press('Escape').catch(() => {});
  }
}

async function reachMovement(page, room, phones) {
  await waitFor(() => ['ROLE_REVEAL', 'NEXT_ROUND_READY', 'MOVEMENT'].includes(room.phase), `phase ${room.phase}`);
  await skipIntro(page);
  if (room.phase !== 'MOVEMENT') {
    for (const phone of phones) phone.socket.emit('player:ready');
    if (room.phase === 'ROLE_REVEAL' || room.phase === 'NEXT_ROUND_READY') {
      try { room.expirePhase(); } catch { /* already advanced */ }
    }
  }
  await waitFor(() => room.phase === 'MOVEMENT', 'movement');
}

async function startForcedGame(room, kind, pool) {
  room.recentMiniGameKinds = [...pool.filter((item) => item !== kind), 'trivia'];
  for (const player of room.players) room.placePlayer(player.id, 0, 0);
  for (const player of room.living()) room.submitMove(player.id, { q: player.q, r: player.r });
  if (room.phase === 'REVEAL_AND_BOX') room.expirePhase();
  if (room.phase === 'ENCOUNTER_DECISION') {
    for (const player of room.living()) {
      try { room.submitEncounter(player.id, 'fight'); } catch { /* already chosen */ }
    }
    if (room.phase === 'ENCOUNTER_DECISION') room.expirePhase();
  }
  await waitFor(() => room.miniGames.some((game) => game.kind === kind), `${kind} start`);
  const game = room.miniGames.find((item) => item.kind === kind);
  for (const id of game.playerIds) {
    try { room.tapToStart(id, game.id); } catch { /* already started */ }
  }
  await waitFor(() => game.playStarted, `${kind} play`);
  return game;
}

async function finishRound(page, room, phones) {
  if (room.phase === 'MINIGAMES_AND_BOXES') {
    try { room.expirePhase(); } catch { /* already done */ }
  }
  await waitFor(() => room.phase === 'ROUND_SUMMARY_AND_COLLAPSE' || room.phase === 'GAME_OVER', 'washup');
  if (room.phase === 'GAME_OVER') return;
  const cont = page.getByRole('button', { name: 'Continue' });
  if (await cont.count()) await cont.click().catch(() => {});
  else {
    try { room.expirePhase(); } catch { /* host already continued */ }
  }
  await waitFor(() => room.phase === 'NEXT_ROUND_READY' || room.phase === 'MOVEMENT' || room.phase === 'GAME_OVER', 'next ready');
  if (room.phase === 'NEXT_ROUND_READY') {
    for (const phone of phones) phone.socket.emit('player:ready');
    try { room.expirePhase(); } catch { /* advanced */ }
  }
  await waitFor(() => room.phase === 'MOVEMENT' || room.phase === 'GAME_OVER', 'next movement');
}

async function runEngine(engine, browserType) {
  const backend = createHexpulsionServer({ persist: false, timerScale: 0.2 });
  await new Promise((resolve) => backend.httpServer.listen(0, '127.0.0.1', resolve));
  const target = `http://127.0.0.1:${backend.httpServer.address().port}`;
  const web = await preview({
    configFile: 'web/vite.config.ts',
    preview: { host: '127.0.0.1', port: 0, proxy: { '/socket.io': { target, ws: true } } },
  });
  const browser = await browserType.launch({ headless: true });
  try {
    for (const viewport of VIEWPORTS) {
      const page = await browser.newPage({ viewport });
      await page.goto(`${web.resolvedUrls.local[0]}host`);
      const roomCode = await page.getByRole('heading', { name: /^[A-Z0-9]{4}$/ }).innerText({ timeout: 8000 });
      const room = backend.rooms.get(roomCode);
      assert.ok(room);
      assert.equal(room.includeTrivia, true);
      await page.getByRole('switch', { name: 'Trivia: On' }).waitFor({ timeout: 5000 });
      await assertFits(page, `${engine} lobby ${viewport.width}x${viewport.height}`);

      const names = viewport.height === 720 ? ['Alex', 'Blair'] : ['Alex', 'Blair', 'Casey'];
      const phones = await joinPlayers(target, roomCode, names);
      await page.getByRole('button', { name: /^Start/ }).click();
      await reachMovement(page, room, phones);
      await page.locator('svg').first().waitFor({ timeout: 5000 });
      await assertFits(page, `${engine} hex board ${viewport.width}x${viewport.height}`);

      if (phones.length === 2) {
        await startForcedGame(room, 'tic_tac_toe', DUEL_MINI_GAME_KINDS);
        await page.locator('[data-ttt-host="true"]').waitFor({ timeout: 8000 });
        await page.locator('[data-ttt-mark="X"]').waitFor();
        await page.locator('[data-ttt-mark="O"]').waitFor();
        await assertFits(page, `${engine} tic-tac-toe ${viewport.width}x${viewport.height}`);
        await finishRound(page, room, phones);

        await startForcedGame(room, 'pointless', DUEL_MINI_GAME_KINDS);
        const game = room.miniGames.find((item) => item.kind === 'pointless');
        const playAt = (game?.playStartsAt ?? Date.now()) + 20;
        for (const player of room.players) {
          room.submitMinigame(player.id, { gameId: game.id, pointlessAnswer: player.name === 'Alex' ? 'Walthamstow' : 'Brixton' }, playAt);
        }
        await page.locator('[data-pointless-host]').waitFor({ timeout: 8000 });
        await assertFits(page, `${engine} pointless ${viewport.width}x${viewport.height}`);
        await finishRound(page, room, phones);

        await startForcedGame(room, 'wordle', DUEL_MINI_GAME_KINDS);
        await page.locator('[data-wordle-grid="true"]').first().waitFor({ timeout: 8000 });
        await assertFits(page, `${engine} wordle ${viewport.width}x${viewport.height}`);
      } else {
        await startForcedGame(room, 'cut_the_wire', BRAWL_MINI_GAME_KINDS);
        await page.locator('[data-cut-the-wire="true"]').waitFor({ timeout: 8000 });
        await assertFits(page, `${engine} cut the wire ${viewport.width}x${viewport.height}`);
      }

      for (const phone of phones) phone.socket.close();
      await page.close();
    }
  } finally {
    await browser.close();
    await web.close();
    await backend.close();
  }
}

await runEngine('chromium', chromium);
await runEngine('webkit', webkit);
console.log('host fit checks passed');
