import { useEffect, useState } from 'react';
import { VICTORY_DANCE_MS } from '@shared/presentation';
import type { PublicPlayer, PublicRoomState } from '@shared/types';
import AvatarView from './AvatarView';
import ConfettiBurst from './ConfettiBurst';
import { prefersReducedMotion } from '../lib/motion';
import { playVictoryFanfare, stopVictoryFanfare } from '../lib/victoryFanfare';
import { rivalOutCount } from '../host/hostStage';

function matchHighlights(pub: PublicRoomState, winner: PublicPlayer | undefined): string[] {
  const fallen = rivalOutCount(pub.players, pub.winnerId);
  const lines = [
    `Round ${Math.max(1, pub.round)}`,
    fallen === 1 ? '1 rival out' : `${fallen} rivals out`,
  ];
  if (winner) lines.push(`${winner.lives} ${winner.lives === 1 ? 'life' : 'lives'} left`);
  if (pub.showdown) lines.push('Won the Showdown');
  else if (pub.suddenDeath) lines.push('Won the Centre Brawl');
  return lines;
}

export default function WinnerCelebration({
  pub,
  muted,
  youId,
  variant = 'host',
}: {
  pub: PublicRoomState;
  muted: boolean;
  youId?: string;
  variant?: 'host' | 'phone';
}) {
  const winner = pub.players.find((player) => player.id === pub.winnerId);
  const murdererReveals = pub.murdererReveals?.length
    ? pub.murdererReveals
    : pub.murdererReveal
      ? [pub.murdererReveal]
      : [];
  const [dancing, setDancing] = useState(true);
  const reduced = prefersReducedMotion();
  const youWon = Boolean(youId && winner && youId === winner.id);
  const highlights = matchHighlights(pub, winner);
  const avatarSize = variant === 'host' ? 168 : 112;

  useEffect(() => {
    setDancing(true);
    const timer = window.setTimeout(() => setDancing(false), VICTORY_DANCE_MS);
    return () => window.clearTimeout(timer);
  }, [pub.winnerId, pub.matchId]);

  useEffect(() => {
    if (!dancing || muted) {
      stopVictoryFanfare();
      return;
    }
    const handle = playVictoryFanfare();
    return () => handle.stop();
  }, [dancing, muted, pub.winnerId, pub.matchId]);

  return (
    <section
      className={`winner-celebration ${variant === 'phone' ? 'is-phone' : 'is-host'} ${dancing && !reduced ? 'is-dancing' : 'is-settled'}`}
      data-winner-celebration="true"
      data-victory-dance={dancing ? 'true' : 'false'}
      aria-live="polite"
    >
      <ConfettiBurst active />
      {dancing && <div className="winner-confetti-loop" aria-hidden />}
      <div className="winner-spotlight" aria-hidden />
      <p className="winner-kicker">Winner</p>
      <p className="winner-banner">CHAMPION</p>
      <div className={`winner-portrait ${dancing && !reduced ? 'is-dancing' : ''}`}>
        <span className="winner-crown" aria-hidden>♛</span>
        {winner ? <AvatarView avatar={winner.avatar} size={avatarSize} /> : null}
      </div>
      <h2 className="winner-name">{winner?.name ?? 'None'}</h2>
      {variant === 'phone' && (
        <p className="winner-you">{youWon ? 'You won the match!' : winner ? `${winner.name} wins!` : 'Match over'}</p>
      )}
      {murdererReveals.length > 0 && (
        <div className="winner-murderer">
          {murdererReveals.length > 1 ? 'Murderers:' : 'Murderer:'}
          {murdererReveals.map((reveal) => {
            const murderer = pub.players.find((player) => player.id === reveal.id);
            return (
              <span key={reveal.id} className="inline-flex items-center gap-1">
                {murderer ? <AvatarView avatar={murderer.avatar} size={variant === 'host' ? 28 : 22} /> : null}
                <span>{reveal.name}</span>
              </span>
            );
          })}
        </div>
      )}
      <ul className="winner-highlights">
        {highlights.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      <p className="winner-caption">{dancing ? 'Victory dance' : 'Match complete'}</p>
    </section>
  );
}
