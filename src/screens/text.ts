import type { AttemptKind, Match, Outcome, Team } from '../game/types';

export const TEAM: Record<Team, string> = { red: 'Red', blue: 'Blue' };

export const KIND: Record<AttemptKind, string> = {
  normal: 'Normal turn',
  steal: 'Steal',
  bonus: 'Foul bonus',
  sudden: 'Sudden death',
};

export const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

/** What just happened, without ever mentioning the word. */
export function describeOutcome(outcome: Outcome | null): string {
  if (!outcome) return '';
  const { type, team, kind } = outcome;
  if (type === 'correct') return `${TEAM[team]} scores.`;
  const event = { timeout: 'Time’s up.', skip: 'Skipped.', foul: 'Foul.' }[type];
  if (kind === 'steal' || kind === 'bonus') return `${event} No point.`;
  return `${event} ${type === 'foul' && kind === 'normal' ? 'Bonus word.' : 'Same word.'}`;
}

export function attemptLabel({ attempt }: Match): string {
  return attempt.pair ? `${KIND[attempt.kind]} / Pair ${attempt.pair.number}` : KIND[attempt.kind];
}

export function describeResult({ result, settings, attempt }: Match): string {
  if (result?.reason === 'target') return `Reached ${plural(settings.winningScore, 'point')}`;
  if (result?.reason === 'sudden') return `Sudden death / Pair ${attempt.pair!.number}`;
  return 'Both pots empty';
}

/** Rounded up to a tenth, so the clock only reads 0.0 when time is really up. */
export const formatTime = (ms: number) => (Math.ceil(ms / 100) / 10).toFixed(1);

/** Read out by screen readers. Covers turns, expiry and the result, never the word. */
export function announcement(match: Match | null): string {
  if (!match) return '';
  const { stage, attempt, outcome, result, scores } = match;
  const news = describeOutcome(outcome);
  switch (stage) {
    case 'READY':
      return `${news} ${TEAM[attempt.active]}, ${KIND[attempt.kind]}. Word hidden.`.trim();
    case 'REFILL':
      return `${news} More words needed.`.trim();
    case 'PAUSED':
      return 'Paused. Word hidden.';
    case 'REVIEW_ZERO':
      return 'Review at zero.';
    case 'FINISHED':
      return `Game over. ${TEAM[result!.winner]} wins. Red ${scores.red}, Blue ${scores.blue}.`;
    case 'LIVE':
      return '';
  }
}
