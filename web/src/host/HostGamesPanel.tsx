import {
  BRAWL_MINI_GAME_KINDS,
  canDisableMiniGame,
  DUEL_MINI_GAME_KINDS,
  enabledHostMiniGameCount,
  hostMiniGameCatalog,
  HOST_MINI_GAME_KINDS,
  isMiniGameEnabled,
  LAST_POOL_GAME_HINT,
} from '@shared/miniGameCatalog';
import type { MiniGameKind } from '@shared/types';
import MiniGameThumb from './MiniGameThumb';

function withOptionalTrivia(pool: MiniGameKind[], includeTrivia: boolean): MiniGameKind[] {
  if (!includeTrivia || pool.includes('trivia')) return pool;
  return [...pool, 'trivia'];
}

export default function HostGamesPanel({
  disabledMiniGames,
  includeTrivia,
  locked,
  onToggle,
  onEnableAll,
}: {
  disabledMiniGames: MiniGameKind[];
  includeTrivia: boolean;
  locked: boolean;
  onToggle: (kind: MiniGameKind, enabled: boolean) => void;
  onEnableAll: () => void;
}) {
  const catalog = hostMiniGameCatalog();
  const enabledCount = enabledHostMiniGameCount(disabledMiniGames, includeTrivia);
  const duelPool = withOptionalTrivia(DUEL_MINI_GAME_KINDS, includeTrivia);
  const brawlPool = withOptionalTrivia(BRAWL_MINI_GAME_KINDS, includeTrivia);

  return (
    <section className="host-games-panel card flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden p-3" aria-label="Games">
      <div className="host-games-toolbar mb-3 flex flex-wrap items-center gap-2">
        <h2 className="text-heading mr-auto">Games</h2>
        <p className="text-meta" data-games-enabled-count="true">
          {enabledCount} / {HOST_MINI_GAME_KINDS.length} games enabled
        </p>
        <button
          type="button"
          className="btn btn-primary"
          disabled={locked || (enabledCount === HOST_MINI_GAME_KINDS.length)}
          onClick={onEnableAll}
        >
          Enable All
        </button>
      </div>
      {locked && (
        <p className="text-body mb-2" role="status">Mini-games can be changed in the lobby.</p>
      )}
      <div className="host-games-grid min-h-0 flex-1 overflow-y-auto">
        {catalog.map((entry) => {
          const on = isMiniGameEnabled(entry.kind, disabledMiniGames, includeTrivia);
          const lastRequired = on && !canDisableMiniGame(entry.kind, disabledMiniGames, duelPool, brawlPool);
          const blocked = locked || lastRequired;
          const hint = lastRequired ? LAST_POOL_GAME_HINT : locked ? 'Mini-games can be changed in the lobby.' : undefined;
          return (
            <article
              key={entry.kind}
              className={`host-game-card ${on ? 'is-on' : 'is-off'}`}
              data-mini-game={entry.kind}
              data-enabled={on ? 'true' : 'false'}
            >
              <MiniGameThumb kind={entry.kind} />
              <div className="host-game-copy min-w-0">
                <div className="host-game-title-row">
                  <h3 className="text-body font-bold">{entry.title}</h3>
                  <div className="host-game-modes">
                    {entry.modes.map((mode) => (
                      <span key={mode} className="host-game-mode">{mode}</span>
                    ))}
                  </div>
                </div>
              </div>
              <p className="host-game-desc" title={entry.description}>{entry.description}</p>
              <button
                type="button"
                role="switch"
                aria-checked={on}
                aria-label={`${entry.title}: ${on ? 'On' : 'Off'}`}
                title={hint}
                disabled={locked || (blocked && on)}
                className={`lobby-switch host-game-switch ${on ? 'is-on' : ''}`}
                onClick={() => {
                  if (locked || (blocked && on)) return;
                  onToggle(entry.kind, !on);
                }}
              >
                <span className="lobby-switch-track" aria-hidden="true">
                  <span className="lobby-switch-thumb" />
                </span>
                <span className="lobby-switch-label">{on ? 'On' : 'Off'}</span>
              </button>
            </article>
          );
        })}
      </div>
    </section>
  );
}
