import { useEffect, useState } from 'react';
import {
  LobbyAccuseInfographic,
  LobbyEncounterInfographic,
  LobbyHexCraftInfographic,
  LobbyMurdererInfographic,
  LobbyRoundLoopInfographic,
  LobbyRoundUpInfographic,
} from '../components/GameVisuals';
import AudioCredits from '../components/AudioCredits';

const CARDS = [
  { id: 'round', tab: 'Round', title: 'Each round', Panel: LobbyRoundLoopInfographic },
  { id: 'hexes', tab: 'Hexes', title: 'Hexes and craft', Panel: LobbyHexCraftInfographic },
  { id: 'roundup', tab: 'Mass Brawl', title: 'Mass Brawl', Panel: LobbyRoundUpInfographic },
  { id: 'meet', tab: 'Meet', title: 'Fights', Panel: LobbyEncounterInfographic },
  { id: 'murderer', tab: 'Murderer', title: 'Murderer', Panel: LobbyMurdererInfographic },
  { id: 'accuse', tab: 'Accuse', title: 'Accuse once', Panel: LobbyAccuseInfographic },
] as const;

function cardsForSettings(includeMurderer: boolean, includeMassBrawl: boolean) {
  return CARDS.filter((card) => {
    if (!includeMassBrawl && card.id === 'roundup') return false;
    if (!includeMurderer && (card.id === 'murderer' || card.id === 'accuse')) return false;
    return true;
  });
}

const ROTATE_MS = 8000;

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export default function LobbyHowToPlay({
  includeMurderer = true,
  includeMassBrawl = true,
}: {
  includeMurderer?: boolean;
  includeMassBrawl?: boolean;
}) {
  const cards = cardsForSettings(includeMurderer, includeMassBrawl);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(prefersReducedMotion);
  const card = cards[Math.min(index, cards.length - 1)]!;

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReducedMotion(media.matches);
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    if (paused || reducedMotion) return;
    const id = window.setInterval(() => {
      setIndex((current) => (current + 1) % cards.length);
    }, ROTATE_MS);
    return () => window.clearInterval(id);
  }, [paused, reducedMotion, cards.length]);

  const select = (next: number) => {
    setPaused(true);
    setIndex(next);
  };

  return (
    <section
      className="lobby-howto flex min-h-0 flex-1 flex-col"
      aria-label="How to play"
      onClick={() => setPaused(true)}
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 className="lobby-howto-heading">How to play</h2>
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="How to play cards">
          {cards.map((item, i) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={i === index}
              className={`lobby-howto-tab ${i === index ? 'is-active' : ''}`}
              onClick={(event) => {
                event.stopPropagation();
                select(i);
              }}
            >
              {item.tab}
            </button>
          ))}
        </div>
      </div>
      <div className="lobby-howto-stage min-h-0 flex-1" role="tabpanel" aria-label={card.title}>
        <p className="lobby-howto-title">{card.title}</p>
        <card.Panel />
      </div>
      <div className="mt-2 flex items-center justify-center gap-2" aria-hidden>
        {cards.map((item, i) => (
          <button
            key={item.id}
            type="button"
            className={`lobby-howto-dot ${i === index ? 'is-active' : ''}`}
            tabIndex={-1}
            onClick={(event) => {
              event.stopPropagation();
              select(i);
            }}
          />
        ))}
      </div>
      <AudioCredits />
    </section>
  );
}
