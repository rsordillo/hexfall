import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { Avatar, PublicPlayer } from '@shared/types';
import { CAST_PRESENTATION_MS, FALLEN_PRESENTATION_MS } from '@shared/presentation';
import { cinematicAudio } from './cinematicAudio';

export type CinematicKind = 'cast' | 'fallen';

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
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [drained, setDrained] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const duration = kind === 'cast' ? CAST_PRESENTATION_MS : FALLEN_PRESENTATION_MS;
  const skipLabel = kind === 'cast' ? 'Skip Intro' : 'Skip';
  const leadId = players[0]?.id;

  useEffect(() => {
    cinematicAudio.unlock();
    if (kind === 'cast') cinematicAudio.startCastScore();
    else cinematicAudio.startFallenScore();
    return () => cinematicAudio.stop();
  }, [kind]);

  useEffect(() => {
    const dialog = dialogRef.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  useEffect(() => {
    if (kind === 'cast') cinematicAudio.playRevealHit(0, leadId);
    const drainAt = kind === 'fallen' ? window.setTimeout(() => {
      setDrained(true);
      cinematicAudio.playCannon(0, leadId);
    }, duration * 0.48) : null;
    const leaveAt = window.setTimeout(() => setLeaving(true), duration - EXIT_MS);
    const nextAt = window.setTimeout(onDone, duration);
    return () => {
      if (drainAt != null) window.clearTimeout(drainAt);
      window.clearTimeout(leaveAt);
      window.clearTimeout(nextAt);
    };
  }, [kind, duration, leadId, onDone]);

  return (
    <dialog
      ref={dialogRef}
      className="cinematic-overlay"
      aria-label={kind === 'cast' ? 'Cast intro' : 'Fallen tribute'}
      style={{ '--cinematic-accent': accentFor(kind, 0) } as CSSProperties}
      onCancel={(event) => {
        event.preventDefault();
        onDone();
      }}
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
      <div className={`cinematic-stage${leaving ? ' is-leaving' : ''}`}>
        <h2 className="cinematic-eyebrow">{kind === 'cast' ? 'The players' : `Fallen · Round ${round}`}</h2>
        <ul className={`cinematic-portraits${players.length === 1 ? ' cinematic-portraits-solo' : ''}`}>
          {players.map((player, index) => (
            <li key={player.id} style={{ '--cinematic-accent': accentFor(kind, index) } as CSSProperties}>
              <div className={`cinematic-frame ${drained ? 'is-drained' : ''}`}>
                <CinematicAvatar avatar={player.avatar} drained={drained} />
              </div>
              <p className="cinematic-name">{player.name}</p>
            </li>
          ))}
        </ul>
      </div>
    </dialog>
  );
}
