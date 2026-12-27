import type { Stakes } from '../game/stakes';
import type { AttemptKind, Match } from '../game/types';

export const KIND: Record<AttemptKind, string> = {
  normal: 'Normal turn',
  steal: 'Steal',
  bonus: 'Foul bonus',
  sudden: 'Sudden death',
};

export const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

export const activeName = ({ settings, attempt }: Match) => settings.names[attempt.active];

/** What just happened, without ever mentioning the word. */
export function describeOutcome({ outcome, settings }: Match): string {
  if (!outcome) return '';
  const { type, team, kind } = outcome;
  if (type === 'correct') return `Point to ${settings.names[team]}!`;
  const event = { timeout: 'Time’s up.', skip: 'Skipped.', foul: 'Foul.' }[type];
  if (kind === 'steal' || kind === 'bonus') return `${event} No point.`;
  return `${event} ${type === 'foul' && kind === 'normal' ? 'Bonus word.' : 'Same word.'}`;
}

/** The deciding-word prompts, worded for the referee to read out to the team. */
export function describeStakes(stakes: Stakes, { settings }: Match): { title: string; detail: string } | null {
  if (!stakes) return null;
  const name = settings.names[stakes.team];
  switch (stakes.kind) {
    case 'win':
      return { title: 'Match point!', detail: `${name}, get this word and you win.` };
    case 'lose':
      return { title: 'Last chance!', detail: `${name}, miss this word and you lose.` };
    case 'decided':
      return null;
  }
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
export function announcement(match: Match | null, stakes: Stakes): string {
  if (!match) return '';
  const { stage, attempt, result, scores, settings } = match;
  const news = describeOutcome(match);
  const prompt = describeStakes(stakes, match);
  switch (stage) {
    case 'READY':
      return [news, `${activeName(match)}, ${KIND[attempt.kind]}.`, prompt && `${prompt.title} ${prompt.detail}`, 'Word hidden.']
        .filter(Boolean)
        .join(' ');
    case 'REFILL':
      return `${news} More words needed.`.trim();
    case 'PAUSED':
      return 'Paused. Word hidden.';
    case 'REVIEW_ZERO':
      return 'Review at zero.';
    case 'FINISHED':
      return `Game over. Victory for ${settings.names[result!.winner]}. ${settings.names.red} ${scores.red}, ${settings.names.blue} ${scores.blue}.`;
    case 'LIVE':
      return '';
  }
}
