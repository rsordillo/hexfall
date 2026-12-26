import { useEffect, useRef, useState } from 'react';
import type { Avatar, PublicPlayer } from '@shared/types';
import { CAST_PRESENTATION_MS, FALLEN_PRESENTATION_MS } from '../../../shared/presentation';
import { cinematicAudio } from './cinematicAudio';

export type CinematicKind = 'cast' | 'fallen';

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
  const duration = kind === 'cast' ? CAST_PRESENTATION_MS : FALLEN_PRESENTATION_MS;
  const skipLabel = kind === 'cast' ? 'Skip Intro' : 'Skip';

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
    if (kind === 'cast') cinematicAudio.playRevealHit();
    const drainAt = kind === 'fallen' ? window.setTimeout(() => {
      setDrained(true);
      cinematicAudio.playCannon();
    }, duration * 0.5) : null;
    const nextAt = window.setTimeout(onDone, duration);
    return () => {
      if (drainAt != null) window.clearTimeout(drainAt);
      window.clearTimeout(nextAt);
    };
  }, [kind, duration, onDone]);

  return (
    <dialog
      ref={dialogRef}
      className="cinematic-overlay"
      aria-label={kind === 'cast' ? 'Cast intro' : 'Fallen tribute'}
      onCancel={(event) => {
        event.preventDefault();
        onDone();
      }}
    >
      <div className="cinematic-vignette" />
      <div className="cinematic-controls">
        <button type="button" className="btn cinematic-btn" onClick={onToggleMute}>
          {muted ? 'Sound' : 'Mute'}
        </button>
        <button type="button" className="btn cinematic-btn" onClick={onDone}>
          {skipLabel}
        </button>
      </div>
      <div className="cinematic-stage">
        <h2 className="cinematic-eyebrow">{kind === 'cast' ? 'The players' : `Fallen · Round ${round}`}</h2>
        <ul className={`cinematic-portraits${players.length === 1 ? ' cinematic-portraits-solo' : ''}`}>
          {players.map((player) => (
            <li key={player.id}>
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
