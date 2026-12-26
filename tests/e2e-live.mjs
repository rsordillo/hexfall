import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { io } from 'socket.io-client';

const base = process.env.HEXFALL_BASE ?? 'http://127.0.0.1:3000';
const hostKey = process.env.HEXFALL_HOST_KEY;
assert(hostKey, 'Set HEXFALL_HOST_KEY to the local test server key.');
const browser = await chromium.launch();
const fillers = [];

async function phone() {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  await context.addInitScript(() => {
    Object.defineProperty(navigator, 'wakeLock', {
      value: { request: () => Promise.reject(new Error('Wake Lock denied by test')) },
    });
  });
  return context.newPage();
}

async function join(page, code, name) {
  await page.goto(`${base}/?room=${code}`);
  await page.getByRole('textbox', { name: 'Your name' }).fill(name);
  assert(page.url().endsWith(`/join/${code}`), 'Join code should redirect to the controller');
  await page.getByRole('button', { name: 'Join', exact: true }).click();
  await page.getByRole('heading', { name: 'Move & Gather' }).waitFor();
}

async function finishGuide(page) {
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByRole('button', { name: "Let's play" }).click();
  await page.getByRole('heading', { name: 'Lobby' }).waitFor();
}

// Fill the outer ring so the phone can reach a duel regardless of the spawn order.
async function fillOuterRing(roomCode, matchId, phaseId) {
  for (let i = 4; i <= 12; i++) {
    const socket = io(base, { timeout: 3000, reconnection: false });
    fillers.push(socket);
    const result = await socket.timeout(3000).emitWithAck('player:join', {
      roomCode, name: `Guest ${i}`, avatar: { type: 'emoji', value: '🦊' },
    });
    assert.equal(result.ok, true, result.message);
    socket.emit('player:onboarded', { roomCode, matchId, phaseId });
  }
}

function syncFrame(frame) {
  if (typeof frame === 'string' && frame.startsWith('42["state:sync",')) return JSON.parse(frame.slice(2))[1];
}

try {
  const host = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  let boardState;
  host.on('websocket', (ws) => ws.on('framereceived', ({ payload }) => {
    boardState = syncFrame(payload)?.public ?? boardState;
  }));
  assert.equal((await host.goto(`${base}/host`)).status(), 200);
  const key = host.getByLabel('Host key');
  await key.fill('wrong-test-key');
  await host.getByRole('button', { name: 'Open room' }).click();
  await host.getByRole('alert').getByText(/Enter the host key/).waitFor();
  await key.fill(hostKey);
  await host.getByRole('button', { name: 'Open room' }).click();
  const codeHeading = host.getByRole('heading', { name: /^[A-Z0-9]{4}$/ });
  const code = await codeHeading.innerText();
  const playerPages = await Promise.all([phone(), phone(), phone()]);
  const [alex, blair, casey] = playerPages;
  for (const [i, name] of ['Alex', 'Blair', 'Casey'].entries()) await join(playerPages[i], code, name);
  const start = host.getByRole('button', { name: 'Start', exact: true });
  assert(await start.isDisabled(), 'The unfinished guide must block Start');
  await Promise.all(playerPages.map(finishGuide));

  const guide = alex.getByRole('button', { name: 'How to play' });
  const guideDialog = alex.getByRole('dialog', { name: 'How to play' });
  await guide.click();
  await guideDialog.getByRole('button', { name: 'Close' }).click();
  assert(await guide.evaluate((el) => el === document.activeElement), 'Closing the guide must return focus');
  await guide.press('Enter');
  await guideDialog.waitFor();
  await alex.keyboard.press('Escape');
  await guideDialog.waitFor({ state: 'hidden' });
  assert(await guide.evaluate((el) => el === document.activeElement), 'Escape must return guide focus');
  await alex.getByRole('heading', { name: 'Lobby' }).waitFor();
  const latest = await alex.context().newPage();
  const answers = [];
  await latest.routeWebSocket('**/socket.io/**', (phoneSocket) => {
    const serverSocket = phoneSocket.connectToServer();
    let hideConfirmation = false;
    phoneSocket.onMessage((frame) => {
      if (typeof frame === 'string' && frame.startsWith('42["player:minigame",')) {
        answers.push(JSON.parse(frame.slice(2))[1]);
        if (answers.length === 1) {
          phoneSocket.close({ code: 1012 });
          return;
        }
        hideConfirmation = answers.length === 2;
      }
      serverSocket.send(frame);
    });
    serverSocket.onMessage((frame) => {
      if (hideConfirmation && syncFrame(frame)?.private?.submittedMiniGame) {
        phoneSocket.close({ code: 1012 });
        return;
      }
      phoneSocket.send(frame);
    });
  });
  await latest.goto(`${base}/join/${code}`);
  await latest.getByRole('heading', { name: 'Lobby' }).waitFor();
  await alex.getByText('Another tab took over your seat.', { exact: false }).waitFor();
  await latest.reload();
  await latest.getByRole('heading', { name: 'Lobby' }).waitFor();
  await host.reload();
  assert.equal(await codeHeading.innerText(), code, 'Host refresh must retain the room');

  await fillOuterRing(code, boardState.matchId, boardState.phaseId);
  await host.getByText('Ready to start', { exact: true }).waitFor();
  await start.click();
  await latest.getByRole('heading', { name: 'Your role' }).waitFor();
  const ready = latest.getByRole('button', { name: 'Ready for Next Round' });
  await ready.click();
  await host.getByRole('button', { name: 'Skip ready-up' }).click();
  const stay = latest.getByRole('button', { name: 'Stay', exact: true });
  await stay.waitFor();
  for (const page of [latest, host]) {
    const timer = await page.locator('[aria-label$=" seconds left"]').getAttribute('aria-label');
    await page.waitForFunction((initial) => {
      const current = document.querySelector('[aria-label$=" seconds left"]')?.getAttribute('aria-label');
      return current && parseInt(current, 10) < parseInt(initial, 10);
    }, timer, { timeout: 3500 });
  }
  const compass = /^(N|NE|NW|S|SE|SW)$/;
  const direction = latest.getByRole('button', { name: compass });
  assert.deepEqual(await direction.allTextContents(), ['NW', 'N', 'NE', 'SW', 'S', 'SE']);
  await stay.click();
  await latest.getByRole('button', { name: 'Stay', exact: true, pressed: true }).waitFor();
  const legal = await direction.all();
  let moved = false;
  for (const candidate of legal) {
    if (await candidate.isEnabled()) {
      await candidate.click();
      await latest.getByRole('button', { name: compass, pressed: true }).waitFor();
      moved = true;
      break;
    }
  }
  assert(moved, 'At least one adjacent active hex should be selectable');
  const box = await stay.boundingBox();
  assert(box && box.height >= 40 && box.width >= 60, 'Mobile movement controls should be thumb-sized');
  const craft = latest.getByRole('button', { name: 'Craft', exact: true });
  await craft.click();
  const crafting = latest.getByRole('dialog', { name: 'Craft' });
  await crafting.getByText('2 wood + 1 iron').waitFor();
  await crafting.getByText('2 food + 1 wood').waitFor();
  await latest.keyboard.press('Escape');
  assert(await craft.evaluate((el) => el === document.activeElement), 'Escape must return Craft focus');
  await Promise.all([blair, casey].map((page) => page.getByRole('button', { name: 'Stay', exact: true }).waitFor()));
  const survivor = await blair.getByRole('button', { name: 'Accuse', exact: true }).count() ? blair : casey;
  const accuse = survivor.getByRole('button', { name: 'Accuse', exact: true });
  await accuse.click();
  const accusation = survivor.getByRole('dialog', { name: 'Accuse' });
  await accusation.getByText(/Wrong: you lose 1 life/).waitFor();
  await survivor.keyboard.press('Escape');
  assert(await accuse.evaluate((el) => el === document.activeElement), 'Escape must return Accuse focus');
  const map = latest.getByRole('button', { name: 'Map', exact: true });
  await map.click();
  await latest.getByRole('dialog', { name: 'Map' }).getByRole('button', { name: 'Close', exact: true }).click();
  assert(await map.evaluate((el) => el === document.activeElement), 'Closing the map must return focus');
  const board = await host.locator('svg[viewBox="0 0 640 560"]').boundingBox();
  assert(board && board.width > 400, 'The map should fit the host display');

  const at = boardState.players.find((p) => p.name === 'Alex');
  const directions = { NW: [-1, 0], N: [0, -1], NE: [1, -1], SW: [-1, 1], S: [0, 1], SE: [1, 0] };
  const towardNeighbor = Object.entries(directions).find(([, [dq, dr]]) =>
    boardState.players.some((p) => p.q === at.q + dq && p.r === at.r + dr));
  assert(towardNeighbor, 'Alex must have a neighbor on the full outer ring');
  await latest.getByRole('button', { name: towardNeighbor[0], exact: true }).click();
  await latest.getByRole('button', { name: 'Fight', exact: true }).click({ timeout: 30_000 });
  await map.click();
  await latest.getByRole('dialog', { name: 'Map' }).waitFor({ state: 'hidden', timeout: 20_000 });
  const triviaHeading = latest.getByRole('heading', { name: 'Trivia', exact: true });
  await triviaHeading.waitFor();
  await latest.waitForFunction(() => document.activeElement?.textContent === 'Trivia');
  await latest.keyboard.press('Tab');
  const answer = latest.locator('section').filter({ has: triviaHeading }).getByRole('button').first();
  assert(await answer.evaluate((el) => el === document.activeElement), 'Tab from the trivia heading must reach the first answer');
  await latest.keyboard.press('Enter');
  await latest.getByRole('heading', { name: 'Locked', exact: true }).waitFor({ timeout: 8000 });
  assert.equal(answers.length, 2, 'Retry the dropped answer, but never retry after the server accepted it');
  assert.deepEqual(answers[1], answers[0], 'A retry must preserve the original choice and elapsed time');
  await latest.reload();
  await latest.getByRole('heading', { name: 'Locked', exact: true }).waitFor();

  host.once('dialog', (dialog) => dialog.dismiss());
  await host.getByRole('button', { name: 'End room', exact: true }).click();
  assert.equal(await codeHeading.innerText(), code, 'Cancel must preserve the room');

  await map.click();
  await host.getByRole('button', { name: 'Skip ready-up' }).click();
  const showingConfirm = host.waitForEvent('dialog');
  const ending = host.getByRole('button', { name: 'End room', exact: true }).click({ timeout: 60_000 });
  const confirmation = await showingConfirm;
  try {
    await latest.getByRole('dialog', { name: 'Map' }).getByRole('status').getByText(/Outer ring falls in 2 rounds/).waitFor({ timeout: 45_000 });
  } finally {
    await confirmation.accept();
    await ending;
  }
  for (const page of [latest, blair, casey]) await page.getByText('Room ended. Ask the host for a new code.').waitFor();
  await host.getByRole('heading', { name: 'Host Hexfall' }).waitFor();
  console.log('Browser journeys passed: host key, QR route, guides, takeover, refresh, both countdowns, dialogs, trivia recovery, and End Room.');
} finally {
  await browser.close();
  for (const socket of fillers) socket.disconnect();
}
