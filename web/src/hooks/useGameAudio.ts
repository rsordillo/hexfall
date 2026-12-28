import { useEffect, useRef, useState } from 'react';
import type { DamageEvent, PrivatePlayerState, PublicRoomState } from '@shared/types';
import { gameSounds } from '../lib/gameSounds';
import { scoreInputFromPublic, selectScoreState, type ScoreCue } from '../lib/scoreCue';
import { scoreEngine, stopScore } from '../lib/scoreEngine';
import type { AudioRole } from '../lib/soundEngine';
import { stopVictoryFanfare } from '../lib/victoryFanfare';

function useAudioUnlock(role: AudioRole): void {
  useEffect(() => {
    gameSounds.configure(role);
    const unlock = () => gameSounds.unlock();
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    window.addEventListener('touchstart', unlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      window.removeEventListener('touchstart', unlock);
    };
  }, [role]);
}

function playFeedCue(event: DamageEvent, role: AudioRole, playerId?: string): void {
  if (event.kind === 'murder' || event.severity === 'danger') {
    gameSounds.murderSting();
    return;
  }
  if (event.kind === 'elim') {
    gameSounds.cannon();
    return;
  }
  if (event.kind === 'collapse') {
    gameSounds.tileCollapse();
    return;
  }
  if (event.kind === 'accusation') {
    if (event.text.toLowerCase().includes('correct') || event.text.toLowerCase().includes('murderer')) {
      gameSounds.accuseCorrect();
    } else {
      gameSounds.accuseWrong();
    }
    return;
  }
  if (event.duel) {
    const mine = playerId ? event.duel.sides.find((side) => side.playerId === playerId) : null;
    if (event.duel.draw || mine?.outcome === 'draw') gameSounds.draw();
    else if (mine?.outcome === 'shielded') gameSounds.shielded();
    else if (!mine || mine.outcome === 'win') gameSounds.win();
    else gameSounds.loss();
    return;
  }
  if (event.kind === 'duel' || event.kind === 'ffa') {
    gameSounds.clash();
    return;
  }
  if (event.kind === 'trap' || event.kind === 'poison') {
    gameSounds.loss();
    return;
  }
  if (event.kind === 'trade') {
    gameSounds.trade();
    return;
  }
  if (event.text.startsWith('Showdown')) {
    gameSounds.showdown();
  }
}

function accusationCue(events: DamageEvent[]): void {
  const accusations = events.filter((event) => event.kind === 'accusation' || event.text.toLowerCase().includes('accus'));
  if (!accusations.length) return;
  const text = accusations.map((event) => event.text.toLowerCase()).join(' ');
  if (text.includes('wrong') || text.includes('false') || text.includes('innocent')) gameSounds.accuseWrong();
  else if (text.includes('correct') || text.includes('caught') || text.includes('was the murderer')) gameSounds.accuseCorrect();
  else gameSounds.accuseSuspense();
}

function inferHostAccusation(
  prevLives: Record<string, number>,
  pub: PublicRoomState,
  showdownJustStarted: boolean,
): void {
  if (pub.phase !== 'ROUND_SUMMARY_AND_COLLAPSE' || showdownJustStarted) return;
  const gained = pub.players.some((player) => (prevLives[player.id] ?? player.lives) < player.lives);
  const explainedLoss = pub.lastSummary.some((event) =>
    event.kind === 'duel' || event.kind === 'ffa' || event.kind === 'collapse' || event.kind === 'murder' || event.kind === 'trap' || event.kind === 'poison' || Boolean(event.duel),
  );
  const lost = pub.players.some((player) => (prevLives[player.id] ?? player.lives) > player.lives);
  if (gained) gameSounds.accuseCorrect();
  else if (lost && !explainedLoss) gameSounds.accuseWrong();
}

export function useHostGameAudio(pub: PublicRoomState | null | undefined, cinematicActive: boolean): {
  muted: boolean;
  toggleMute: () => void;
  musicVolume: number;
  sfxVolume: number;
  setMusicVolume: (volume: number) => void;
  setSfxVolume: (volume: number) => void;
  scoreCue: ScoreCue;
  scorePlaying: boolean;
} {
  useAudioUnlock('host');
  const [muted, setMuted] = useState(() => {
    gameSounds.configure('host');
    return gameSounds.isMuted();
  });
  const [musicVolume, setMusicVolumeState] = useState(() => gameSounds.musicVolume());
  const [sfxVolume, setSfxVolumeState] = useState(() => gameSounds.sfxVolume());
  const primed = useRef(false);
  const seenFeed = useRef(new Set<string>());
  const lastPhase = useRef<string | null>(null);
  const lastRound = useRef<number>(0);
  const lastShowdown = useRef(false);
  const lastWinner = useRef<string | null>(null);
  const lastCollapsed = useRef(0);
  const lastMoveKey = useRef('');
  const lastEncounters = useRef('');
  const lastGames = useRef('');
  const lastWarning = useRef(false);
  const lastShields = useRef('');
  const lastLives = useRef('');
  const lastLifeMap = useRef<Record<string, number>>({});
  const lastLobbyCount = useRef(0);
  const lastBoom = useRef('');
  const lastWordleSolved = useRef('');
  const scoreState = selectScoreState(scoreInputFromPublic(pub, { cinematicActive, muted }));

  useEffect(() => {
    scoreEngine.sync(scoreState);
  }, [scoreState.cue, scoreState.intensity, scoreState.tension, muted, pub?.roomCode]);

  useEffect(() => () => {
    stopScore();
  }, []);

  useEffect(() => {
    if (!pub) {
      stopScore();
      return;
    }

    const feed = [...pub.damageFeed, ...pub.lastSummary];
    const collapsed = pub.map.filter((hex) => hex.collapsed).length;
    const moveKey = pub.players.map((player) => `${player.id}:${player.q},${player.r}`).join('|');
    const encounterKey = pub.encounters.map((encounter) => encounter.playerIds.join(',')).join('|');
    const gameKey = pub.miniGames.map((game) => game.id).join('|');
    const shieldKey = pub.players.map((player) => `${player.id}:${player.shields}`).join('|');
    const lifeKey = pub.players.map((player) => `${player.id}:${player.lives}:${player.isAlive ? 1 : 0}`).join('|');

    if (!primed.current) {
      primed.current = true;
      for (const event of feed) seenFeed.current.add(event.id);
      lastPhase.current = pub.phase;
      lastRound.current = pub.round;
      lastShowdown.current = pub.showdown;
      lastWinner.current = pub.winnerId;
      lastCollapsed.current = collapsed;
      lastMoveKey.current = moveKey;
      lastEncounters.current = encounterKey;
      lastGames.current = gameKey;
      lastWarning.current = pub.outerWarning;
      lastShields.current = shieldKey;
      lastLives.current = lifeKey;
      lastLifeMap.current = Object.fromEntries(pub.players.map((player) => [player.id, player.lives]));
      lastLobbyCount.current = pub.players.length;
      return;
    }

    if (pub.phase === 'LOBBY') {
      if (pub.players.length > lastLobbyCount.current) gameSounds.join();
      lastLobbyCount.current = pub.players.length;
      seenFeed.current.clear();
      lastPhase.current = 'LOBBY';
      lastShowdown.current = false;
      lastWinner.current = null;
      return;
    }

    const previousPhase = lastPhase.current;
    if (pub.phase !== lastPhase.current) {
      if (pub.phase === 'MOVEMENT') gameSounds.roundStart();
      if (pub.phase === 'ENCOUNTER_DECISION' || pub.phase === 'MINIGAMES_AND_BOXES') gameSounds.clash();
      lastPhase.current = pub.phase;
    }

    if (pub.round !== lastRound.current && pub.phase === 'MOVEMENT') {
      lastRound.current = pub.round;
    } else {
      lastRound.current = pub.round;
    }

    const showdownJustStarted = pub.showdown && !lastShowdown.current;
    if (showdownJustStarted) gameSounds.showdown();
    lastShowdown.current = pub.showdown;

    if (pub.phase === 'ROUND_SUMMARY_AND_COLLAPSE' && previousPhase !== 'ROUND_SUMMARY_AND_COLLAPSE') {
      inferHostAccusation(lastLifeMap.current, pub, showdownJustStarted || pub.showdown);
    }

    if (pub.winnerId && pub.winnerId !== lastWinner.current && pub.phase === 'GAME_OVER') {
      lastWinner.current = pub.winnerId;
    } else {
      lastWinner.current = pub.winnerId;
    }

    if (moveKey !== lastMoveKey.current && (pub.phase === 'REVEAL_AND_BOX' || pub.phase === 'MOVEMENT' || pub.phase === 'ENCOUNTER_DECISION')) {
      const moved = pub.players.some((player) => player.prevQ != null && player.prevR != null && (player.prevQ !== player.q || player.prevR !== player.r));
      if (moved) gameSounds.moveThud();
    }
    lastMoveKey.current = moveKey;

    if (collapsed > lastCollapsed.current) gameSounds.tileCollapse();
    lastCollapsed.current = collapsed;

    if (pub.outerWarning && !lastWarning.current) gameSounds.crackingWarn();
    lastWarning.current = pub.outerWarning;

    if (encounterKey && encounterKey !== lastEncounters.current) gameSounds.clash();
    lastEncounters.current = encounterKey;

    if (gameKey && gameKey !== lastGames.current) gameSounds.clash();
    lastGames.current = gameKey;

    const boomKey = pub.miniGames.filter((game) => game.cutTheWire?.exploding).map((game) => game.id).join('|');
    if (boomKey && boomKey !== lastBoom.current) gameSounds.wireBoom();
    lastBoom.current = boomKey;
    const solvedKey = pub.miniGames.map((game) => `${game.id}:${game.wordle?.solvedCount ?? 0}`).join('|');
    if (solvedKey !== lastWordleSolved.current && pub.miniGames.some((game) => (game.wordle?.solvedCount ?? 0) > 0) && lastWordleSolved.current) {
      gameSounds.wordleSolved();
    }
    lastWordleSolved.current = solvedKey;

    if (shieldKey !== lastShields.current) {
      const gained = pub.players.some((player) => {
        const prev = lastShields.current.split('|').find((entry) => entry.startsWith(`${player.id}:`));
        const before = prev ? Number(prev.split(':')[1]) : player.shields;
        return player.shields > before;
      });
      if (gained) gameSounds.craft('shield');
    }
    lastShields.current = shieldKey;

    if (lifeKey !== lastLives.current) {
      const lost = pub.players.some((player) => {
        const prev = lastLives.current.split('|').find((entry) => entry.startsWith(`${player.id}:`));
        if (!prev) return false;
        const before = Number(prev.split(':')[1]);
        return player.lives < before;
      });
      if (lost && !cinematicActive && pub.phase !== 'ROUND_SUMMARY_AND_COLLAPSE') gameSounds.loss();
    }
    lastLives.current = lifeKey;
    lastLifeMap.current = Object.fromEntries(pub.players.map((player) => [player.id, player.lives]));

    const fresh = feed.filter((event) => !seenFeed.current.has(event.id));
    for (const event of feed) seenFeed.current.add(event.id);
    if (fresh.length) {
      accusationCue(fresh);
      for (const event of fresh) {
        if (event.kind === 'elim' && cinematicActive) continue;
        playFeedCue(event, 'host');
      }
    }
  }, [pub, cinematicActive]);

  return {
    muted,
    musicVolume,
    sfxVolume,
    scoreCue: scoreState.cue,
    scorePlaying: scoreState.cue !== 'silence',
    toggleMute: () => {
      gameSounds.unlock();
      const next = gameSounds.toggleMute();
      if (next) {
        stopVictoryFanfare();
        stopScore();
      }
      setMuted(next);
    },
    setMusicVolume: (volume: number) => {
      gameSounds.unlock();
      gameSounds.setMusicVolume(volume);
      setMusicVolumeState(gameSounds.musicVolume());
    },
    setSfxVolume: (volume: number) => {
      gameSounds.unlock();
      gameSounds.setSfxVolume(volume);
      setSfxVolumeState(gameSounds.sfxVolume());
    },
  };
}

export function usePhoneGameAudio(
  pub: PublicRoomState | null | undefined,
  priv: PrivatePlayerState | null | undefined,
): {
  muted: boolean;
  toggleMute: () => void;
  musicVolume: number;
  sfxVolume: number;
  setMusicVolume: (volume: number) => void;
  setSfxVolume: (volume: number) => void;
} {
  useAudioUnlock('phone');
  const [muted, setMuted] = useState(() => {
    gameSounds.configure('phone');
    return gameSounds.isMuted();
  });
  const [musicVolume, setMusicVolumeState] = useState(() => gameSounds.musicVolume());
  const [sfxVolume, setSfxVolumeState] = useState(() => gameSounds.sfxVolume());
  const primed = useRef(false);
  const seenFeed = useRef(new Set<string>());
  const lastPhase = useRef<string | null>(null);
  const lastPrompt = useRef<string | null>(null);
  const lastResources = useRef('');
  const lastInventory = useRef('');
  const lastCloaked = useRef(false);
  const lastLives = useRef<number | null>(null);
  const lastShowdown = useRef(false);
  const lastWinner = useRef<string | null>(null);
  const lastCollapsed = useRef(0);
  const lastAccusation = useRef(false);
  const lastMini = useRef<string | null>(null);

  useEffect(() => {
    if (!pub || !priv) return;
    const resources = `${priv.resources.wood}:${priv.resources.food}:${priv.resources.iron}`;
    const inventory = `${priv.inventory.shield}:${priv.inventory.extraLife}:${priv.inventory.doubleMove}:${priv.doubleMoveArmed ? 1 : 0}`;
    const me = pub.players.find((player) => player.id === priv.playerId);
    const collapsed = pub.map.filter((hex) => hex.collapsed).length;
    const feed = pub.phase === 'GAME_OVER' || priv.prompt.type === 'summary' ? pub.lastSummary : pub.damageFeed;
    const miniKey = priv.prompt.miniGame
      ? `${priv.prompt.miniGame.id}:${priv.prompt.miniGame.answerFeedback?.seq ?? ''}:${priv.prompt.miniGame.rps?.winnerId ?? ''}:${priv.prompt.miniGame.ticTacToe?.winner ?? ''}:${priv.prompt.miniGame.splitOrSteal?.winnerId ?? ''}:${priv.prompt.miniGame.connectFour?.winnerId ?? ''}:${priv.prompt.miniGame.quickDraw?.winnerId ?? ''}:${priv.prompt.miniGame.hexTap?.winnerId ?? ''}:${priv.prompt.miniGame.hexTap?.draw ? 'draw' : ''}`
      : null;

    if (!primed.current) {
      primed.current = true;
      for (const event of feed) seenFeed.current.add(event.id);
      lastPhase.current = pub.phase;
      lastPrompt.current = priv.prompt.type;
      lastResources.current = resources;
      lastInventory.current = inventory;
      lastCloaked.current = Boolean(priv.cloaked);
      lastLives.current = me?.lives ?? null;
      lastShowdown.current = pub.showdown;
      lastWinner.current = pub.winnerId;
      lastCollapsed.current = collapsed;
      lastAccusation.current = priv.accusationUsed;
      lastMini.current = miniKey;
      return;
    }

    if (pub.phase === 'LOBBY') {
      seenFeed.current.clear();
      lastPhase.current = 'LOBBY';
      stopVictoryFanfare();
      return;
    }

    const previousPhase = lastPhase.current;
    if (pub.phase !== lastPhase.current) {
      if (pub.phase === 'MOVEMENT') gameSounds.roundStart();
      lastPhase.current = pub.phase;
    }

    if (priv.prompt.type !== lastPrompt.current) {
      if (priv.prompt.type === 'encounter' || priv.prompt.type === 'minigame') gameSounds.clash();
      lastPrompt.current = priv.prompt.type;
    }

    if (resources !== lastResources.current) {
      const [wood, food, iron] = lastResources.current.split(':').map(Number);
      if (priv.resources.wood > wood || priv.resources.food > food || priv.resources.iron > iron) gameSounds.pickup();
      lastResources.current = resources;
    }

    if (inventory !== lastInventory.current) {
      const [shield, extra, dbl, armed] = lastInventory.current.split(':').map(Number);
      if (priv.inventory.shield > shield) gameSounds.craft('shield');
      else if (priv.inventory.extraLife > extra || (pub.phase === 'MOVEMENT' && (me?.lives ?? 0) > (lastLives.current ?? 0) && priv.inventory.extraLife === extra)) {
        gameSounds.craft('extraLife');
      } else if (priv.inventory.doubleMove > dbl || (priv.doubleMoveArmed && !armed)) {
        gameSounds.craft('doubleMove');
      }
      lastInventory.current = inventory;
    }

    if (priv.cloaked && !lastCloaked.current) gameSounds.craft('cloak');
    lastCloaked.current = Boolean(priv.cloaked);

    const livesBefore = lastLives.current;
    if (me && livesBefore != null && me.lives < livesBefore) gameSounds.loss();
    lastLives.current = me?.lives ?? lastLives.current;

    if (collapsed > lastCollapsed.current) gameSounds.tileCollapse();
    lastCollapsed.current = collapsed;

    if (pub.showdown && !lastShowdown.current) gameSounds.showdown();
    lastShowdown.current = pub.showdown;
    lastWinner.current = pub.winnerId;

    if (priv.accusationUsed && !lastAccusation.current) gameSounds.accuseSuspense();
    if (priv.accusationUsed && pub.phase === 'ROUND_SUMMARY_AND_COLLAPSE' && previousPhase !== 'ROUND_SUMMARY_AND_COLLAPSE') {
      const nowLives = me?.lives ?? livesBefore;
      if (livesBefore != null && nowLives != null) {
        if (nowLives > livesBefore) gameSounds.accuseCorrect();
        else if (nowLives < livesBefore) gameSounds.accuseWrong();
        else gameSounds.accuseCorrect();
      }
    }
    lastAccusation.current = priv.accusationUsed;

    if (miniKey && miniKey !== lastMini.current) {
      const game = priv.prompt.miniGame;
      const feedback = game?.answerFeedback;
      if (feedback) {
        if (feedback.tone === 'good') gameSounds.win();
        else if (feedback.tone === 'close') gameSounds.draw();
        else gameSounds.loss();
      } else if (game?.rps?.winnerId || game?.ticTacToe?.winner || game?.connectFour?.winnerId || game?.quickDraw?.winnerId || game?.quickDraw?.draw || game?.hexTap?.winnerId || game?.hexTap?.draw || game?.splitOrSteal?.revealed) {
        const winnerId = game.rps?.winnerId ?? game.connectFour?.winnerId ?? game.quickDraw?.winnerId ?? game.hexTap?.winnerId ?? game.splitOrSteal?.winnerId;
        const draw = Boolean(game.rps?.draw || game.ticTacToe?.draw || game.connectFour?.draw || game.quickDraw?.draw || game.hexTap?.draw || game.splitOrSteal?.draw);
        if (draw) gameSounds.draw();
        else if (winnerId && winnerId === priv.playerId) gameSounds.win();
        else if (game.ticTacToe?.winner) {
          if (game.ticTacToe.winner === game.ticTacToe.you) gameSounds.win();
          else gameSounds.loss();
        } else if (winnerId) gameSounds.loss();
      }
    }
    lastMini.current = miniKey;

    const fresh = feed.filter((event) => !seenFeed.current.has(event.id));
    for (const event of feed) seenFeed.current.add(event.id);
    if (fresh.length) {
      accusationCue(fresh);
      for (const event of fresh) playFeedCue(event, 'phone', priv.playerId);
    }
  }, [pub, priv]);

  return {
    muted,
    musicVolume,
    sfxVolume,
    toggleMute: () => {
      gameSounds.unlock();
      const next = gameSounds.toggleMute();
      if (next) stopVictoryFanfare();
      setMuted(next);
    },
    setMusicVolume: (volume: number) => {
      gameSounds.unlock();
      gameSounds.setMusicVolume(volume);
      setMusicVolumeState(gameSounds.musicVolume());
    },
    setSfxVolume: (volume: number) => {
      gameSounds.unlock();
      gameSounds.setSfxVolume(volume);
      setSfxVolumeState(gameSounds.sfxVolume());
    },
  };
}
