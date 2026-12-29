# Hexpulsion

Hexpulsion is a zero-cost, local-first couch-party elimination game. A TV or laptop runs the big-screen board, and friends join on their phones by scanning a QR code.

It mixes Jackbox-style phone lobbies, a Catan-style 19-hex map, a shrinking Hunger Games arena, and an Among Us secret Murderer with delayed poison.

## Local laptop setup

Use Node.js 22 (22.12 or newer), the same major version used on Render.

```bash
npm install
npm start
```

Then open:

- Landing: [http://localhost:3000](http://localhost:3000)
- Host board: [http://localhost:3000/host](http://localhost:3000/host)
- Phones: scan the QR code, or open `http://<laptop-lan-ip>:3000/join/ABCD`

The server auto-detects a LAN IPv4 address for the QR code, preferring Wi-Fi and deprioritising VPN, Docker, and Tailscale adapters. The lobby also accepts a manual join URL override.

`PORT` defaults to `3000`. `PUBLIC_URL` forces the QR code onto a public origin.

## Free Cloudflare Quick Tunnel (5G / guest Wi-Fi)

If phones cannot reach the laptop over LAN, start Hexpulsion and then:

```bash
cloudflared tunnel --url http://localhost:3000
```

Open the printed `https://….trycloudflare.com/host` URL on the TV or laptop. The QR code automatically uses that HTTPS origin so players on 5G or isolated guest Wi-Fi can join.

## How to play

1. Open `/host` on the big screen.
2. Players scan the QR code or visit `/?room=ABCD`.
3. Start with 2 players for a quick test, or 3–20 for a full match. In the lobby, choose how many bots to add, turn Trivia off if you want to skip quiz rounds, and turn Mass Brawl or Murderer off if you want a quieter match. Open **Games** to turn individual mini-games on or off; every default game starts on, and at least one Duel game and one Brawl game stay enabled. Trivia, Mass Brawl, and Murderer stay on unless the host turns them off. If the room is full, a new human player takes a bot seat.
4. Each round: move, optionally accuse, play a game whenever two or more players share a hex, ready up, then watch the delayed damage feed. Finish a round on a Wood, Food, or Iron hex to earn that resource. Shield and Extra Life can be crafted at any point in a live match. A Shield or Extra Life crafted during your own mini-game counts from the next game. Double Move and the Invisibility Cloak stay on the Move screen. Craft an Invisibility Cloak with 2 Iron, 1 Wood, and 1 Food to hide on the map and skip duels for 1 round.
5. Twice a match, a Mass Brawl box appears on an empty hex. The player who steps on it stays out; everyone else is pulled to the centre for a Mass Brawl.
6. A Murderer is assigned only with 4 or more players, and only when the host leaves Murderer on. With 8 or more players, the original Murderer can Recruit one Survivor once after reaching 4 lives. The recruited player becomes a Murderer and learns who recruited them. With Murderer off, the match is last player standing.

See [PLAN.md](./PLAN.md) for the locked v1 rules.

Music and sound-effect credits, including the CC-BY 3.0 Matthew Pablo tracks, are listed in [AUDIO_CREDITS.md](./AUDIO_CREDITS.md).

## Development

```bash
npm run dev
npm test
```

`npm run dev` starts the API on port 3000 and the Vite UI on port 5173.

For browser regressions, install Chromium with `npx playwright install chromium`.
Run `npm run test:washup -- --dev` to exercise Vite development mode, or
`npm run build && npm run test:washup` to test the production bundle.
