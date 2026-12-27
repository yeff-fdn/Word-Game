import { describe, expect, test } from 'vitest';
import { matchReducer, otherTeam, stampOf } from '../src/game/match';
import { canWin, stakesOf } from '../src/game/stakes';
import type { Match, Team } from '../src/game/types';
import { card, Game } from './helpers';

type Play = 'CORRECT' | 'SKIP' | 'FOUL';
const PLAYS: Play[] = ['CORRECT', 'SKIP', 'FOUL'];
let extra = 0;

/** Settles one attempt and stops at the next covered screen. */
function play(match: Match, ruling: Play): Match {
  let next = matchReducer(match, { type: 'REVEAL', now: 0, wall: 0, ...stampOf(match) });
  next = matchReducer(next, { type: ruling, now: 1, ...stampOf(next) });
  if (next.refill) {
    const cards = Array.from({ length: next.refill.missing }, () => card(`x${++extra}`));
    next = matchReducer(next, { type: 'ADD_WORDS', cards, ...stampOf(next) });
  }
  return next;
}

const position = ({ stage, scores, queues, attempt, settings, result }: Match) =>
  [stage, scores.red, scores.blue, queues.red.length, queues.blue.length, attempt.kind, attempt.owner, attempt.active,
    attempt.pair?.slot, attempt.pair?.first, settings.winningScore, result?.winner].join();

/** Every team that wins some continuation, found by trying all of them. */
const known = new Map<string, Set<Team>>();
function possibleWinners(match: Match): Set<Team> {
  if (match.stage === 'FINISHED') return new Set([match.result!.winner]);
  // A new tie-break pair starts level, so either team can still win it.
  if (match.attempt.kind === 'sudden' && match.attempt.pair!.slot === 0) return new Set<Team>(['red', 'blue']);
  const key = position(match);
  let winners = known.get(key);
  if (!winners) {
    winners = new Set(PLAYS.flatMap((ruling) => [...possibleWinners(play(match, ruling))]));
    known.set(key, winners);
  }
  return winners;
}

describe('deciding words', () => {
  test('agree with an exhaustive search of every small match', () => {
    const seen = new Set<string>();
    const shown = { win: 0, lose: 0, decided: 0, none: 0 };
    const visit = (match: Match) => {
      const key = position(match);
      if (match.stage === 'FINISHED' || (match.attempt.pair?.number ?? 0) > 2 || seen.has(key)) return;
      seen.add(key);

      const team = match.attempt.active;
      const rival = otherTeam(team);
      const now = possibleWinners(match);
      expect([canWin(match, 'red'), canWin(match, 'blue')], key).toEqual([now.has('red'), now.has('blue')]);

      const afterCorrect = possibleWinners(play(match, 'CORRECT'));
      const afterMiss = new Set([...possibleWinners(play(match, 'SKIP')), ...possibleWinners(play(match, 'FOUL'))]);
      let expected: ReturnType<typeof stakesOf> = null;
      if (now.size === 1) expected = { kind: 'decided', team: [...now][0]! };
      else if (!afterCorrect.has(rival)) expected = { kind: 'win', team };
      else if (!afterMiss.has(team)) expected = { kind: 'lose', team };
      expect(stakesOf(match), key).toEqual(expected);
      shown[expected?.kind ?? 'none']++;

      PLAYS.forEach((ruling) => visit(play(match, ruling)));
    };
    for (let wordsPerTeam = 1; wordsPerTeam <= 4; wordsPerTeam++) {
      for (let winningScore = 1; winningScore <= wordsPerTeam * 2; winningScore++) {
        visit(new Game({ wordsPerTeam, winningScore }).match);
      }
    }
    // Every kind came up often enough for the comparison to mean something.
    for (const count of Object.values(shown)) expect(count).toBeGreaterThan(50);
  });

  test('nothing shows at the start, or on level scores with words to spare', () => {
    expect(stakesOf(new Game().match)).toBeNull();
    expect(stakesOf(new Game().reveal().correct().reveal().correct().match)).toBeNull();
  });

  test('the leaders are told when one more word wins it', () => {
    // Red leads 1/0 with a word each left. A second point puts them out of Blue's reach.
    const game = new Game({ wordsPerTeam: 2, winningScore: 4 });
    game.reveal().correct().reveal().skip().reveal().skip();
    expect([game.score, game.pots, stakesOf(game.match)]).toEqual(['1/0', '1/1', { kind: 'win', team: 'red' }]);
    game.reveal();
    expect(stakesOf(game.match)).toEqual({ kind: 'win', team: 'red' });
    game.pause();
    expect(stakesOf(game.match)).toEqual({ kind: 'win', team: 'red' });
    game.resume().correct();
    expect(stakesOf(game.match)).toEqual({ kind: 'decided', team: 'red' });
  });

  test('the trailing team is told when a miss loses it, including at the target', () => {
    const lastWord = new Game({ wordsPerTeam: 1, winningScore: 2 }).reveal().correct();
    expect(stakesOf(lastWord.match)).toEqual({ kind: 'lose', team: 'blue' });
    const owedTurn = new Game({ winningScore: 1 }).reveal().correct();
    expect([owedTurn.pots, stakesOf(owedTurn.match)]).toEqual(['9/10', { kind: 'lose', team: 'blue' }]);
  });

  test('sudden death: the first word decides nothing, the reply does', () => {
    const tie = () => new Game({ wordsPerTeam: 1, winningScore: 2 }, 4).reveal().skip().reveal().skip().reveal().skip().reveal().skip();
    expect(stakesOf(tie().match)).toBeNull();
    expect(stakesOf(tie().reveal().correct().match)).toEqual({ kind: 'lose', team: 'blue' });
    expect(stakesOf(tie().reveal().skip().reveal().skip().match)).toEqual({ kind: 'win', team: 'blue' });
  });

  test('working it out leaves the match alone and is quick for the longest one', () => {
    const { match } = new Game({ wordsPerTeam: 50, winningScore: 100 });
    const before = JSON.stringify(match);
    const started = performance.now();
    for (let i = 0; i < 20; i++) stakesOf(match);
    expect((performance.now() - started) / 20).toBeLessThan(50);
    expect(JSON.stringify(match)).toBe(before);
  });
});
