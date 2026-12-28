import { useEffect, useId, useRef, useState } from 'react';

function volumePct(value: number): number {
  return Math.round(Math.min(1, Math.max(0, value)) * 100);
}

export default function AudioControls({
  muted,
  musicVolume,
  sfxVolume,
  onToggleMute,
  onMusicVolume,
  onSfxVolume,
  compact = false,
  tone = 'light',
}: {
  muted: boolean;
  musicVolume: number;
  sfxVolume: number;
  onToggleMute: () => void;
  onMusicVolume: (volume: number) => void;
  onSfxVolume: (volume: number) => void;
  compact?: boolean;
  tone?: 'light' | 'dark';
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const musicPct = volumePct(musicVolume);
  const sfxPct = volumePct(sfxVolume);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      triggerRef.current?.focus();
    };
    window.addEventListener('pointerdown', onPointer);
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('pointerdown', onPointer);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [open]);

  return (
    <div
      ref={rootRef}
      className={`audio-controls ${compact ? 'is-compact' : ''} ${tone === 'dark' ? 'is-dark' : ''} ${open ? 'is-open' : ''}`}
      data-audio-controls="true"
    >
      <button
        ref={triggerRef}
        type="button"
        className={compact ? 'phone-utility-btn px-2 text-meta' : tone === 'dark' ? 'btn cinematic-btn' : 'btn btn-ghost'}
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={open ? 'Close audio settings' : 'Audio settings'}
        onClick={() => setOpen((value) => !value)}
      >
        {muted ? 'Muted' : 'Audio'}
      </button>
      {open && (
        <div id={panelId} className="audio-panel" role="dialog" aria-label="Music and sound FX volumes">
          <div className="audio-panel-head">
            <p className="text-meta">Audio</p>
            <button
              type="button"
              className={tone === 'dark' ? 'btn cinematic-btn' : 'btn btn-ghost'}
              onClick={onToggleMute}
              aria-pressed={muted}
              aria-label={muted ? 'Unmute sound' : 'Mute sound'}
            >
              {muted ? 'Unmute' : 'Mute'}
            </button>
          </div>
          <label className="audio-slider">
            <span className="audio-slider-label">
              <span>Music volume</span>
              <span data-music-volume={musicPct}>{musicPct}%</span>
            </span>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={musicPct}
              aria-label="Music volume"
              onChange={(event) => onMusicVolume(Number(event.target.value) / 100)}
            />
          </label>
          <label className="audio-slider">
            <span className="audio-slider-label">
              <span>Sound FX volume</span>
              <span data-sfx-volume={sfxPct}>{sfxPct}%</span>
            </span>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={sfxPct}
              aria-label="Sound FX volume"
              onChange={(event) => onSfxVolume(Number(event.target.value) / 100)}
            />
          </label>
        </div>
      )}
    </div>
  );
}
