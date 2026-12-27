import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import type { EncounterCount, PlayerMatchStats, Resources } from '@shared/types';
import {
  accusationLabel,
  emptyPlayerMatchStats,
  formatFinishPlace,
  statusLabel,
  winRatePercent,
} from '@shared/playerStats';
import {
  allTimeEncounterWinRate,
  allTimeWinRate,
  resetAllTimeStats,
  type AllTimePlayerStats,
} from '../utils/playerStatsStorage';

type StatsTab = 'match' | 'allTime';

export default function PlayerStatsModal({
  open,
  onClose,
  matchStats,
  allTime,
  onResetAllTime,
  inLobby,
}: {
  open: boolean;
  onClose: () => void;
  matchStats: PlayerMatchStats | null;
  allTime: AllTimePlayerStats;
  onResetAllTime: (next: AllTimePlayerStats) => void;
  inLobby: boolean;
}) {
  const [tab, setTab] = useState<StatsTab>('match');
  const [confirmReset, setConfirmReset] = useState(false);
  const confirmRef = useRef<HTMLDivElement>(null);
  const stats = matchStats ?? emptyPlayerMatchStats();

  useEffect(() => {
    if (confirmReset) confirmRef.current?.scrollIntoView({ block: 'nearest' });
  }, [confirmReset]);

  if (!open) return null;

  return (
    <div className="stats-sheet-backdrop" onClick={onClose} role="presentation">
      <section
        className="stats-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="player-stats-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <h2 id="player-stats-title" className="text-heading">My Stats</h2>
          <button type="button" className="btn btn-ghost px-3 py-2" onClick={onClose}>
            Close
          </button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2" role="tablist" aria-label="Stats sections">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'match'}
            className={`btn ${tab === 'match' ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => setTab('match')}
          >
            This Match
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'allTime'}
            className={`btn ${tab === 'allTime' ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => setTab('allTime')}
          >
            All-Time
          </button>
        </div>

        <div className="mt-4 min-h-0 flex-1 overflow-y-auto pb-[env(safe-area-inset-bottom)]">
          {tab === 'match' ? (
            <MatchStatsPanel stats={stats} inLobby={inLobby} />
          ) : (
            <AllTimeStatsPanel
              stats={allTime}
              confirmReset={confirmReset}
              confirmRef={confirmRef}
              onAskReset={() => setConfirmReset(true)}
              onCancelReset={() => setConfirmReset(false)}
              onConfirmReset={() => {
                onResetAllTime(resetAllTimeStats());
                setConfirmReset(false);
              }}
            />
          )}
        </div>
      </section>
    </div>
  );
}

function MatchStatsPanel({ stats, inLobby }: { stats: PlayerMatchStats; inLobby: boolean }) {
  const encounterRate = winRatePercent(stats.encountersWon, stats.encountersPlayed);
  if (inLobby) {
    return (
      <div className="space-y-3">
        <p className="text-body">Match stats appear once the game starts.</p>
        <StatCard label="Status" value="Lobby" />
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2">
        <StatCard label="Rounds survived" value={String(stats.roundsSurvived)} />
        <StatCard label="Hearts" value={`${stats.lives}/${stats.maxLives}`} hint={statusLabel(stats.status)} />
      </div>
      <StatCard
        label="Encounters"
        value={`${stats.encountersWon} / ${stats.encountersPlayed} won`}
        hint={`${encounterRate}% win rate`}
      >
        <ProgressBar value={stats.encountersWon} max={Math.max(stats.encountersPlayed, 1)} />
      </StatCard>
      <div className="grid grid-cols-3 gap-2">
        <EncounterCard label="Duels" count={stats.duels} />
        <EncounterCard label="Brawls" count={stats.brawls} />
        <EncounterCard label="Mystery" count={stats.mystery} />
      </div>
      <ResourceCard resources={stats.resourcesGathered} crafted={stats.itemsCrafted} />
      <StatCard label="Accusation" value={accusationLabel(stats.accusation)} />
      {stats.poisonsPlaced != null && (
        <StatCard
          label="Poisons"
          value={`${stats.poisonsLanded ?? 0} landed`}
          hint={`${stats.poisonsPlaced} placed`}
        />
      )}
      {stats.finishPlace != null && (
        <StatCard label="Finish" value={formatFinishPlace(stats.finishPlace)} hint={stats.won ? 'Winner' : undefined} />
      )}
    </div>
  );
}

function AllTimeStatsPanel({
  stats,
  confirmReset,
  confirmRef,
  onAskReset,
  onCancelReset,
  onConfirmReset,
}: {
  stats: AllTimePlayerStats;
  confirmReset: boolean;
  confirmRef: RefObject<HTMLDivElement | null>;
  onAskReset: () => void;
  onCancelReset: () => void;
  onConfirmReset: () => void;
}) {
  const winRate = allTimeWinRate(stats);
  const encounterRate = allTimeEncounterWinRate(stats);
  const empty = stats.gamesPlayed === 0;

  return (
    <div className="space-y-2">
      {empty && <p className="text-body">Finish a match on this phone to start tracking all-time stats.</p>}
      <div className="grid grid-cols-2 gap-2">
        <StatCard label="Games played" value={String(stats.gamesPlayed)} />
        <StatCard label="Wins" value={String(stats.wins)} hint={`${winRate}% win rate`} />
      </div>
      <StatCard label="Win rate" value={`${winRate}%`}>
        <ProgressBar value={stats.wins} max={Math.max(stats.gamesPlayed, 1)} />
      </StatCard>
      <StatCard
        label="Encounters won"
        value={`${stats.encountersWon} / ${stats.encountersPlayed}`}
        hint={`${encounterRate}% minigame win rate`}
      >
        <ProgressBar value={stats.encountersWon} max={Math.max(stats.encountersPlayed, 1)} />
      </StatCard>
      <div className="grid grid-cols-2 gap-2">
        <StatCard label="Rounds survived" value={String(stats.roundsSurvived)} />
        <StatCard label="Best survival" value={String(stats.bestSurvival)} hint="Longest match" />
      </div>
      <StatCard label="Highest finish" value={formatFinishPlace(stats.highestFinish)} />

      {confirmReset ? (
        <div ref={confirmRef} className="card p-3">
          <p className="text-body">Reset stats saved on this phone?</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button type="button" className="btn btn-ghost" onClick={onCancelReset}>
              Keep stats
            </button>
            <button type="button" className="btn btn-danger" onClick={onConfirmReset}>
              Reset
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className="btn btn-ghost w-full" onClick={onAskReset}>
          Reset local stats
        </button>
      )}
    </div>
  );
}

function EncounterCard({ label, count }: { label: string; count: EncounterCount }) {
  const rate = useMemo(() => winRatePercent(count.won, count.played), [count.played, count.won]);
  return (
    <div className="card p-3">
      <p className="text-meta">{label}</p>
      <p className="text-heading mt-1">{count.won}/{count.played}</p>
      <p className="text-meta mt-1" style={{ textTransform: 'none', letterSpacing: 0 }}>{rate}%</p>
      <div className="mt-2">
        <ProgressBar value={count.won} max={Math.max(count.played, 1)} />
      </div>
    </div>
  );
}

function ResourceCard({ resources, crafted }: { resources: Resources; crafted: number }) {
  return (
    <div className="card p-3">
      <p className="text-meta">Gathered</p>
      <div className="mt-2 grid grid-cols-3 gap-2">
        <MiniStat label="Wood" value={resources.wood} />
        <MiniStat label="Food" value={resources.food} />
        <MiniStat label="Iron" value={resources.iron} />
      </div>
      <p className="text-body mt-3">Items crafted: {crafted}</p>
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <p className="text-meta">{label}</p>
      <p className="text-heading mt-1">{value}</p>
    </div>
  );
}

function StatCard({
  label,
  value,
  hint,
  children,
}: {
  label: string;
  value: string;
  hint?: string;
  children?: ReactNode;
}) {
  return (
    <div className="card p-3">
      <p className="text-meta">{label}</p>
      <p className="text-heading mt-1">{value}</p>
      {hint && <p className="text-body mt-1">{hint}</p>}
      {children && <div className="mt-2">{children}</div>}
    </div>
  );
}

function ProgressBar({ value, max }: { value: number; max: number }) {
  const width = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <span className="stats-progress" aria-hidden>
      <span className="stats-progress-fill" style={{ width: `${width}%` }} />
    </span>
  );
}
