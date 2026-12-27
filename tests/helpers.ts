import type { Deal } from '../src/game/deal';
import { createMatch, matchReducer, stampOf, type MatchAction } from '../src/game/match';
import type { Card, Match, Settings } from '../src/game/types';

export const card = (id: string): Card => ({ id, text: `Word ${id}`, families: [id] });

export function fixedDeal(perTeam: number, spares = 0): Deal {
  const make = (prefix: string, count: number) => Array.from({ length: count }, (_, i) => card(`${prefix}${i + 1}`));
  return { dealId: 'deal', red: make('r', perTeam), blue: make('b', perTeam), reserve: make('s', spares) };
}

/** Drives the reducer with a clock the test controls. */
export class Game {
  match: Match;
  now = 1_000;

  constructor(settings: Partial<Settings> = {}, spares = 0) {
    const full = { roundSeconds: 30, wordsPerTeam: 10, winningScore: 10, names: { red: 'Team 1', blue: 'Team 2' }, ...settings };
    this.match = createMatch(fixedDeal(full.wordsPerTeam, spares), full);
  }

  send(action: MatchAction): this {
    this.match = matchReducer(this.match, { ...action, ...stampOf(this.match) } as never);
    return this;
  }
  wait(seconds: number): this {
    this.now += seconds * 1000;
    return this;
  }
  reveal() { return this.send({ type: 'REVEAL', now: this.now, wall: this.now + 5_000_000 }); }
  resume() { return this.send({ type: 'RESUME', now: this.now, wall: this.now + 5_000_000 }); }
  pause() { return this.send({ type: 'PAUSE', now: this.now }); }
  correct() { return this.send({ type: 'CORRECT', now: this.now }); }
  skip() { return this.send({ type: 'SKIP', now: this.now }); }
  foul() { return this.send({ type: 'FOUL', now: this.now }); }
  undo() { return this.send({ type: 'UNDO' }); }
  keepTimeout() { return this.send({ type: 'KEEP_TIMEOUT' }); }
  add(...ids: string[]) { return this.send({ type: 'ADD_WORDS', cards: ids.map(card) }); }
  expire() {
    return this.wait(this.match.attempt.remainingMs / 1000).send({ type: 'EXPIRE', now: this.now });
  }

  get score() { return `${this.match.scores.red}/${this.match.scores.blue}`; }
  get pots() { return `${this.match.queues.red.length}/${this.match.queues.blue.length}`; }
  get turn() {
    const { stage, attempt } = this.match;
    return `${stage} ${attempt.active} ${attempt.kind}`;
  }
  get cardId() { return this.match.attempt.cardId; }
}
