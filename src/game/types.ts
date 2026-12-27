export type Team = 'red' | 'blue';

export type AttemptKind = 'normal' | 'steal' | 'bonus' | 'sudden';

export type Ruling = 'correct' | 'skip' | 'foul';

export interface Settings {
  roundSeconds: number;
  wordsPerTeam: number;
  winningScore: number;
  names: Record<Team, string>;
}

export interface Card {
  id: string;
  text: string;
  families: string[];
}

export interface Pair {
  number: number;
  first: Team;
  slot: 0 | 1;
  /** Null while the pair is waiting for a refill. */
  cardIds: [string, string] | null;
}

export interface Attempt {
  id: string;
  /** Whose normal turn this came from. Decides who plays next. */
  owner: Team;
  /** Who is guessing now. Differs from the owner in a steal or bonus. */
  active: Team;
  kind: AttemptKind;
  /** Null until a normal turn draws its word, or while waiting for a refill. */
  cardId: string | null;
  durationMs: number;
  remainingMs: number;
  /** Set throughout sudden death, including its steals. */
  pair: Pair | null;
}

export interface Outcome {
  id: string;
  type: Ruling | 'timeout';
  team: Team;
  kind: AttemptKind;
  /** True only when the clock ran out live, so a reload or review stays silent. */
  alarm: boolean;
  /** The word just finished, now safe to show. Null while the other team can still steal it. */
  playedCardId: string | null;
}

export interface Refill {
  reason: 'bonus' | 'sudden';
  missing: number;
}

export interface Result {
  winner: Team;
  reason: 'target' | 'pots' | 'sudden';
}

export type Stage = 'READY' | 'LIVE' | 'PAUSED' | 'REFILL' | 'REVIEW_ZERO' | 'FINISHED';

/** The part of a match that Undo puts back. */
export interface MatchCore {
  stage: Stage;
  scores: Record<Team, number>;
  queues: Record<Team, string[]>;
  reserve: string[];
  attempt: Attempt;
  outcome: Outcome | null;
  refill: Refill | null;
  result: Result | null;
}

export interface Match extends MatchCore {
  dealId: string;
  settings: Settings;
  cards: Record<string, Card>;
  revision: number;
  attemptCount: number;
  /** Set only while LIVE. `deadline` is monotonic, `wallExpiry` is for reload recovery. */
  clock: { deadline: number; wallExpiry: number } | null;
  undo: { core: MatchCore; added: string[] } | null;
}
