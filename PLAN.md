# Hexpulsion (v1) - Game & Technical Plan

A zero-cost, local-first couch-party elimination game for family and friends. The TV or laptop runs the big-screen board, and players join on their phones by scanning a QR code.

It combines Jackbox-style QR phone lobbies, Catan-style 19-hex exploration, a Hunger Games shrinking arena (3 lives), and an Among Us secret Murderer with delayed poison and a one-shot accusation mechanic.

---

## 1. Session Topology & Zero-Cost Local-First Architecture

### Surfaces
- **Host Screen (`/host`):** Big-screen landscape view for a TV or laptop. Displays the QR code lobby, animated 19-hex map, collapse warnings, encounter spotlights, delayed end-of-round damage feed, and final standings.
- **Player Controllers (`/join/:roomCode` and `/?room=ABCD`):** Zero-install mobile web UI. Players scan the QR code, enter a name, pick a preset emoji avatar, receive private role/inventory prompts, choose movement, craft items, play mini-games, and optionally accuse the Murderer.
- **Landing Page (`/`):** Quick entry with "Host a Game" and "Join with Room Code".

### Running Locally at $0 (with 5G Fallback)
1. **One local server and one active room:** Node.js + TypeScript + Express + Socket.IO serves built React/Vite assets and real-time traffic on one port (`3000`, overridable via `PORT`). Bind to the LAN interface for LAN play; bind to loopback for tunnel-only play.
2. **Choose the QR origin before anyone joins:**
   - **LAN by default:** Suggest a non-internal IPv4 address, preferring Wi-Fi over virtual adapters. Show the full join URL and allow a manual override before the first join. The suggested address is not a reachability check; document firewall and guest Wi-Fi isolation troubleshooting.
   - **Cellular / isolated Wi-Fi fallback:** Run a free Cloudflare Quick Tunnel (`cloudflared tunnel --url http://localhost:3000`) and set `PUBLIC_URL` to its issued HTTPS origin before creating the room. Generate QR links from configuration, not request headers. Phones use the same origin for both the app and Socket.IO.
   - **No seamless origin switch:** Browser storage is origin-scoped. If the LAN or tunnel URL must change mid-match, create a new room and rescan; warn before ending the current room.
3. **Reconnect to the live server:** Keep the player credential in `localStorage`, scoped to the room on that origin. Reconnect or refresh restores the player's seat, current private snapshot, locked inputs, and remaining deadlines; it does not rewind play or restart a timed prompt. Host refresh restores the existing room through the host credential. The newest authenticated connection replaces the previous connection for that seat or host; the replaced tab stops retrying and explains why.
4. **Server restart ends the room in v1:** State lives in memory; no disk snapshots or crash replay. Show "Room ended. Ask the host for a new code." when the server is back and rejects an old room. If the server is unreachable, show reconnecting rather than claiming the room ended.
5. **Grace and Wake Lock are best-effort:** An unanswered mini-game becomes a no-show after 10 seconds offline or at its original deadline, whichever comes first. Reconnecting within grace restores only the time left on the original clock. Accepted results stay locked. Request Wake Lock on supported secure origins and retry when visible; plain HTTP, denial, or missing support never blocks play.

---

## 2. Tech Stack & Repo Layout

| Layer | Choice | Why It Fits |
| :--- | :--- | :--- |
| **Runtime & Server** | Node.js + TypeScript + Express + Socket.IO | Fast local setup, typed event contracts, automatic reconnects. |
| **Frontend** | React + Vite + Tailwind CSS | Single codebase serving `/host` (landscape board) and `/join/:roomCode` (thumb-friendly mobile UI). |
| **Map & Animations** | SVG + CSS | Crisp axial-coordinate 19-hex rendering of the full board on Host and phone, with smooth token movement. |
| **QR Generation** | `qrcode` / `qrcode.react` | Instant offline QR rendering with zero external API calls. |
| **Audio (Optional)** | Web Audio API / local `.mp3` assets | Lobby join chimes, collapse sirens, duel countdowns with zero CDN dependencies. |

```text
hexfall/
├── server/
│   ├── src/
│   │   ├── index.ts              # HTTP + Socket.io bootstrap, LAN IP & QR URL logic
│   │   ├── game/
│   │   │   ├── stateMachine.ts   # Phase transitions, authoritative timers, turn resolution
│   │   │   ├── mapGen.ts         # 19-hex axial grid, rings, resources, collapse
│   │   │   ├── encounters.ts     # 2-player Truce/Fight, 3+ player FFA, delayed Murderer poison
│   │   │   ├── guessNearestBank.ts # Guess the Nearest estimation questions
│   │   │   └── triviaBank.ts     # Bundled offline general knowledge question bank
│   │   └── types/events.ts       # Shared client <-> server socket payloads
├── web/
│   ├── src/
│   │   ├── host/                 # Big-screen lobby, hex map, delayed damage feed
│   │   ├── player/               # Join flow, compass, craft drawer, accusations
│   │   └── minigames/            # Trivia first; add timing games after playtesting
├── PLAN.md
└── package.json
```

---

## 3. Gameplay Rules (v1 Defaults to Playtest)

### 3.1 Players, Lives & Roles
- **Player count:** 3 to 20 seats (2 in development). Every occupied seat must be connected and have completed onboarding at Start. The host can remove disconnected or unfinished seats. No new seats after Start; existing seats can reconnect.
- **Starting state:** `3 lives` (max 4, allowing 1 bonus life), `0 shields`, `1 Wood`, `1 Food`, `0 Edge tokens`.
- **Roles:** With 4 or more players, 1 secret `MURDERER`, all others `SURVIVOR` (private role modal on each phone at match start). With 2 or 3 players, every player is a `SURVIVOR` and there is no Murderer, poison, Clues, or Accuse. With 8 or more players, the original Murderer may Recruit one living Survivor once per game after reaching 4 lives. The recruited player becomes a Murderer, learns who the original Murderer is, and both Murderers see each other privately.
- **Elimination (No Ghost Mode in v1):** Reaching `0 lives` eliminates the player (`isAlive: false`). Eliminated players see a clean spectator screen and watch the big screen until the match ends.
- **Win condition:** Last living player standing wins, with a simultaneous-elimination tiebreak (section 3.7).

### 3.2 Player-Count Map Scaling & Random Cracking Drops
Axial coordinates `(q, r)` with radius `2`:
- **Ring 0 (1 hex):** Centre hex (endgame arena). Never cracks or drops. Its resource is shuffled with the rest of the board.
- **Ring 1 (6 hexes):** Inner Ring.
- **Ring 2 (12 hexes):** Outer Ring.

The board size and drop rate are locked from the **initial player count at match start**:

| Starting players | Starting board | Spawns | Cracking drops |
| :--- | :--- | :--- | :--- |
| 2–5 | 7-hex inner board. The 12 Outer Ring hexes start collapsed from Round 1. | Evenly around the 6 Inner Ring hexes. | 1 random perimeter tile per round, starting Round 2. |
| 6–10 | Full 19-hex board. | Outer Ring first; extras reuse spawn order. | 3 random perimeter tiles per round, starting Round 2. |
| 11–15 | Full 19-hex board. | Same as 6–10. | 2 random perimeter tiles per round, starting Round 2. |
| 16–20 | Full 19-hex board. | Same as 6–10; 13–20 spread across non-centre hexes. | 2 random perimeter tiles per round from Round 3, then 3 per round once 10 or fewer living players remain. |

Shuffle all 19 tiles each match, including the centre. Reveal spawn tiles without granting their effects or starting encounters before Round 1 movement. During play, the first voluntary arrival batch on an unrevealed tile reveals it and applies its effect to every player arriving there. Revisits, Stay, and forced moves grant no first-reveal tile effects. At the end of each round, every living player still standing on a playable Wood, Food, or Iron hex earns `+1` of that hex's resource. Eliminated players and Out hexes grant nothing. This round-end payout is in addition to first-reveal loot.

| Tile | Count | First reveal effect per arriving player |
| :--- | ---: | :--- |
| Wood Forest | 7 | `+1 Wood` |
| Food Fields | 6 | `+1 Food` |
| Iron Mountains | 6 | `+1 Iron` |

Playable hexes are Wood, Food, or Iron. Collapsed hexes are Out and render muted grey.

At the start of each eligible round, before Movement, the server marks up to `N` random **outermost active perimeter** tiles as `cracking` (1-round warning). The centre hex `(0,0)` is never selected. Selection uses the match RNG and a BFS connectivity guardrail: tiles are chosen one by one so that after every currently marked cracking tile falls, every remaining active tile is still reachable from `(0,0)`. Prefer outer-ring tiles before inner-ring tiles, then perimeter tiles with fewer active neighbours, while keeping the pick varied.

Host and phone maps show cracking tiles with a pulsing solid red border and a crack badge over the tile's resource fill. A solid red border means only that the hex will be greyed out next round. Collapsed tiles turn muted grey.

At `ROUND_SUMMARY_AND_COLLAPSE`, every cracking tile collapses and becomes inactive. A living player still standing on a fallen tile takes `1` shieldable damage and is pushed to a valid adjacent active hex closest to `(0,0)`. A forced move does not reveal the destination, pay out loot, or trigger an encounter that round.

**Centre Brawl (Sudden Death)** starts once only the centre hex `(0,0)` remains active. All living players share one mandatory Free-For-All contest per clash, including the final pair. The bottom half (rounded down) take 1 damage in the first clash, 2 in the second, and so on until one player is left. A held shield absorbs one point; players only die when their lives reach zero. The server breaks ties at the damage cutoff with a match-seeded order, including if everyone times out. No movement, boxes, Truce, poison, or accusations. Shield and Extra Life can still be crafted, and a craft made during the clash counts from the next clash. Discard unresolved poison and accusations on entry.

### 3.3 Resources & Crafting (v1)
Shield and Extra Life can be crafted at any point in a live match, including while waiting, during someone else's duel, and during a mini-game. Double Move and the Cloak stay limited to Movement. Crafting is blocked while the host has paused, and it never delays or resets the 5-second start. A Shield or Extra Life crafted during a mini-game the player is taking part in does not change that mini-game's result. It counts after that result is applied. A player on their last life cannot use a mid-game Extra Life to escape that result, and an eliminated player cannot craft back in. Don't charge for crafting at the life or shield cap.

Players accumulate Wood, Food, and Iron across rounds. The phone shows a small Craft button in every live phase, plus the Move screen Powers bar. Each button is active only when the player can use it now, and a blocked craft shows why. The host Craft Key sits under the tile Resource Key and lists the recipes.

| Item | Recipe | Effect |
| :--- | :--- | :--- |
| **Shield** | `2 Wood + 1 Iron + 1 Food` | Lasts until it saves you. It stays across rounds until it blocks a life loss. A Shield crafted during your own mini-game counts from the next game. Greyed out if already shielded or short on resources. |
| **Extra Life** | `2 Food + 1 Wood + 1 Iron` | Spend immediately to restore `1 life`, except during your own mini-game, when it counts from the next game. Greyed out at 4 lives or if short on resources. |
| **Double Move** | `1 Wood + 1 Food + 1 Iron` | During Move, tap to highlight active hexes within 2 steps. Resources are spent only when a 2-step move locks in. Tap again to cancel without spending. |

### 3.4 Encounters
- **Solo arrival:** A player alone on a hex waits through reveal. No solo minigame starts.
- **2 players on a hex:** Always start a 1v1 mini-game. There is no Truce skip.
- **3+ players on a hex:** Automatically start a free-for-all mini-game. In either normal-round format, only a sole lowest-ranked player takes `1` damage. See section 4 for scores and no-shows.

### 3.5 Secret Murderer: Delayed Poison & Accusations
- **Delayed Poison:** After movement, the Murderer may privately choose one other living player on the same hex. Players with only 1 life left cannot be targeted. The strike stays secret in the current round: nothing is announced when it is chosen. A strike in round N locks out round N+1 and deals shieldable damage in the N+1 summary, even if the Murderer has since died or been kicked. If the target is down to 1 life when poison resolves, the hit fizzles and they stay at 1 heart. Discard it if the target is no longer alive or the match has ended. Don't offer poison once Sudden Death has begun, because no normal summary follows it. Delay obscures the source but doesn't guarantee secrecy when the TV showed who shared a hex.
- **One-Shot Accusation:** During Movement, a living Survivor may nominate another living player if any Murderer is still alive. Spend the charge when a valid choice locks, not when it is selected. Resolve in the summary: a correct guess (either Murderer) heals the accuser `1 life` (max 4) and damages the accused Murderer `1 life`; a wrong guess damages the accuser `1 life`. Accusation damage bypasses shields. Give the accuser the result privately; public life changes may still give players a clue. If every Murderer is eliminated, continue without offering new accusations or poison. Murderers cannot poison each other.
- **Mass Brawl boxes:** Each match schedules 2 Mass Brawl boxes on different rounds, unless the host turns Mass Brawl off in the lobby. A box appears on a random empty, uncollapsed, non-centre hex, never two at once. The first player to land on it stays on that hex; every other living player is moved to `(0,0)` for a centre Duel or Brawl. If the hex collapses first, the box is cleared and may respawn later if still untriggered.

### 3.6 Round State Machine

| Phase | Deadline and default |
| :--- | :--- |
| `LOBBY` | No deadline. Host starts once the player count is valid. |
| `ROLE_REVEAL` | 5s, then ready-up for Round 1. Role remains available privately if the player misses the modal. |
| `NEXT_ROUND_READY` | 30s max. Start on unanimous living-player Ready, host Skip, or expiry. Disconnected players don't block expiry. Both screens show the countdown and ready count. |
| `MOVEMENT` | 20s. Latest valid choices lock at expiry; move one adjacent active hex or Stay. Defaults: Stay, no craft, and no accusation. Apply crafts, then simultaneous moves. |
| `REVEAL_AND_BOX` | Apply tile effects. Short reveal window, then encounters. |
| `ENCOUNTER_DECISION` | If any hex is shared, wait the full 8s regardless of poison eligibility or submissions, so timing doesn't reveal the role. Lock the latest valid choices; default Truce and no poison. |
| `MINIGAMES_AND_BOXES` | Run contests concurrently, max 15s. Close each on all results or timeout; absent results are no-shows. |
| `ROUND_SUMMARY_AND_COLLAPSE` | Resolve once on entry (see section 3.7). Show the feed for 5s, then go to standings or ready-up. |
| `MATCH_OVER` | No deadline. Show final standings until the host chooses Play Again. |

Skip waits with no applicable actions, but still apply tile and summary effects. Sudden Death uses only ready-up, the mandatory contest, and summary. Accept inputs before, not at, the server deadline. Scope lobby actions to the current room and in-match actions to the match and phase IDs (plus prompt ID for contests); reject stale or unauthorized inputs and make retries harmless. Expiry, early completion, and host Skip use a single transition that advances a phase only once.

### 3.7 Resolution Order, Ties & Host Controls

| Order | Apply once |
| ---: | :--- |
| 1 | In normal rounds, apply correct-accusation heals. Medkits and camp heals have already applied. |
| 2 | Apply damage in order: lost contest, due poison, collapse, then accusation. A shield absorbs the first eligible point; accusation damage ignores it. Resolve all queued effects without eliminating anyone mid-batch. In Centre Brawl, apply only the escalating contest damage. |
| 3 | Eliminate players at zero lives. If everyone who entered the summary alive hits zero, choose the winner only from that group: most total resources after the round, then the match-seeded order. Otherwise the sole living player wins, if any. |
| 4 | If the match continues, remove collapsed tiles and relocate surviving stranded players. Publish the outcome and a batched public feed without private choices or poison-source attribution. For non-winners, rank by latest elimination round; players eliminated together share a place. |

- **Kick AFK:** Allow kicks only in Lobby and during ready-up, never with an unresolved contest. A kicked player loses their seat and reconnect credential. Drop queued poison targeting that seat; poison they already placed remains. A mid-match kick counts as elimination; recheck victory and readiness.
- **Play Again:** From standings, return to the same lobby and QR with remaining seats and credentials. At Start create a new match ID, reset all per-match state, and generate fresh roles, tiles, and spawns. Ignore requests and callbacks from the previous match.
- **End Room:** Require host confirmation, discard match state, and invalidate all seats and the QR code. Use this before changing the join origin.

## 4. Mini-Games (Latency-Tolerant, Not Cheat-Proof)

**Quick-Fire Trivia (1v1, Brawl).** Hosts can turn Trivia **On** or **Off** in the lobby. The default is **On**, and Trivia never enters Duel, Brawl, or Showdown pools while it is off. When it is on, use a bundled general-knowledge bank with four clear choices, age-bracket tags, and the answer key on the server. Each trivia contest is **two questions**. Score by total correct answers (0–2); ties break by lower total response time. Edge hides two wrong choices on both questions. The phone shows a `Q1 / 2` then `Q2 / 2` pill.

**Guess the Nearest (Duel, Brawl, Showdown).** Use a bank of 35+ verified numeric questions. Players type a guess. Closest absolute error wins; equal margins break by earlier submit time. No-shows rank last.

**Close Enough / Estimate (1v1, FFA, Solo).** Use a bank of 50+ real-world numeric questions with a verified answer, unit, and a generous ±tolerance of about 12–20% of the answer. Solo passes if `|guess - answer| <= tolerance`; Edge widens solo tolerance by 50%. In normal 1v1/FFA rounds, closest absolute error wins and the furthest loses 1 life. Equal adjusted errors share a rank; no-shows rank below every guess. Edge reduces competitive error by 20% and can show a bracket hint. The phone uses a numeric input, unit badge, and an animated reveal bar.

**Shared rules:** The server validates participant, prompt, answer or score range, and deadline, and accepts only one result per player per prompt. Network arrival order never breaks ties. A reconnect can resume the same prompt within the grace window if its local timer is intact. If a reload or sleep discards or interrupts that timer, don't restart it; show a no-show for unanswered timed prompts and preserve any accepted result. Client timing reduces network bias but isn't proof of honest play; v1 assumes trusted friends.

**Also in rotation:**
- **Precision Stop (1v1, FFA, Solo):** Rank by distance from centre as a percentage of bar width; solo passes at 5% or less. Edge subtracts 5 percentage points from the error, flooring it at zero.
- **Blind Clock (1v1, FFA, Solo):** Show the 7.0s target and rules, then a 3-2-1-GO countdown. The hidden clock starts at GO. Rank by absolute error from 7s; Edge subtracts 250ms from that error, flooring it at zero.
- **Reaction Duel (1v1):** After a random 2-5s wait, show `DRAW!` as well as a colour change. Rank valid taps by elapsed time from display. False starts and no-shows are equally last (both false-starting is a tie). Edge doesn't apply.
- **Close Enough (1v1, FFA, Solo):** See Estimate rules above.
- **Memory Flash (1v1, FFA, Solo):** Show “Remember the order the boxes are highlighted and repeat it”, pause about 2.5s, then highlight a 7-box chain on a 3×3 grid at about 0.5s per box. Players then have 20s to repeat the pattern. Rank by correct taps in order, then local completion time. Edge does not shorten the chain.
- **Quick Math Sprint (1v1, FFA, Solo):** Three multiple-choice arithmetic questions. Rank by correct count, then total local time. Edge removes one wrong option and adds 3s.
- **Higher or Lower (1v1, FFA, Solo):** Four two-button comparison questions from a 40+ pair bank. Rank by correct count, then local time. Edge shows a hint.
- **Tic-Tac-Toe (1v1 only):** Live 3×3 board. `X` goes first; Edge takes `X`. Each turn lasts 7s, then a random open square is auto-placed. Three in a row wins and the opponent loses 1 life. A full board with no winner is a draw and nobody loses a life.

Rooms remember recent mini-game kinds so the same game does not repeat back-to-back. Tap and mashing games are weighted down and cannot run back-to-back when another game is available. Duels and Showdowns favour Tic-Tac-Toe and Four in a Row. Guess the Nearest has a strong weight in Duel, Brawl, and Showdown.

Solo Quiz retains instant Correct/Wrong feedback. Competitive Quiz holds answers until the round wash-up; Estimate reveals the answer, guess, and error on phones only after the contest locks.

The host map is temporarily replaced by a wash-up after every round, including the last and rounds with no contests. Each contest shows players in result order, with Estimate guesses and errors, Quiz correctness and answer keys, and clear winner, loser, tie, or solo labels. The wash-up also shows life gains and losses, shields spent, deaths, and collapsed tiles without naming secret actors. Contest and final wash-ups stay open until the host presses Continue; other wash-ups auto-advance. The updated map returns for ready-up if the match continues.

When delayed poison deals damage, the Host and phone summary feeds show a red murder alert naming the victim and the hex label.

For these timed games, a no-show ranks below a valid result, and equal scores tie. Use the same normal-round and Sudden Death tie rules as Trivia.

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
  - **Wood:** Pastel mint / sage green (`#BBF7D0` fill, `#166534` ink and tree icon).
  - **Food:** Pastel buttercup (`#FEF08A` fill, `#713F12` ink and food icon).
  - **Iron:** Pastel powder blue / periwinkle (`#BFDBFE` fill, `#1E40AF` ink and ore icon).
  - **Out / Collapse Warning:** Muted grey fill for Out hexes. A pulsing solid red border (`#DC2626`) marks a hex that falls this round.
- **Animations, bars & infographics:** Use crisp, purposeful motion and clean visual bars/infographics so everyone can follow the action without reading walls of text (animated countdown bars and phase progress rings, smooth token glides between hexes, visual life and shield bars on Host, private resource bars on each phone, and animated round-summary cards).
- **Hidden Host resources:** The shared `/host` screen lists each player with avatar, name, lives, shield, alive/eliminated, and ready status. Do not show Wood, Food, or Iron counts on Host or in the public state payload, so the living-room TV cannot reveal who is close to crafting a power. Each player still sees their own resources on `/join`.
- **Expandable corner Map button (Phone):** Include a compact map icon button in the corner of the mobile UI that expands an overlay of the 19-hex board anytime.
- **Full Phone Map:** On a player's phone, the inline Move map and expandable Map overlay show every hex on the board, matching the Host screen: resource colours and icons, cracking warnings, collapsed tiles, and player positions. Movement stays tap-to-move and is still limited to adjacent hexes, or BFS distance `<= 2` when Double Move is armed.
- **Mandatory simple onboarding (`/join`):** After choosing a name and avatar, players see five visual cards before entering the lobby: The Murderer (4+ players, delayed poison, Clues and Accuse, 8+ Recruit at 4 lives); Move & Gather (collect Wood, Food, and Iron); Face Others; Unlock Powers (spend those resources on the phone for Shield, Extra Life, or Double Move); and Survive the Shrinking Map, including Mass Brawl boxes. Use one short sentence per card, `Back` and `Next` to move between cards, `Skip` to finish early, and `Join Lobby` on the last card. Save completion on the seat so reconnect and Play Again don't repeat the walkthrough; a labelled `?` button reopens it without changing lobby readiness. Role Reveal repeats the Murderer rules on each phone and on the Host board.
- **Accessible phone play:** Don't rely on colour, audio, or animation alone for warnings, prompts, or results. Show text or icons, support reduced motion, and keep the phase's main action reachable without opening the map.
- **Crowded hexes:** On the host board, group player markers into a count if they would overlap, and keep the roster and encounter participants legible at 20 players.

---

## 6. Security & Hardening Checklist
- **Authorization:** Room codes locate a room, not a seat or a host. Use separate, unpredictable host and player credentials; the local startup console supplies the host credential for room creation and controls. Never put credentials in the QR URL, public state, or logs. Allow only the configured game origins and the local host origin, and require credentials even on a trusted origin.
- **State separation:** Build host and individual player views server-side for both live updates and reconnects. Host and phones share the public board: tile contents, player positions, encounters, and collapse state. Secret roles, pending poison, private choices, answer keys, and player resource counts stay out of public payloads. Phones still get their own private role, inventory, resources, and prompt. Keep public roster, phase, and round outcomes separate from private prompts.
- **Input limits:** Validate event shape, phase, actor, and target server-side; cap event size and display-name length, and rate-limit joins and rapid or invalid actions. Render names as text. Use the tunnel only with invited players and close it when the session is over.

---

## 7. Phased Build Roadmap
1. **Lobby & networking:** Serve `/host` and `/join`, emoji avatars, QR, and reconnect. Verify with a real phone on LAN and another session on cellular through the tunnel. Check host refresh, duplicate-tab takeover, denied or unsupported Wake Lock, invalid room codes, stale credentials after restart, and rejection of host actions from a player.
2. **Playable match:** Ship the map, movement, both collapses, normal encounters, and the mandatory Centre Brawl. Start with state-machine tests for shared arrivals, spawn/Stay/forced-move rewards, both collapse boundaries, a final pair, all-wrong and all-no-show contests, and Skip racing expiry. Run a 20-client match through Play Again: check shared spawns, crowded-board legibility, that the brawl reaches a sole survivor, and stale input rejection.
3. **Crafting & secret role:** Add Shields, Medkits, Edge, poison, and accusations. Cover the four-life cap, simultaneous damage and the all-dead tiebreak, poison due after the Murderer leaves, shield ordering, one-shot input replay, and private payloads on join and reconnect. Refresh during an active contest and check that accepted results survive and an unanswered timer doesn't restart. Add the four-card onboarding; verify it gates the first Start but doesn't repeat on reconnect or Play Again. Playtest whether farming easy revisits or stockpiling resources for shields dominates exploring or fighting.
4. **Polish after playtesting:** Keep a short setup and troubleshooting README for LAN and the tunnel. Check phone controls with reduced motion and without audio or colour cues. Add the optional timing games only if the first game is fun end to end. Defer photo uploads, age-banded trivia, and bots; use multiple browser clients for early solo development.
