# Hexfall

Hexfall is a zero-cost, local-first couch-party elimination game. A TV or laptop runs the big-screen board, and friends join on their phones by scanning a QR code.

It mixes Jackbox-style phone lobbies, a Catan-style 19-hex map, a shrinking Hunger Games arena, and an Among Us secret Murderer with delayed poison.

## Local laptop setup

You need Node.js 22.12 or newer.

```bash
npm ci
npm start
```

Then open:

- Landing: [http://localhost:3000](http://localhost:3000)
- Host board: [http://localhost:3000/host](http://localhost:3000/host). Enter the host key printed at startup, or set `HEXFALL_HOST_KEY` yourself. Don't share this key with players.
- Phones: connect to the same LAN and scan the QR code. You can also type the join URL shown under the code.

Hexfall suggests a LAN IPv4 address. If it picked the wrong network adapter, set the join origin on the host screen before anyone joins, for example `http://192.168.1.20:3000`. If a phone still can't connect, check that its Wi-Fi matches the laptop's, allow incoming connections on the laptop firewall, or use the tunnel below. Use plain HTTP only on a trusted LAN. `PORT` defaults to `3000`; `BIND_ADDRESS` can restrict which interface listens.

## Free Cloudflare Quick Tunnel (5G / guest Wi-Fi)

Start the tunnel in one terminal:

```bash
cloudflared tunnel --url http://127.0.0.1:3000
```

Copy the printed HTTPS origin and start Hexfall in a second terminal:

```bash
PUBLIC_URL=https://your-tunnel.trycloudflare.com npm start
```

Open the host board locally as usual. The QR uses the configured public origin, and the game server listens on loopback by default in tunnel mode. Choose LAN or tunnel before sharing the QR. Switching origins requires ending the room and scanning a new code. Close the tunnel when you're done.

On Render, the blueprint uses the service's public URL. Use the generated `HEXFALL_HOST_KEY` in the Render dashboard to open the room.

## How to play

1. Open `/host` on the big screen.
2. Players scan the QR code or visit `/?room=ABCD`.
3. Start with 3–20 connected players once everyone has finished the four-card guide.
4. Each regular round: move, craft, optionally accuse, resolve Mystery Boxes and encounters, and watch the damage feed. The map shrinks after rounds 4 and 6. At the Centre, each sudden-death contest eliminates the bottom half until one player wins.

Refresh or reconnect on the same origin to resume your seat. Unanswered timed prompts don't restart on refresh. Restarting the server ends the room; the host must open a new one. See [PLAN.md](./PLAN.md) for the full rules.

## Development

```bash
npm run dev
npm test
npm run typecheck
npm run build
```

`npm run dev` starts the API on port 3000 and the Vite UI on port 5173, and enables two-player testing and lobby bots. Run `npx playwright install chromium` once for the browser checks.

Use a fresh loopback-only server for each live check. Run the server in one terminal and the matching check in another:

| Check | Server | Test |
| :--- | :--- | :--- |
| 20 simulated clients through Play Again | `BIND_ADDRESS=127.0.0.1 HEXFALL_HOST_KEY=local-test HEXFALL_TIMER_SCALE=0.05 npm start` | `HEXFALL_HOST_KEY=local-test npm run test:live` |
| Playwright host and phone journeys | `BIND_ADDRESS=127.0.0.1 HEXFALL_HOST_KEY=local-test npm start` | `HEXFALL_HOST_KEY=local-test npm run test:browser` |

These are local smoke tests; check a real phone over LAN and then cellular through the tunnel before relying on either setup for an event.
