import { useState } from 'react';
import type { PublicPlayer, StateSyncPayload } from '@shared/types';
import { murdererPanelModel } from '@shared/murdererAction';
import AvatarView from './AvatarView';
import { HeartIcon } from './Icons';
import { PoisonDrop } from './GameVisuals';
import { socket } from '../lib/socket';
import { useUnlockUnconfirmed } from '../lib/useUnlockOnError';

export default function MurdererActionPanel({
  sync,
}: {
  sync: StateSyncPayload;
}) {
  const pub = sync.public;
  const priv = sync.private;
  const me = pub.players.find((player) => player.id === priv?.playerId);
  const model = murdererPanelModel({
    role: priv?.role ?? null,
    alive: Boolean(me?.isAlive),
    phase: pub.phase,
    round: pub.round,
    me,
    players: pub.players,
    map: pub.map,
    submittedPoison: Boolean(priv?.submittedPoison),
    poisonLockedTarget: priv?.poisonLockedTarget,
    poisonCooldownUntilRound: priv?.poisonCooldownUntilRound,
  });
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pendingId, setPendingId] = useState<string | null | undefined>();
  useUnlockUnconfirmed(Boolean(priv?.submittedPoison), () => {
    if (!priv?.submittedPoison) setPendingId(undefined);
  });

  if (!priv || priv.role !== 'MURDERER') return null;

  const locked = Boolean(priv.submittedPoison) || pendingId !== undefined;
  const canOpenPicker = Boolean(model?.buttonEnabled) && !locked;
  const fellow = priv.fellowMurderers ?? [];
  const recruitTargets = priv.recruitTargets ?? priv.prompt.recruitTargets ?? [];
  const canRecruit = Boolean(priv.canRecruit || priv.prompt.canRecruit);

  const choose = (targetId: string | null) => {
    setPendingId(targetId);
    setPickerOpen(false);
    if (targetId === null) socket.emit('player:skipPoison');
    else socket.emit('player:poison', { targetId });
  };

  return (
    <section
      className="mb-3 rounded-2xl border-2 px-3 py-3"
      style={{ borderColor: '#111111', background: '#ffd6d6', color: '#16120c', boxShadow: '4px 4px 0 #111' }}
      aria-label="Murderer actions"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-meta" style={{ color: '#6b0f0f' }}>Murderer</p>
          <p className="text-body mt-1">{model?.reminder ?? 'You are a Murderer.'}</p>
          {fellow.length > 0 && (
            <p className="text-body mt-1" data-fellow-murderers="true">
              Partner{fellow.length === 1 ? '' : 's'}: {fellow.map((item) => item.name).join(', ')}
            </p>
          )}
        </div>
        {model && (
          <span
            className="shrink-0 rounded-full px-2 py-1 text-meta"
            style={{
              background: model.mode === 'ready' ? '#6b0f0f' : '#ff8a8a',
              color: model.mode === 'ready' ? '#fff' : '#6b0f0f',
              textTransform: 'none',
              letterSpacing: 0,
            }}
          >
            {model.statusBadge}
          </span>
        )}
      </div>

      {canRecruit && recruitTargets.length > 0 && (
        <div className="mt-3 rounded-xl px-3 py-2" style={{ background: '#fff' }} data-recruit-panel="true">
          <p className="text-body font-bold">Recruit a partner</p>
          <p className="text-body mt-1">Once per game. They will know you are the Murderer.</p>
          <div className="mt-2 space-y-2">
            {recruitTargets.map((target) => (
              <button
                key={target.id}
                type="button"
                className="btn btn-danger w-full"
                onClick={() => socket.emit('player:recruit', { targetId: target.id })}
              >
                Recruit {target.name}
              </button>
            ))}
          </div>
        </div>
      )}

      {model?.confirmation ? (
        <p className="mt-3 rounded-xl px-3 py-2 text-body font-bold" style={{ background: '#ff8a8a', color: '#6b0f0f' }} role="status">
          {model.confirmation}
        </p>
      ) : model ? (
        <div className="mt-3 flex gap-2">
          <button
            type="button"
            className="btn btn-danger flex flex-1 items-center justify-center gap-2 disabled:opacity-40"
            disabled={!canOpenPicker}
            onClick={() => setPickerOpen(true)}
          >
            <PoisonDrop size={20} />
            {model.buttonLabel}
          </button>
          {model.buttonEnabled && (
            <button
              type="button"
              className="btn btn-ghost shrink-0"
              disabled={locked}
              aria-pressed={pendingId === null}
              onClick={() => choose(null)}
            >
              Skip
            </button>
          )}
        </div>
      ) : null}

      {model && <p className="text-body mt-2" style={{ color: '#3f3f46' }}>{model.hint}</p>}
      {pendingId !== undefined && !priv.submittedPoison && (
        <p className="text-body mt-1" role="status">Sending…</p>
      )}
      {priv.submittedPoison && pendingId === null && !model?.confirmation && (
        <p className="text-body mt-1" role="status">Locked in. Watch the host screen.</p>
      )}

      {pickerOpen && model && (
        <div className="fixed inset-0 z-30 bg-black/30 p-4" onClick={() => setPickerOpen(false)}>
          <div
            className="card mx-auto mt-12 max-w-md p-4"
            role="dialog"
            aria-label="Choose a player to poison"
            onClick={(event) => event.stopPropagation()}
          >
            <h3 className="text-heading">Poison / Kill</h3>
            <p className="text-body mt-2">
              Only players on your hex. The strike stays secret now and is announced next round.
            </p>
            <div className="mt-3 space-y-2">
              {model.targets.map((target) => (
                <TargetRow
                  key={target.id}
                  target={target}
                  disabled={target.protected || locked}
                  onPick={() => choose(target.id)}
                />
              ))}
              {model.targets.length === 0 && (
                <p className="text-body">No one else is on your hex.</p>
              )}
              <button type="button" className="btn btn-ghost w-full" disabled={locked} onClick={() => choose(null)}>
                Skip this round
              </button>
              <button type="button" className="btn btn-ghost w-full" onClick={() => setPickerOpen(false)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

function TargetRow({
  target,
  disabled,
  onPick,
}: {
  target: {
    id: string;
    name: string;
    lives: number;
    protected: boolean;
    hexLabel: string;
    hexTile: string | null;
    avatar: PublicPlayer['avatar'];
  };
  disabled: boolean;
  onPick: () => void;
}) {
  return (
    <button
      type="button"
      className="btn btn-ghost flex w-full items-center gap-3 text-left disabled:opacity-50"
      disabled={disabled}
      onClick={onPick}
      aria-label={target.protected ? `${target.name}, 1 life left (protected)` : `Poison ${target.name}`}
    >
      <AvatarView avatar={target.avatar} size={36} />
      <span className="min-w-0 flex-1">
        <span className="block text-body font-bold">{target.name}</span>
        <span className="mt-0.5 flex items-center gap-1 text-meta" style={{ textTransform: 'none', letterSpacing: 0 }}>
          <HeartIcon filled size={12} />
          {target.lives} · {target.hexTile ?? 'hex'} {target.hexLabel}
        </span>
        {target.protected && (
          <span className="mt-1 block text-meta" style={{ textTransform: 'none', letterSpacing: 0, color: '#6b0f0f' }}>
            1 life left (protected)
          </span>
        )}
      </span>
    </button>
  );
}
