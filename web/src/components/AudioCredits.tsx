export default function AudioCredits({ compact = false }: { compact?: boolean }) {
  return (
    <details className={`audio-credits ${compact ? 'is-compact' : ''}`}>
      <summary>Audio credits</summary>
      <p>
        Lobby and map: <cite>Chest of Adventure</cite> by Eldritch Grim (CC0).
        Duel and brawl: <cite>Wasteland Showdown</cite> by Matthew Pablo (CC-BY 3.0).
        Showdown: <cite>Heroic Demise [Updated Version]</cite> by Matthew Pablo (CC-BY 3.0).
        Victory: <cite>Victory Fanfare Short</cite> by cynicmusic (CC0).
        Sound effects are CC0 from StumpyStrust, StarNinjas, rubberduck, and Kenney.
      </p>
    </details>
  );
}
