import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { Avatar, PublicPlayer } from '@shared/types';
import { CAST_SLIDE_MS, CAST_TITLE_MS, FALLEN_SLIDE_MS, FALLEN_TITLE_MS } from '@shared/presentation';
import AudioControls from '../components/AudioControls';
import { cinematicAudio } from './cinematicAudio';

export type CinematicKind = 'cast' | 'fallen';

const EXIT_MS = 480;

const CAST_ACCENTS = ['#fbbf24', '#38bdf8', '#fb7185', '#34d399', '#c084fc', '#fb923c', '#2dd4bf', '#f472b6'];
const FALLEN_ACCENTS = ['#a1a1aa', '#94a3b8', '#d6d3d1', '#a8a29e', '#9ca3af', '#cbd5e1'];

function accentFor(kind: CinematicKind, index: number): string {
  const table = kind === 'cast' ? CAST_ACCENTS : FALLEN_ACCENTS;
  return table[Math.max(0, index) % table.length]!;
}

function CinematicAvatar({ avatar }: { avatar: Avatar }) {
  if (avatar.type === 'photo') return <img src={avatar.dataUrl} alt="" className="cinematic-avatar-media" />;
  return <span className="cinematic-avatar-emoji" aria-hidden="true">{avatar.value}</span>;
}

export default function CinematicSequence({
  kind,
  players,
  round,
  muted,
  musicVolume,
  sfxVolume,
  onToggleMute,
  onMusicVolume,
  onSfxVolume,
  onDone,
}: {
  kind: CinematicKind;
  players: PublicPlayer[];
  round: number;
  muted: boolean;
  musicVolume: number;
  sfxVolume: number;
  onToggleMute: () => void;
  onMusicVolume: (volume: number) => void;
  onSfxVolume: (volume: number) => void;
  onDone: (early: boolean) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [step, setStep] = useState(-1);
  const [drainedStep, setDrainedStep] = useState<number | null>(null);
  const drained = drainedStep === step;
  const [leaving, setLeaving] = useState(false);
  const player = step >= 0 ? players[step] : undefined;
  const last = step === players.length - 1;
  const title = kind === 'cast' ? 'Meet the players' : `The fallen · Round ${round}`;
  const eyebrow = `${kind === 'cast' ? 'Player' : 'Fallen'} ${step + 1} of ${players.length}`;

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
    const slideMs = kind === 'cast' ? CAST_SLIDE_MS : FALLEN_SLIDE_MS;
    const stepMs = step < 0 ? (kind === 'cast' ? CAST_TITLE_MS : FALLEN_TITLE_MS) : slideMs;
    const timers: number[] = [];
    if (player && kind === 'cast') cinematicAudio.playRevealHit(step, player.id);
    if (player && kind === 'fallen') {
      timers.push(window.setTimeout(() => {
        setDrainedStep(step);
        cinematicAudio.playCannon(step, player.id);
      }, slideMs * 0.45));
    }
    if (last) timers.push(window.setTimeout(() => setLeaving(true), stepMs - EXIT_MS));
    timers.push(window.setTimeout(() => (last ? onDone(false) : setStep(step + 1)), stepMs));
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [step, kind, player, last, onDone]);

  return (
    <dialog
      ref={dialogRef}
      className={`cinematic-overlay cinematic-${kind}`}
      aria-label={kind === 'cast' ? 'Cast intro' : 'Fallen tribute'}
      style={{ '--cinematic-accent': accentFor(kind, step) } as CSSProperties}
      onCancel={(event) => {
        event.preventDefault();
        onDone(true);
      }}
    >
      <div className="cinematic-rays" />
      <div className="cinematic-vignette" />
      <div className="cinematic-aura" />
      <div className="cinematic-controls">
        <AudioControls
          tone="dark"
          muted={muted}
          musicVolume={musicVolume}
          sfxVolume={sfxVolume}
          onToggleMute={onToggleMute}
          onMusicVolume={onMusicVolume}
          onSfxVolume={onSfxVolume}
        />
        <button type="button" className="btn cinematic-btn" onClick={() => (last ? onDone(true) : setStep(step + 1))}>
          Next
        </button>
        <button type="button" className="btn cinematic-btn" onClick={() => onDone(true)}>
          {kind === 'cast' ? 'Skip Intro' : 'Skip'}
        </button>
      </div>
      <p className="sr-only" aria-live="polite">
        {player ? `${eyebrow}: ${player.name}${drained ? ' has fallen' : ''}` : title}
      </p>
      <div key={step} className={`cinematic-stage${leaving ? ' is-leaving' : ''}`}>
        {player ? (
          <>
            <p className="cinematic-eyebrow">{eyebrow}</p>
            <div className={`cinematic-frame${drained ? ' is-drained' : ''}`}>
              <CinematicAvatar avatar={player.avatar} />
              <span className="cinematic-sheen" />
            </div>
            <h2 className={`cinematic-name${drained ? ' is-fallen' : ''}`}>{player.name}</h2>
            {kind === 'fallen' && drained && <p className="cinematic-epitaph">has fallen</p>}
          </>
        ) : (
          <h2 className="cinematic-title">{title}</h2>
        )}
      </div>
    </dialog>
  );
}
