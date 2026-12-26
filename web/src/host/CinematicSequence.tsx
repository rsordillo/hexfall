import { useEffect, useState, type CSSProperties } from 'react';
import type { Avatar, PublicPlayer } from '@shared/types';
import { cinematicAudio } from './cinematicAudio';

export type CinematicKind = 'cast' | 'fallen';

const CAST_MS = 2600;
const FALLEN_MS = 3000;
const EXIT_MS = 480;

const CAST_ACCENTS = ['#fbbf24', '#38bdf8', '#fb7185', '#34d399', '#c084fc', '#fb923c', '#2dd4bf', '#f472b6'];
const FALLEN_ACCENTS = ['#a1a1aa', '#94a3b8', '#d6d3d1', '#a8a29e', '#9ca3af', '#cbd5e1'];

function accentFor(kind: CinematicKind, index: number): string {
  const table = kind === 'cast' ? CAST_ACCENTS : FALLEN_ACCENTS;
  return table[index % table.length]!;
}

function CinematicAvatar({ avatar, drained }: { avatar: Avatar; drained: boolean }) {
  const filter = drained ? 'grayscale(100%) contrast(1.08) brightness(0.8)' : 'none';
  if (avatar.type === 'photo') {
    return (
      <img
        src={avatar.dataUrl}
        alt=""
        className="cinematic-avatar-media"
        style={{ filter }}
      />
    );
  }
  return (
    <span className="cinematic-avatar-emoji" style={{ filter }} aria-hidden="true">
      {avatar.value}
    </span>
  );
}

export default function CinematicSequence({
  kind,
  players,
  round,
  muted,
  onToggleMute,
  onDone,
}: {
  kind: CinematicKind;
  players: PublicPlayer[];
  round: number;
  muted: boolean;
  onToggleMute: () => void;
  onDone: () => void;
}) {
  const [index, setIndex] = useState(0);
  const [drained, setDrained] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const player = players[index];
  const duration = kind === 'cast' ? CAST_MS : FALLEN_MS;
  const skipLabel = kind === 'cast' ? 'Skip Intro' : 'Skip';
  const accent = player ? accentFor(kind, index) : CAST_ACCENTS[0];

  useEffect(() => {
    cinematicAudio.unlock();
    if (kind === 'cast') cinematicAudio.startCastScore();
    else cinematicAudio.startFallenScore();
    return () => cinematicAudio.stop();
  }, [kind]);

  useEffect(() => {
    if (!player) {
      onDone();
      return;
    }
    setDrained(false);
    setLeaving(false);
    if (kind === 'cast') cinematicAudio.playRevealHit(index, player.id);
    const drainAt = kind === 'fallen' ? window.setTimeout(() => {
      setDrained(true);
      cinematicAudio.playCannon(index, player.id);
    }, duration * 0.48) : null;
    const leaveAt = window.setTimeout(() => setLeaving(true), Math.max(0, duration - EXIT_MS));
    const nextAt = window.setTimeout(() => {
      if (index + 1 >= players.length) onDone();
      else setIndex((value) => value + 1);
    }, duration);
    return () => {
      if (drainAt != null) window.clearTimeout(drainAt);
      window.clearTimeout(leaveAt);
      window.clearTimeout(nextAt);
    };
  }, [player, index, players.length, kind, duration, onDone]);

  if (!player) return null;

  return (
    <div
      className="cinematic-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={kind === 'cast' ? 'Cast intro' : 'Fallen tribute'}
      style={{ '--cinematic-accent': accent } as CSSProperties}
    >
      <div className="cinematic-vignette" />
      <div className="cinematic-aura" />
      <div className="cinematic-controls">
        <button type="button" className="btn cinematic-btn" onClick={onToggleMute}>
          {muted ? 'Sound' : 'Mute'}
        </button>
        <button type="button" className="btn cinematic-btn" onClick={onDone}>
          {skipLabel}
        </button>
      </div>
      <div className={`cinematic-stage ${leaving ? 'is-leaving' : ''}`} key={`${kind}-${player.id}`}>
        <p className="cinematic-eyebrow">
          {kind === 'cast' ? `THE PLAYERS · ${index + 1} of ${players.length}` : `FALLEN · ROUND ${round}`}
        </p>
        <div className={`cinematic-frame ${drained ? 'is-drained' : ''}`}>
          <CinematicAvatar avatar={player.avatar} drained={drained} />
        </div>
        <h2 className="cinematic-name">{player.name}</h2>
      </div>
    </div>
  );
}
