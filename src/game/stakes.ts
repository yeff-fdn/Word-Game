import { matchReducer, otherTeam, stampOf, type MatchAction } from './match';
import type { Match, Team } from './types';

/**
 * What the next word means for the team about to play it.
 * - win: a correct answer leaves the other team no way to win.
 * - lose: a miss leaves this team no way to win.
 * - decided: one team already can't be caught, so nothing rides on this word.
 */
export type Stakes = { kind: 'win' | 'lose' | 'decided'; team: Team } | null;

export function stakesOf(match: Match): Stakes {
  if (match.stage !== 'READY' && match.stage !== 'LIVE' && match.stage !== 'PAUSED') return null;
  const team = match.attempt.active;
  const rival = otherTeam(team);
  if (!canWin(match, rival)) return { kind: 'decided', team };
  if (!canWin(match, team)) return { kind: 'decided', team: rival };
  if (!canWin(playOut(match, 'CORRECT'), rival)) return { kind: 'win', team };
  // A skip is the kindest miss: a foul would only cost this team more words.
  if (!canWin(playOut(match, 'SKIP'), team)) return { kind: 'lose', team };
  return null;
}

/**
 * Plays the rest of the match through the real rules with everything going one
 * team's way. If they don't win like that, they can't win at all.
 */
export function canWin(match: Match, team: Team): boolean {
  let current = match;
  while (current.stage !== 'FINISHED') {
    current = playOut(current, current.attempt.active === team ? 'CORRECT' : 'SKIP');
  }
  return current.result!.winner === team;
}

/** Settles the current attempt, adding stand-in words if the pots have run dry. */
function playOut(match: Match, ruling: 'CORRECT' | 'SKIP'): Match {
  let current = match;
  const send = (action: MatchAction) => {
    current = matchReducer(current, { ...action, ...stampOf(current) });
  };
  if (current.refill) {
    const cards = Array.from({ length: current.refill.missing }, (_, index) => ({
      id: `imagined-${current.revision}-${index}`,
      text: '',
      families: [],
    }));
    send({ type: 'ADD_WORDS', cards });
  }
  if (current.stage === 'READY') send({ type: 'REVEAL', now: 0, wall: 0 });
  // Just before the deadline, so the ruling always counts.
  send({ type: ruling, now: (current.clock?.deadline ?? 0) - 1 });
  return current;
}
