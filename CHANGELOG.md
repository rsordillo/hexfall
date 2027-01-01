# Changelog

Player and host changes, newest first. There are no version tags. Dates are the days the work landed on the main branch.

## Unreleased

- The README now has a Deploy to Render button that creates a free web service from `render.yaml`.
- Internal names, the package name, saved browser settings, and the timer environment variable now use hexpulsion. Existing saved sessions and settings are copied forward so a player stays in the room.

## 29 December 2026

- Hidden answers stay hidden until a mini-game ends, then every phone and the TV can read them. Four Letter Dash shows the secret word after the round, including for players who ran out of tries, timed out, finished last, were eliminated, or were watching.
- The Four Letter Dash Enter key is larger, sits on the right, and stays off until four letters are typed. The phone says to type a 4-letter word, then tap Enter.
- Once every required connected player is ready, the next game starts in 5 seconds. A longer wait drops to 5 seconds as soon as the last required player is ready. Eliminated and disconnected players do not hold that start.
- Waiting screens say who the game is waiting for and show the same countdown on the phone and the TV.
- Mini-game titles on the phone, TV, Games tab, and rules are Four Letter Dash, Obscure, Four in a Row, and Trust or Trick. Trust or Trick choices are Trust and Trick. The payoffs are unchanged.
- The public name of the game is Hexpulsion.
- A living player can craft a Shield or an Extra Life at any point in a live match. Double Move and the Invisibility Cloak stay on the Move screen. A Shield or Extra Life crafted during your own mini-game counts from the next game. Crafting is blocked while the host has paused, and it does not reset the 5-second start.
- A Shield lasts until it saves you. It stays with the player across rounds, reconnects, and pauses, and it is used only when it blocks the loss of a life.
- The repository now includes a public changelog, a rules guide, and a source-available noncommercial licence. Commercial use needs a separate written agreement.

## 2026-12-28

- Hosts can open a Games tab and turn individual mini-games on or off. At least one Duel game and one Brawl game stay on.
- Four Letter Dash, Obscure, Cut the Wire, and Hex Snipe joined the live rotation.
- The host screen fits a TV viewport more reliably. Pause, reconnect, and the ready countdown were fixed for Safari and other browsers.
- Completed trades appear on the live feed.
- Players can craft an Invisibility Cloak. Hosts can turn the Murderer off.
- Music and sound volume can be set separately. Dropped hex taps were fixed.
- The soundtrack uses recorded orchestral music and cinematic sound effects.
- The centre pull event is called Mass Brawl, and hosts can turn it off in the lobby.
- The TV and phones use a dark midnight look.
- Losing a life shows a full-screen heart drop.
- During Movement, players can trade 3 of one resource to the bank for 1 of another.
- Quick Draw early taps cost 1 point and add a 2-second delay.
- Ready phases start promptly, and speed ties are explained on screen.

## 2026-12-27

- Photo avatars stay out of saved room snapshots so larger rooms keep responding.
- The lobby shows why Start is blocked. Disconnects resolve on their own. Live fights use the TV main stage.
- Phase music and a Showdown score were added.
- The phone Wait card says what the table is doing.
- Hex Tap starts slow and speeds up.
- The TV shows who is in each Duel and Brawl.
- Mass Brawl boxes, the 4-player Murderer rule, and Recruit at 8 or more players were added.
- Guess the Nearest and Higher or Lower were added. Memory Flash is easier to read. Mystery boxes were removed from the live flow.
- The winner gets a victory dance, and Showdown advances on its own.
- Round-end hex resources and higher craft costs were added.
- Players can trade resources with each other.
- Trivia returned behind a host lobby switch.
- Murderer poison controls are clearer on the phone.
- Hot Potato passes, unexplained life loss, and round results were fixed.
- Phones gained a My Stats screen.
- Turn timers were lengthened.
- The host lobby gained how-to-play pictures.
- Players and fallen players are announced one by one.
- Hex types were simplified to one falling border.
- Adding bots no longer closes the lobby.
- TV and phone play cues were added.
- Audit fixes covered performance, map scale, and gameplay bugs.
- Phone reconnects and lock-in feedback were restored.
- Tap registration, score timing, and Hex Tap ties were fixed.
- Blind Clock explains the rules, then counts down.
- The lobby gained a 2-minute countdown, Add Time, and auto-ready.
- Quick Draw became a Wait, then tap sprint.
- Hosts can choose the exact bot count.
- Memory Flash shows a longer chain and more answer time.
- Quiz rounds left the default live pools. Brawl games, duel requests, and tighter maps were added.

## 2026-12-26

- The first playable Hexpulsion match: a TV host board, phone joining, a hex map, movement, mini-games, lives, and a winner.
- Phones can tap a hex to move, use a photo avatar, and reconnect.
- Maps scale with player count.
- Phones show the full map. The TV hides resource counts.
- The current hex is highlighted, and murder alerts appear on the feed.
- Centre Brawl, round wash-ups, and a phone Craft Key were added.
- A Showdown finale and more 1-vs-1 games were added.
- The host screen gained a cast intro and a fallen-player tribute.
- Human players get more time to read contests and recaps.
- Mystery boxes and Hex Tap were tuned after playtests.
- Encounter timing stays private, and host and onboarding overflow was fixed.
- Host and phone sound design was expanded.
