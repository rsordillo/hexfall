# Hexfall

Hexfall is a zero-cost, local-first couch-party elimination game. A TV or laptop runs the big-screen board, and friends join on their phones by scanning a QR code.

It mixes Jackbox-style phone lobbies, a Catan-style 19-hex map, a shrinking Hunger Games arena, and an Among Us secret Murderer with delayed poison.

## Local laptop setup

You need Node.js 18 or newer.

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

If phones cannot reach the laptop over LAN, start Hexfall and then:

```bash
cloudflared tunnel --url http://localhost:3000
```

Open the printed `https://….trycloudflare.com/host` URL on the TV or laptop. The QR code automatically uses that HTTPS origin so players on 5G or isolated guest Wi-Fi can join.

## How to play

1. Open `/host` on the big screen.
2. Players scan the QR code or visit `/?room=ABCD`.
3. Start with 2 players for a quick test, or 3–10 for a full match. Use **Fill bots** in the lobby to solo-playtest.
4. Each round: move, craft, optionally accuse, resolve Mystery Boxes and encounters, ready up, then watch the delayed damage feed.

See [PLAN.md](./PLAN.md) for the locked v1 rules.

## Development

```bash
npm run dev
npm test
```

`npm run dev` starts the API on port 3000 and the Vite UI on port 5173.
