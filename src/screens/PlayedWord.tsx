import type { Match } from '../game/types';

/** Shows the word that was just finished. Empty while it can still be stolen. */
export function PlayedWord({ match }: { match: Match }) {
  const id = match.outcome?.playedCardId;
  const card = id ? match.cards[id] : undefined;
  if (!card) return null;
  return (
    <span className="played-word">
      The word was <strong translate="no">{card.text}</strong>
    </span>
  );
}
