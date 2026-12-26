# Hexfall (v1) - Game & Technical Plan

A zero-cost, local-first couch-party elimination game for family and friends. The TV or laptop runs the big-screen board, and players join on their phones by scanning a QR code.

It combines Jackbox-style QR phone lobbies, Catan-style 19-hex exploration, a Hunger Games shrinking arena (3 lives, Mystery Boxes), and an Among Us secret Murderer with delayed poison and a one-shot accusation mechanic.

---

## 1. Session Topology & Zero-Cost Local-First Architecture

### Surfaces
- **Host Screen (`/host`):** Big-screen landscape view for a TV or laptop. Displays the QR code lobby, animated 19-hex map, collapse warnings, encounter spotlights, delayed end-of-round damage feed, and final standings.
- **Player Controllers (`/join/:roomCode` and `/?room=ABCD`):** Zero-install mobile web UI. Players scan the QR code, enter a name, pick an emoji/avatar or upload a downscaled photo, receive private role/inventory prompts, choose movement, craft items, open Mystery Boxes, play mini-games, and optionally accuse the Murderer.
- **Landing Page (`/`):** Quick entry with "Host a Game" and "Join with Room Code".

### Running Locally at $0 (with 5G Fallback)
1. **Single Local Server Process:** Node.js + TypeScript + Express/Fastify + Socket.io serves both the static React/Vite frontend and the real-time WebSocket channel on one port (default `3000`, configurable via `PORT`).
2. **Smart QR URL Generation:**
   - **Local LAN mode (default):** Auto-detects the laptop's non-internal IPv4 address (preferring Wi-Fi interfaces such as `en0`/`wlan0`/`Wi-Fi` and deprioritising VPN, Docker, or Tailscale virtual adapters) and allows a manual URL override in the lobby settings.
   - **Public / 5G fallback (free):** When accessed through a public origin, `PUBLIC_URL` env var, or a free Cloudflare Quick Tunnel (`cloudflared tunnel --url http://localhost:3000`), the QR code automatically uses that `https://` URL so players on 5G or isolated guest Wi-Fi can join seamlessly.
3. **Mobile Resilience:**
   - **Reconnect tokens:** Store `playerToken` and `roomCode` in `localStorage`. If a phone sleeps, refreshes, or drops Wi-Fi, reconnecting restores exact lives, inventory, role, and active prompts via a full `state:sync` snapshot.
   - **Screen Wake Lock:** Request `navigator.wakeLock.request('screen')` on player phones when running over HTTPS and re-acquire on visibility change.
   - **Mid-duel grace window:** Give disconnected players a short grace timer (10s) before auto-forfeiting an active mini-game.
   - **Stateless Host & Crash Recovery:** Refreshing `/host` resyncs the full match state cleanly from the server. Persist a lightweight JSON snapshot of active room state to disk on each phase transition.
4. **Avatars (Plain HTTP Friendly):**
   - Preset emoji/avatar picker (always works with zero friction).
   - Optional photo upload (`<input type="file" accept="image/*">`) downscaled client-side on `<canvas>` to `160x160` JPEG (`< 100 KB`), enforced server-side. No self-signed certificates required.

---

## 2. Tech Stack & Repo Layout

| Layer | Choice | Why It Fits |
| :--- | :--- | :--- |
| **Runtime & Server** | Node.js + TypeScript + Express/Fastify + Socket.io | Fast local setup, typed event contracts, automatic reconnects, rooms out of the box. |
| **Frontend** | React + Vite + Tailwind CSS | Single codebase serving `/host` (landscape board) and `/join/:roomCode` (thumb-friendly mobile UI). |
| **Map & Animations** | SVG + HTML5 Canvas | Crisp axial-coordinate 19-hex rendering, fog-of-war reveals, collapse shake/flood effects, smooth token movement. |
| **QR Generation** | `qrcode` / `qrcode.react` | Instant offline QR rendering with zero external API calls. |
| **Image Handling** | Client-side `<canvas>` downscaler | Resizes uploads to `160x160` JPEG (`~15-30 KB`) sent as data URLs; no object storage needed. |
| **Audio (Optional)** | Web Audio API / local `.mp3` assets | Lobby join chimes, collapse sirens, duel countdowns with zero CDN dependencies. |

```text
hexfall/
├── server/
│   ├── src/
│   │   ├── index.ts              # HTTP + Socket.io bootstrap, LAN IP & QR URL logic
│   │   ├── game/
│   │   │   ├── stateMachine.ts   # Phase transitions, authoritative timers, turn resolution
│   │   │   ├── mapGen.ts         # 19-hex axial grid, rings, resources, fog-of-war, collapse
│   │   │   ├── encounters.ts     # 2-player Truce/Fight, 3+ player FFA, delayed Murderer poison
│   │   │   ├── mysteryBox.ts     # 50/50 roll, solo challenges, Edge token rewards
│   │   │   └── triviaBank.ts     # Bundled offline general knowledge question bank
│   │   └── types/events.ts       # Shared client <-> server socket payloads
├── web/
│   ├── src/
│   │   ├── host/                 # Big-screen lobby, hex map, delayed damage feed
│   │   ├── player/               # Join flow, avatar cropper, compass, craft drawer, accusations
│   │   └── minigames/            # Precision Stop, Trivia, Blind Clock, Reaction Duel
├── PLAN.md
└── package.json
```

---

## 3. Gameplay Rules (Locked v1 Scope)

### 3.1 Players, Lives & Roles
- **Player count:** 3 to 20 players (allow starting with 2 for quick testing).
- **Starting state:** `3 lives` (max 4, allowing 1 bonus life), `0 shields`, `1 Wood`, `1 Food`, `0 Edge tokens`.
- **Roles:** 1 secret `MURDERER`, all others `SURVIVOR` (private role modal on each phone at match start).
- **Elimination (No Ghost Mode in v1):** Reaching `0 lives` eliminates the player (`isAlive: false`). Eliminated players see a clean spectator screen and watch the big screen until the match ends.
- **Win condition:** Last living player standing wins.

### 3.2 Shrinking 19-Hex Catan Map
Axial coordinates `(q, r)` with radius `2`:
- **Ring 0 (1 hex):** Centre Sanctuary (endgame arena).
- **Ring 1 (6 hexes):** Inner Ring.
- **Ring 2 (12 hexes):** Outer Ring (players spawn spread around this ring).

**Randomized per match:** Every new match shuffles the 18 inner and outer ring tiles (balanced distribution of Wood Forest, Food Fields, Iron Mountains, Safe Camp, and Trap/Danger, with the Centre Sanctuary fixed at `(0, 0)`), and randomizes player spawn positions around the Outer Ring. Unexplored hexes start hidden (fog-of-war) and flip open when stepped on.

| Round Band | Active Hexes | Map State |
| :--- | :--- | :--- |
| Rounds 1-2 | All 19 | Full exploration; fog-of-war reveals tiles as players step onto them. |
| Rounds 3-4 | 19 (Warning) | Outer Ring pulses red with a visible collapse countdown on the Host screen. End of Round 4 collapses the Outer Ring. |
| Rounds 5-6 | 7 | Inner Ring + Centre only. Stranded players take `-1 life` (shieldable) and are pushed inward. |
| Round 7+ (Sudden Death) | 1 | Centre hex only. Everyone battles in free-for-all mini-games each round until 1 winner remains. |

### 3.3 Resources & Crafting (v1)
Three simple resources (`Wood`, `Food`, `Iron`), spendable from the phone Inventory/Craft drawer during the Movement phase:

| Item | Recipe | Effect |
| :--- | :--- | :--- |
| **Shield** | `2 Wood + 1 Iron` | Blocks the next 1 life loss (from duels, FFA losses, Mystery Box fails, collapse, or Murderer poison). Emits a subtle "A shield shattered!" cue. |
| **Medkit** | `2 Food + 1 Wood` | Restores `+1 life` (capped at 4). |

### 3.4 Encounters & Mystery Boxes
- **Solo player on a hex (Mystery Box):** Offered `Open` or `Skip` so solo players have zero downtime:
  - **50% Resource Drop:** Instant `+2` random resources with zero risk.
  - **50% Solo Challenge:** Fast 10-15s solo mini-game (Precision Stop or Trivia). **Fail = `-1 life`**. **Pass = earn 1 `Edge` token** (max 1 held at a time; grants a small advantage in your next mini-game: 50/50 removing two wrong answers in Trivia, wider target zone in Precision Stop, or a tolerance buffer in Blind Clock).
- **2 players on a hex:** Both secretly pick `Truce` or `Fight`. Both Truce = peaceful (no duel). If either picks Fight = 1v1 mini-game (loser takes `-1 life`).
- **3+ players on a hex (and Sudden Death):** Automatically triggers a **Free-For-All (FFA)** mini-game where the lowest scorer loses `1 life`.

### 3.5 Secret Murderer: Delayed Poison & Accusations
- **Delayed Poison (Plausible Deniability):** When off cooldown (1-round cooldown) and sharing a hex with at least one other living player, the Murderer can secretly tag one co-located player with Poison. The `-1 life` damage does **not** trigger that round; it triggers at the end of the **next** round inside the batched damage feed with vague wording (e.g. "A shadow caught up with Alex... -1 life!"). This preserves plausible deniability even when the strike happened in a 2-person hex.
- **One-Shot Accusation:** Each living Survivor gets **1 accusation per game** (used during the Movement phase):
  - **Correct guess:** Accuser gains `+1 life` (capped at 4) and the **Murderer loses `-1 life`**.
  - **Wrong guess:** Accuser loses `-1 life`.

### 3.6 Round State Machine
1. `LOBBY`: QR code, room code, live player roster, Host "Start Game".
2. `ROLE_REVEAL`: Private role modal on each phone.
3. `MOVEMENT`: Players pick an adjacent active hex (or Stay), optionally craft Shield/Medkit, and optionally make their 1-shot Murderer accusation. Server-owned 20s timer.
4. `REVEAL_AND_BOX`: Unexplored hexes flip open and grant resources; solo players receive their Mystery Box prompt.
5. `ENCOUNTER_DECISION`: 2-player hexes choose Truce/Fight; 3+ player hexes queue FFA; Murderer may queue a delayed Poison on a co-located player.
6. `MINIGAMES_AND_BOXES`: Active 1v1 duels, FFA games, and accepted Mystery Box challenges run concurrently on phones while the Host spotlights matches.
7. `ROUND_SUMMARY_AND_COLLAPSE`: Batched delayed damage feed (duels, FFA losses, Mystery Box fails, accusations, collapse damage, and delayed Murderer poison from the prior round), Shield checks, eliminations, win check, and map shrink update.
8. `NEXT_ROUND_READY` (30s Ready-Up Timer): Between rounds (after `ROUND_SUMMARY_AND_COLLAPSE`, and when starting/restarting from Lobby once players are ready), a server-owned **30-second countdown timer** forces players to ready up for the next round. Players tap "Ready" on their phones (bots auto-ready); as soon as all living players tap Ready **or** the 30s timer hits `0`, the next round starts automatically. Display a clean animated 30s countdown bar and ready count on both `/host` and `/join` (Host "Skip Timer" can also advance immediately).

---

### 3.7 Edge-Case Defaults, Host Controls & Bot Fill
- **Timeout defaults (never hang a round):** If a player fails to submit before a phase timer expires, default to Stay on current hex (Movement), Skip (Mystery Box), and Truce (2-player Encounter).
- **Deterministic tie-breakers:** Mini-game ties break by faster submission time; exact dead ties deal no life loss. If the final living players all hit `0 lives` in the same round, break ties by total resources held (then random seed).
- **Early Murderer elimination:** If the Murderer reaches `0 lives`, the match continues cleanly as a straight survival battle until 1 player remains.
- **Host living-room controls (`/host`):** Include compact Host controls to **Kick AFK** players, **Skip Timer / Advance Phase**, and **Play Again** (keeps the same lobby and room code, resets lives/inventory, and generates a fresh shuffled map without rescanning the QR code).
- **Fill with Bots (Lobby):** A lobby button to add 1 to 5 simple server-side bots (auto-moving, crafting, and playing mini-games with realistic variance) so the host can playtest a full 6-player match solo in 2 minutes.

## 4. Mini-Game Catalog (v1, Jitter-Proof)

1. **Precision Stop (1v1, FFA, Solo):** Oscillating marker sweeping across a bar; closest tap to centre wins. Edge token widens the target/tolerance.
2. **Quick-Fire Trivia (1v1, FFA, Solo):** Offline bank of 60+ broad, accessible, relatively current general-knowledge multiple-choice questions (avoiding obscure/niche topics). Players select an age bracket on `/join` (`18 & under`, `19-35`, `36-60`, `61+`, saved in their reconnect profile). Questions are tagged for all-ages or gently tailored by age bracket: solo Mystery Box trivia draws from the player's bracket (plus all-ages), while 1v1 and FFA matches draw from the shared bracket if players match or from the all-ages pool for mixed-age groups so every match stays fair. Fastest accurate tap wins (FFA: wrong or slowest loses). Edge token removes 2 wrong options (50/50).
3. **Blind Clock (1v1, FFA):** Timer starts and hides after 1.5s; tap Stop when you think it hit `7.00s`. Timed locally on the phone (`performance.now()`) to avoid Wi-Fi jitter. Furthest from `7.00s` loses. Edge token grants a small tolerance buffer.
4. **Reaction Duel (1v1):** Red screen ("Wait...") flashes green ("DRAW!") after a random 2-5s delay; false start loses immediately. Timed locally on the phone (`performance.now()` from green frame render via `requestAnimationFrame`) so Wi-Fi latency does not decide the winner.

*(Future v2 ideas: Blind Slider, Number Guess estimation, Memory Grid, Ghost Mode betting and capped haunts, Snare crafting.)*

---

## 5. Design Brief & Visual Direction

- **Simple, modern GUI:** Super clean, airy interface with generous whitespace, minimal chrome, and zero visual clutter. Both the TV/laptop Host screen and phone controllers should be legible at a glance.
- **One typeface throughout:** Use a single clean geometric or neo-grotesque sans-serif font (e.g. `Plus Jakarta Sans` or `Inter`) across the entire app.
- **Strict type scale (limit font sizes):** Stick to 4 clear sizes with strong hierarchy:
  - Display (Room Code, Phase Heading)
  - Section / Card Heading
  - Body / Action Button
  - Meta / Badge Label
- **Show, do not tell:** Use visual design in place of text wherever possible (hex icons, heart pips for lives, shield badges, progress rings, colour states, and subtle motion instead of wordy instructions).
- **Plain, human copy (not AI-y):** Keep all in-game explanations ultra-short and natural (3 to 8 words where possible). Avoid dramatic flavour text, buzzwords, or verbose tooltips.
- **Modern pastel colour palette (clearly demarcating resources and states):**
  - **Canvas & Surfaces:** Clean warm off-white background (`#FAF9F6`) with crisp white cards (`#FFFFFF`), subtle borders (`#E4E4E7`), and dark ink text (`#18181B`) so pastel tiles pop cleanly.
  - **Wood:** Pastel peach / warm apricot (`#FED7AA` fill, `#9A3412` ink and tree/log icon).
  - **Food:** Pastel mint / sage green (`#BBF7D0` fill, `#166534` ink and leaf/wheat icon).
  - **Iron:** Pastel powder blue / periwinkle (`#BFDBFE` fill, `#1E3A8A` ink and ore/anvil icon).
  - **Danger / Collapse Warning:** Pastel coral / blush rose (`#FECACA` fill, `#991B1B` ink and pulsing warning border).
  - **Safe / Camp & Sanctuary:** Pastel buttercup / soft lavender (`#FEF08A` / `#E9D5FF` fill, `#713F12` / `#5B21B6` ink).
- **Animations, bars & infographics:** Use crisp, purposeful motion and clean visual bars/infographics so everyone can follow the action without reading walls of text (animated countdown bars and phase progress rings, smooth token glides between hexes, visual life/shield/resource bars on Host and phone, and animated round-summary cards).
- **Expandable corner Map button (Phone):** Include a compact map icon button in the corner of the mobile UI that expands an overlay of the 19-hex board anytime.
- **2-Hex Vision Radius (Phone Map):** On a player's phone map, only hex details and other players within **2 hexes** (axial distance `<= 2`) of their current hex are visible; tiles and players further away stay fogged out, enforced server-side in player state payloads.
- **Mandatory Simple Onboarding Flow (`/join`):** Right after setting nickname, avatar, and age bracket, every player goes through a super simple, mandatory 4-card visual "How to Play" walkthrough before landing in the Lobby (1. Move & Gather pastel hexes, 2. Meet Others: Truce, Duel or FFA, 3. Craft Shields & Medkits / Spot the Murderer, 4. Map Shrinks to the Centre). Each card uses icons/infographics and 1 short plain sentence, with a fast `Next` button to step through (and `Let's Play` on the final card). Saved per player session so reconnects and `Play Again` do not repeat it, with a subtle `?` icon to reopen anytime.

---

## 6. Security & Hardening Checklist
- **Anti-leakage:** Never broadcast `murdererId` or pending poison targets in `/host` state or `round:summary`.
- **Timer authority:** Server owns all phase deadlines and resolves ties deterministically.
- **Payload caps:** Reject avatar payloads over `100 KB` and rate-limit rapid tap events.

---

## 7. Phased Build Roadmap
1. **Milestone 1 - Lobby & Networking:** Node/Socket.io server, smart LAN/public QR generator, `/host` & `/join`, avatar downscaler, `localStorage` reconnect tokens, Wake Lock.
2. **Milestone 2 - 19-Hex Map & Movement:** Axial grid renderer, fog-of-war reveals, adjacency validation, Outer Ring warning and collapse, Sudden Death.
3. **Milestone 3 - Encounters, Crafting & Murderer:** 2-player Truce/Fight, 3+ player FFA dispatch, Shield/Medkit crafting, delayed Poison, 1-shot Accusation, batched delayed damage feed.
4. **Milestone 4 - Mini-Games & Mystery Box:** Precision Stop, Quick-Fire Trivia, Blind Clock, locally timed Reaction Duel, Mystery Box 50/50 + Edge token.
5. **Milestone 5 - Polish & Verification:** State-machine unit tests, multi-client end-to-end test, README with local laptop + Cloudflare Quick Tunnel setup.
