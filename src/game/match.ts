import type { Deal } from './deal';
import type { Attempt, AttemptKind, Card, Match, MatchCore, Outcome, Pair, Result, Settings, Team } from './types';

/**
 * Every match decision lives in this pure reducer. Clock readings and new cards
 * arrive inside events; sound, storage and visibility are handled elsewhere.
 */

/** Ties an event to the exact screen it came from, so late taps and timers are ignored. */
export interface Stamp {
  revision: number;
  attemptId: string;
}

export type MatchAction =
  | { type: 'REVEAL' | 'RESUME'; now: number; wall: number }
  | { type: 'CORRECT' | 'SKIP' | 'FOUL' | 'PAUSE' | 'EXPIRE'; now: number }
  | { type: 'KEEP_TIMEOUT' | 'UNDO' }
  | { type: 'ADD_WORDS'; cards: Card[] };

export type MatchEvent = MatchAction & Stamp;

export const otherTeam = (team: Team): Team => (team === 'red' ? 'blue' : 'red');

export const stampOf = (match: Match): Stamp => ({ revision: match.revision, attemptId: match.attempt.id });

function withAttempt(
  match: Match,
  attempt: { owner: Team; active: Team; kind: AttemptKind; cardId: string | null; pair?: Pair | null },
): Match {
  const isExtra = attempt.kind === 'steal' || attempt.kind === 'bonus';
  const durationMs = match.settings.roundSeconds * (isExtra ? 500 : 1000);
  const count = match.attemptCount + 1;
  const next: Attempt = {
    pair: null,
    ...attempt,
    id: `${match.dealId}:${count}`,
    durationMs,
    remainingMs: durationMs,
  };
  return { ...match, stage: 'READY', attempt: next, attemptCount: count, refill: null };
}

export function createMatch(deal: Deal, settings: Settings): Match {
  const cards = [...deal.red, ...deal.blue, ...deal.reserve];
  const ids = (list: Card[]) => list.map((card) => card.id);
  const blank: Match = {
    dealId: deal.dealId,
    settings,
    cards: Object.fromEntries(cards.map((card) => [card.id, card])),
    revision: 0,
    attemptCount: 0,
    clock: null,
    undo: null,
    stage: 'READY',
    scores: { red: 0, blue: 0 },
    queues: { red: ids(deal.red), blue: ids(deal.blue) },
    reserve: ids(deal.reserve),
    attempt: { id: '', owner: 'red', active: 'red', kind: 'normal', cardId: null, durationMs: 0, remainingMs: 0, pair: null },
    outcome: null,
    refill: null,
    result: null,
  };
  return withAttempt(blank, { owner: 'red', active: 'red', kind: 'normal', cardId: null });
}

export function matchReducer(match: Match, event: MatchEvent): Match {
  if (event.revision !== match.revision || event.attemptId !== match.attempt.id) return match;
  const next = transition(match, event);
  return next === match ? match : { ...next, revision: match.revision + 1 };
}

function transition(match: Match, event: MatchAction): Match {
  switch (match.stage) {
    case 'READY':
      if (event.type === 'REVEAL') return reveal(match, event.now, event.wall);
      if (event.type === 'UNDO') return undo(match);
      return match;

    case 'LIVE':
      return whileLive(match, event);

    case 'PAUSED':
      switch (event.type) {
        case 'RESUME':
          return startClock(match, event.now, event.wall);
        case 'CORRECT':
          return settle(match, 'correct', match.attempt.remainingMs);
        case 'SKIP':
          return settle(match, 'skip', match.attempt.remainingMs);
        case 'FOUL':
          return settle(match, 'foul', match.attempt.remainingMs);
        default:
          return match;
      }

    case 'REVIEW_ZERO':
      switch (event.type) {
        case 'CORRECT':
          return settle(match, 'correct', 0);
        case 'FOUL':
          return settle(match, 'foul', 0);
        case 'KEEP_TIMEOUT':
          return settle(match, 'timeout', 0);
        default:
          return match;
      }

    case 'REFILL':
      if (event.type === 'ADD_WORDS') return addWords(match, event.cards);
      if (event.type === 'UNDO') return undo(match);
      return match;

    case 'FINISHED':
      return event.type === 'UNDO' ? undo(match) : match;
  }
}

function startClock(match: Match, now: number, wall: number): Match {
  const { remainingMs } = match.attempt;
  return { ...match, stage: 'LIVE', clock: { deadline: now + remainingMs, wallExpiry: wall + remainingMs } };
}

function reveal(match: Match, now: number, wall: number): Match {
  const { attempt } = match;
  let next: Match = { ...match, undo: null, outcome: null };
  if (attempt.kind === 'normal') {
    const [cardId, ...rest] = match.queues[attempt.owner];
    if (cardId === undefined) return match;
    next = {
      ...next,
      queues: { ...match.queues, [attempt.owner]: rest },
      attempt: { ...attempt, cardId },
    };
  }
  return startClock(next, now, wall);
}

function whileLive(match: Match, event: MatchAction): Match {
  if (!match.clock || !('now' in event)) return match;
  const remainingMs = Math.min(match.attempt.remainingMs, Math.max(0, match.clock.deadline - event.now));
  // At or beyond zero, timeout beats whatever was tapped.
  if (remainingMs === 0) return settle(match, 'timeout', 0, true);
  switch (event.type) {
    case 'CORRECT':
      return settle(match, 'correct', remainingMs);
    case 'SKIP':
      return settle(match, 'skip', remainingMs);
    case 'FOUL':
      return settle(match, 'foul', remainingMs);
    case 'PAUSE':
      return { ...match, stage: 'PAUSED', clock: null, attempt: { ...match.attempt, remainingMs } };
    default:
      return match;
  }
}

/** Records one result for the current attempt and lines up whatever comes next. */
function settle(match: Match, type: Outcome['type'], remainingMs: number, alarm = false): Match {
  const attempt = { ...match.attempt, remainingMs };
  const { active, kind } = attempt;
  // A foul on a normal turn costs a bonus word instead. Sudden death has none to give, so the same word is stolen.
  const canSteal = type !== 'correct' && (kind === 'sudden' || (kind === 'normal' && type !== 'foul'));
  const before: MatchCore = {
    stage: remainingMs > 0 ? 'PAUSED' : 'REVIEW_ZERO',
    scores: match.scores,
    queues: match.queues,
    reserve: match.reserve,
    attempt,
    outcome: null,
    refill: null,
    result: null,
  };
  const settled: Match = {
    ...match,
    attempt,
    clock: null,
    scores: type === 'correct' ? { ...match.scores, [active]: match.scores[active] + 1 } : match.scores,
    outcome: {
      id: `${match.dealId}:${match.revision + 1}`,
      type,
      team: active,
      kind,
      alarm,
      playedCardId: canSteal ? null : attempt.cardId,
    },
    undo: { core: before, added: [] },
  };

  if (canSteal) {
    return withAttempt(settled, {
      owner: attempt.owner,
      active: otherTeam(attempt.owner),
      kind: 'steal',
      cardId: attempt.cardId,
      pair: attempt.pair,
    });
  }
  if (attempt.pair) return afterSuddenDeath(settled);
  if (kind === 'normal' && type === 'foul') return startBonus(settled);
  return afterNormalTurn(settled);
}

/** Takes the penalty word from the offending pot, or from the spares if that pot is empty. */
function startBonus(match: Match): Match {
  const { owner } = match.attempt;
  const [fromPot, ...pot] = match.queues[owner];
  const [fromReserve, ...reserve] = match.reserve;
  const cardId = fromPot ?? fromReserve ?? null;

  const next = withAttempt(match, { owner, active: otherTeam(owner), kind: 'bonus', cardId });
  if (fromPot !== undefined) return { ...next, queues: { ...match.queues, [owner]: pot } };
  if (fromReserve !== undefined) return { ...next, reserve };
  return { ...next, stage: 'REFILL', refill: { reason: 'bonus', missing: 1 } };
}

/**
 * Runs once a normal turn and its steal or bonus are over. Red always starts, so
 * after Red's turn Blue is owed one before the target can decide the match. A team
 * whose pot is empty, having lost words to fouls, has no turn left to wait for.
 */
function afterNormalTurn(match: Match): Match {
  const { owner } = match.attempt;
  const roundOver = owner === 'blue' || match.queues.blue.length === 0;
  const ahead = leaderOf(match);
  if (roundOver && ahead && match.scores[ahead] >= match.settings.winningScore) {
    return finish(match, { winner: ahead, reason: 'target' });
  }

  const next = [otherTeam(owner), owner].find((team) => match.queues[team].length > 0);
  if (next) return withAttempt(match, { owner: next, active: next, kind: 'normal', cardId: null });

  return ahead ? finish(match, { winner: ahead, reason: 'pots' }) : startPair(match, 1, 'red');
}

function leaderOf({ scores }: Match): Team | null {
  if (scores.red === scores.blue) return null;
  return scores.red > scores.blue ? 'red' : 'blue';
}

/** Both tie-break words must be ready before either team starts. */
function startPair(match: Match, number: number, first: Team): Match {
  const [one, two, ...reserve] = match.reserve;
  const cardIds: Pair['cardIds'] = one !== undefined && two !== undefined ? [one, two] : null;
  const next = withAttempt(match, {
    owner: first,
    active: first,
    kind: 'sudden',
    cardId: cardIds?.[0] ?? null,
    pair: { number, first, slot: 0, cardIds },
  });
  if (cardIds) return { ...next, reserve };
  return { ...next, stage: 'REFILL', refill: { reason: 'sudden', missing: 2 - match.reserve.length } };
}

/** Runs once a tie-break word and any steal of it are over. */
function afterSuddenDeath(match: Match): Match {
  const pair = match.attempt.pair!;
  const second = otherTeam(pair.first);
  if (pair.slot === 0) {
    return withAttempt(match, {
      owner: second,
      active: second,
      kind: 'sudden',
      cardId: pair.cardIds![1],
      pair: { ...pair, slot: 1 },
    });
  }
  const leader = leaderOf(match);
  return leader ? finish(match, { winner: leader, reason: 'sudden' }) : startPair(match, pair.number + 1, second);
}

function finish(match: Match, result: Result): Match {
  return { ...match, stage: 'FINISHED', result, refill: null };
}

function addWords(match: Match, cards: Card[]): Match {
  const { refill, attempt } = match;
  if (!refill || cards.length < refill.missing) return match;
  const ids = cards.map((card) => card.id);
  const stocked: Match = {
    ...match,
    cards: { ...match.cards, ...Object.fromEntries(cards.map((card) => [card.id, card])) },
    reserve: [...match.reserve, ...ids],
    undo: match.undo && { ...match.undo, added: [...match.undo.added, ...ids] },
  };

  if (refill.reason === 'sudden') return startPair(stocked, attempt.pair!.number, attempt.pair!.first);
  const [cardId, ...reserve] = stocked.reserve;
  return { ...stocked, stage: 'READY', refill: null, reserve, attempt: { ...attempt, cardId: cardId! } };
}

function undo(match: Match): Match {
  if (!match.undo) return match;
  const { core, added } = match.undo;
  return { ...match, ...core, reserve: [...core.reserve, ...added], clock: null, undo: null };
}

/**
 * Brings a saved match back behind a cover. A match saved mid-word resumes from
 * the wall clock, never with more time than it was saved with.
 */
export function recoverMatch(match: Match, wall: number): Match {
  if (match.stage !== 'LIVE' || !match.clock) return match;
  const remainingMs = Math.min(match.attempt.remainingMs, Math.max(0, match.clock.wallExpiry - wall));
  const recovered: Match =
    remainingMs > 0
      ? { ...match, stage: 'PAUSED', clock: null, attempt: { ...match.attempt, remainingMs } }
      : settle(match, 'timeout', 0);
  return { ...recovered, revision: match.revision + 1 };
}
