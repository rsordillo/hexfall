export default function AudioCredits({ compact = false }: { compact?: boolean }) {
  return (
    <details className={`audio-credits ${compact ? 'is-compact' : ''}`}>
      <summary>Audio credits</summary>
      <p>
        Lobby and map: <cite>Chest of Adventure</cite> by Eldritch Grim, <a href="https://creativecommons.org/publicdomain/zero/1.0/">CC0</a>, <a href="https://opengameart.org/content/chest-of-adventure">source</a>.
        Duel and brawl: <cite>Wasteland Showdown</cite> by Matthew Pablo, <a href="https://creativecommons.org/licenses/by/3.0/">CC-BY 3.0</a>, <a href="https://opengameart.org/content/wasteland-showdown-battle-music">source</a>.
        Showdown: <cite>Heroic Demise [Updated Version]</cite> by Matthew Pablo, <a href="https://creativecommons.org/licenses/by/3.0/">CC-BY 3.0</a>, <a href="https://opengameart.org/content/heroic-demise-updated-version">source</a>.
        Victory: <cite>Victory Fanfare Short</cite> by cynicmusic, <a href="https://creativecommons.org/publicdomain/zero/1.0/">CC0</a>, <a href="https://opengameart.org/content/victory-fanfare-short">source</a>.
        Tracks were re-encoded to MP3 and loudness-normalized. Looping battle and finale tracks were trimmed of leading and trailing silence.
        Sound effects are CC0 from StumpyStrust, StarNinjas, rubberduck, and Kenney. Full credits are in AUDIO_CREDITS.md.
      </p>
    </details>
  );
}
