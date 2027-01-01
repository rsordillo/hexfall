# Hexpulsion

Hexpulsion is a couch-party elimination game. One TV or laptop shows the board. Everyone else joins on a phone by scanning a QR code. Players move across a hex map, gather resources, craft powers, and play short mini-games when they meet. The last player with lives wins.

See [CHANGELOG.md](./CHANGELOG.md) for what changed for players and hosts.

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/rsordillo/hexpulsion)

This creates a free web service from `render.yaml`.

![Landing page on a phone](./docs/screenshots/hexpulsion-landing-320x568.png)

![Host board on a TV-sized screen](./docs/screenshots/hexpulsion-host-1280x720.png)

## What you need

- A computer to host the game, with Node.js 22.12 or newer
- A TV or laptop browser for the host board
- A phone browser for each player, on the same network as the host, or reachable through a public URL
- No player accounts and no app install

## Quick start

### Host

1. Install and start the game. See [Run locally](#run-locally).
2. Open `/host` on the big screen.
3. Wait for players to join, or add bots in the lobby.
4. Press Start when at least 2 seats are filled, every human is connected, and every human has finished the how-to-play cards. If the 2-minute lobby countdown ends and those conditions are met, the match starts on its own.

### Players

1. Scan the QR code on the host screen, or open the join link and enter the 4-letter room code.
2. Choose a name, an avatar, and an age bracket.
3. Finish the how-to-play cards. The host can start once every human has done that and is still connected.

## How to play

### Aim

Stay alive. Each player starts with 3 lives and can hold at most 4, or 6 in the final Showdown. A player with 0 lives is eliminated. The last living player wins. If every remaining player is eliminated in the same wash-up, the eliminated player with the most resources wins.

### Lobby and joining

The host screen shows a room code and a QR code. Phones open `/join/ABCD` for that code. A room holds 2 to 20 seats. The lobby can add bots up to the seat limit. If the room is full, a new human takes a bot seat.

The lobby countdown is 2 minutes. The host can add 1 minute. When the countdown ends, connected players are marked ready.

Host lobby settings:

- Bot count
- Trivia on or off. Trivia starts on.
- Mass Brawl on or off. It starts on.
- Murderer on or off. It starts on.
- Games tab: turn individual mini-games on or off. Every default game starts on. At least one Duel game and one Brawl game must stay on. If Trivia is off, it stays out of the live pools.

The host can pause. A pause freezes timers. Crafting is blocked until the host resumes.

### A round

1. Role reveal, on the first round only.
2. Movement, 25 seconds. Players move or stay, and may accuse if the Murderer is on.
3. Reveal, 15 seconds.
4. Encounter, 22 seconds. Two players on the same hex may fight or make peace. Three or more start a Brawl. A player alone on a hex may challenge another player to a Duel, or skip.
5. Mini-games, up to 34 seconds, plus time to read the result.
6. Wash-up. Lives, shields, collapsed tiles, and resources are shown. A contest wash-up advances after 5 seconds. The host can continue sooner. A Showdown result stays up for 4 seconds.
7. Ready for the next round. When every required connected living player is ready, the next round starts in 5 seconds. If someone has not readied, the fallback wait is 36 seconds.

### Movement and the shrinking map

During Movement, tap a neighbouring active hex or Stay. Everyone moves in the same 25 seconds. Double Move lets you move up to 2 hexes, and only during Movement.

The board is a 19-hex grid. The number of open hexes at the start is the player count plus 4, with a minimum of 3 and a maximum of 19. Outer tiles crack with a one-round warning, then fall. A living player left on a fallen tile loses 1 life, unless a Shield blocks it, and is pushed inward. The centre hex does not fall.

When only one hex remains and more than two players are still alive, they fight Centre Brawl clashes. The bottom half take damage equal to the clash number, so the first clash costs 1 life and later clashes cost more. When two players remain on that last hex, Showdown starts.

Twice a match, if Mass Brawl is on, a Mass Brawl box appears. The player who steps on it stays out. Everyone else is pulled to the centre.

### Resources and trading

Hexes hold Wood, Food, or Iron. Finish a round on one of those hexes to gain 1 of that resource.

During a live match, players can offer a trade to one or more other players. During Movement, a player can also trade 3 of one resource to the bank for 1 of another.

The TV does not show resource counts.

### Crafting

| Item | Cost | Limit |
| --- | --- | --- |
| Shield | 2 Wood, 1 Food, 1 Iron | One Shield at a time |
| Extra Life | 1 Wood, 2 Food, 1 Iron | Cannot go above the life cap |
| Double Move | 1 Wood, 1 Food, 1 Iron | Movement only. Spent only when a 2-hex move locks in |
| Invisibility Cloak | 1 Wood, 1 Food, 2 Iron | Movement only. Hides the player and skips duels for 1 round |

Shield and Extra Life can be crafted at any point in a live match, including while waiting or during a mini-game. If you craft either one during a mini-game you are playing, it counts from the next game. Crafting does not work while the host has paused, or after you are eliminated.

### Shields

A Shield lasts until it saves you. It stays across rounds, movement, mini-games, reconnects, and pauses. It is used only when it blocks the loss of a life.

A Shield blocks one point of damage from a Duel loss, a Brawl loss, a missed game, a Centre Brawl hit, a falling hex, or Murderer poison. It does not block accusation damage. Poison cannot take a player's last life, so a Shield is not spent on that fizzle.

When a Shield is used, the phone and the TV say what it blocked.

### Lives, brawls, and duels

Two players on a hex play a Duel. The loser loses 1 life, unless a Shield blocks it. Three or more play a Brawl. The lowest score loses 1 life. If everyone is right on a speed game, the slowest still loses. A player who misses the game also loses 1 life.

A Duel or Brawl loser who holds a Shield keeps the life and loses the Shield. A player alone on a hex does not start a game unless they challenge someone, or someone challenges them.

### Murderer, accusations, and Recruit

With Murderer on and 4 or more players, one player is the secret Murderer. After movement, the Murderer may poison one other living player on the same hex. The hit lands in the next round's wash-up. Poison cannot reduce a player below 1 life.

A Survivor may accuse once per match during Movement. A correct accusation costs the Murderer 1 life and restores 1 life to the accuser, up to the cap. A wrong accusation costs the accuser 1 life. Accusation damage ignores Shields.

With 8 or more players, the original Murderer may Recruit one Survivor once after reaching 4 lives. The recruited player becomes a Murderer and learns who recruited them.

With Murderer off, there is no poison, accusation, or Recruit.

### Finale and winning

When two players remain on the last hex, Showdown starts. Each finalist gains 2 lives, up to 6. They play until one remains.

The last living player wins.

### Mini-games

Live Duel and Brawl games:

- Precision Stop: stop the marker in the gold zone.
- Blind Clock: count to 7 seconds with the timer hidden, then tap Stop.
- Reaction: wait for green, then tap.
- Memory Flash: repeat the flashed pattern.
- Tic-Tac-Toe: get three marks in a row.
- Trust or Trick: choose Trust or Trick in secret. Both Trust survive. Trick beats Trust.
- Four in a Row: drop discs and get four in a row.
- Rock Paper Scissors: first to 2 round wins.
- Hex Tap: tap gold hexes, avoid red decoys.
- Quick Draw: wait, then tap. Early taps cost 1 and add a 2-second delay.
- Hot Potato: pass the bomb before it blows.
- Speed Tap: most taps wins. Fewest taps loses.
- Higher or Lower: call the next card higher or lower.
- Guess the Nearest: closest number wins.
- Hex Snipe: hide tokens, fire shots, most hits wins. Duel only.
- Four Letter Dash: guess the 4-letter word in six tries.
- Obscure: name an answer in the category. Lowest score wins.
- Cut the Wire: take turns cutting wires. The live wire costs a life. Brawl only.
- Trivia: pick the right answer before time runs out. Included only when the host leaves Trivia on.

Estimate, Quick Math Sprint, and Higher or Lower Quiz are not in the live pools. A live match starts Duels and Brawls. It does not start a game just because one player is alone on a hex.

![Four Letter Dash on a phone](./docs/screenshots/rename-four-letter-dash-phone-320x568-alex.png)

![Trust or Trick choices on a phone](./docs/screenshots/rename-trust-or-trick-phone-320x568-choices.png)

## Troubleshooting

- Phones cannot open the join link: the phone and host must share a network, or the host must set a public join URL. Guest Wi-Fi often blocks device-to-device traffic.
- The QR code points at the wrong address: set `PUBLIC_URL`, or override the join URL in the lobby.
- Start stays disabled: need at least 2 seats, every human connected, and every human finished with the how-to-play cards.
- A phone drops: reconnect from the same browser. After 10 seconds away, the game fills in a safe default for that player so the match can continue.
- The room vanished after a restart: see [Hosting](#host-on-render).
- The page says the frontend is not built: run `npm start`, which builds the web app first.

## Run locally

Use Node.js 22.12 or newer.

```bash
git clone https://github.com/rsordillo/hexpulsion.git
cd hexpulsion
npm install
npm start
```

Then open:

- Landing: http://localhost:3000
- Host: http://localhost:3000/host
- Phones: scan the QR code, or open `http://<laptop-lan-ip>:3000/join/ABCD`

`npm start` builds the web app, then starts the server.

Development, with the API on port 3000 and the Vite UI on port 5173:

```bash
npm run dev
```

Build only:

```bash
npm run build
```

Tests and type checks:

```bash
npm test
npm run typecheck
```

Browser checks need Chromium from `npx playwright install chromium`.

Environment variables:

| Name | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3000` | HTTP port. Render sets this. |
| `PUBLIC_URL` | unset | Public origin used for the QR code and join links. |
| `HEXPULSION_TIMER_SCALE` | `1` | Speeds timers up or down for tests. Leave unset for normal play. |

If phones cannot reach the laptop, a Cloudflare Quick Tunnel can publish a temporary HTTPS URL:

```bash
cloudflared tunnel --url http://localhost:3000
```

Set `PUBLIC_URL` to that HTTPS origin before creating the room.

## Host on Render

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/rsordillo/hexpulsion)

This creates a free web service from `render.yaml`.

The repo includes `render.yaml`. It defines one Node web service:

- Build: `npm ci --include=dev && npm run build`
- Start: `npx tsx server/src/index.ts`
- Health check: `/api/health`
- Node: `NODE_VERSION` 22
- Plan in the file: free
- Auto-deploy: on

`/api/health` returns JSON such as `{"ok":true,"rooms":0}`. `/health` is not the health endpoint. That path serves the web page.

To deploy from a fork:

1. Fork this repository.
2. In the Render Dashboard, choose New, then Blueprint.
3. Connect the fork.
4. Confirm the Blueprint path is `render.yaml` and the branch is the one you want to deploy.
5. Review the service, then deploy.

Render documents this flow in [Blueprints](https://render.com/docs/infrastructure-as-code) and the [Blueprint spec](https://render.com/docs/blueprint-spec). HTTP health checks are described in [Health Checks](https://render.com/docs/health-checks).

The Blueprint service name is `hexpulsion`. Join links and QR codes use `PUBLIC_URL` when it is set, otherwise the address of the current request or the local network. They are not tied to one fixed public hostname.

Set `PUBLIC_URL` to the service's public `https://` origin if the QR code should use that address. Render already sets `PORT`. The server listens on `0.0.0.0`. If the timer scale variable is set on the service, its name is `HEXPULSION_TIMER_SCALE`.

Phones and the host talk to the server over WebSockets on the same public URL. Render supports that on web services. See [WebSockets on Render](https://render.com/docs/websocket). Clients should reconnect if a deploy or network drop closes the socket.

To update, push to the branch the service tracks. With auto-deploy on, Render builds and starts the new version. You can also deploy by hand from the service page.

The free plan spins a web service down after 15 minutes without inbound traffic, including WebSocket messages. The next visit can take about a minute to wake it. Free services also have an ephemeral filesystem. See [Deploy for Free](https://render.com/docs/free).

The server keeps live rooms in memory and also writes a snapshot to local disk. On Render, that disk is ephemeral, so a restart, redeploy, or free-plan spin-down loses rooms. Start a new room after that.

Run a single instance. Room state lives in one process. A second instance would not see the same rooms, and a reconnect could land on the wrong process.

Another host needs Node.js 22, a public HTTP port, WebSocket support on that same port, and either sticky single-instance routing or shared room state. This code expects one process.

## Credits

Music and sound credits, including the CC-BY 3.0 Matthew Pablo tracks, are in [AUDIO_CREDITS.md](./AUDIO_CREDITS.md). Font credits are in [FONT_CREDITS.md](./FONT_CREDITS.md). The in-game Audio credits panel links the same sources and licences.

## Licence

Hexpulsion is source available. The game code is under the [PolyForm Noncommercial License 1.0.0](./LICENSE). The required notice is in [NOTICE](./NOTICE).

People may use, host, and modify the game free of charge for noncommercial purposes. Commercial use needs the copyright holder's prior written permission. See [COMMERCIAL.md](./COMMERCIAL.md).

The project licence does not cover the music, sound effects, fonts, or software dependencies. Those keep their own licences:

- Music and sound effects: [AUDIO_CREDITS.md](./AUDIO_CREDITS.md)
- Fonts: [FONT_CREDITS.md](./FONT_CREDITS.md)
- Dependencies: the licence named in each package, as recorded in `package-lock.json`
