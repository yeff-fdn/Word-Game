import { describe, expect, test } from 'vitest';
import { matchReducer, recoverMatch, stampOf } from '../src/game/match';
import { Game } from './helpers';

describe('match acceptance tests (spec section 19)', () => {
  test('G01 a default game waits for Reveal', () => {
    const game = new Game();
    expect([game.turn, game.score, game.pots, game.cardId]).toEqual(['READY red normal', '0/0', '10/10', null]);
    expect(game.match.clock).toBeNull();
    const before = game.match;
    game.wait(10).send({ type: 'EXPIRE', now: game.now });
    expect(game.match).toBe(before);
  });

  test('G02 repeated taps from one screen count once', () => {
    const game = new Game();
    const reveal = { type: 'REVEAL', now: game.now, wall: 0, ...stampOf(game.match) } as const;
    game.match = matchReducer(matchReducer(game.match, reveal), reveal);
    expect(game.pots).toBe('9/10');
    const correct = { type: 'CORRECT', now: game.now, ...stampOf(game.match) } as const;
    game.match = matchReducer(matchReducer(game.match, correct), correct);
    expect([game.turn, game.score, game.pots]).toEqual(['READY blue normal', '1/0', '9/10']);
    expect(game.match.attempt.remainingMs).toBe(30_000);
  });

  test('G03 time running out offers the same word as a 15 second steal', () => {
    const game = new Game().reveal();
    const word = game.cardId;
    game.expire();
    expect(game.turn).toBe('READY blue steal');
    expect(game.match.outcome).toMatchObject({ type: 'timeout', alarm: true });
    game.wait(500).reveal();
    expect(game.cardId).toBe(word);
    expect(game.match.clock!.deadline - game.now).toBe(15_000);
    expect(game.pots).toBe('9/10');
  });

  test('G04 a skip gives the full half time, then the stealing team its own turn', () => {
    const game = new Game({ roundSeconds: 45 }).reveal().wait(2).skip();
    expect(game.match.attempt.remainingMs).toBe(22_500);
    game.reveal().correct();
    expect([game.turn, game.score, game.pots]).toEqual(['READY blue normal', '0/1', '9/10']);
    expect(game.match.attempt.remainingMs).toBe(45_000);
  });

  test('G05 a foul costs a second word, played by the other team', () => {
    const game = new Game().reveal().foul();
    expect([game.turn, game.pots, game.cardId]).toEqual(['READY blue bonus', '8/10', 'r2']);
    expect(game.match.attempt.remainingMs).toBe(15_000);
    game.reveal().skip();
    expect([game.turn, game.score, game.pots]).toEqual(['READY blue normal', '0/0', '8/10']);
  });

  test('G06 a foul in a steal or bonus has no further penalty', () => {
    const steal = new Game().reveal().skip().reveal().foul();
    expect([steal.turn, steal.score, steal.pots]).toEqual(['READY blue normal', '0/0', '9/10']);
    const bonus = new Game().reveal().foul().reveal().foul();
    expect([bonus.turn, bonus.score, bonus.pots]).toEqual(['READY blue normal', '0/0', '8/10']);
  });

  test('G07 a foul with no replacement waits for a refill', () => {
    const game = new Game({ wordsPerTeam: 1, winningScore: 2 }).reveal().foul();
    expect([game.turn, game.pots]).toEqual(['REFILL blue bonus', '0/1']);
    expect(game.match.refill).toEqual({ reason: 'bonus', missing: 1 });
    game.reveal();
    expect(game.match.stage).toBe('REFILL');
    game.add('x1', 'x2');
    expect([game.turn, game.cardId, game.pots]).toEqual(['READY blue bonus', 'x1', '0/1']);
    expect(game.match.reserve).toEqual(['x2']);
  });

  test('G08 the last steal is played before scores are compared', () => {
    const game = new Game({ wordsPerTeam: 1, winningScore: 2 }).reveal().correct().reveal().expire();
    expect([game.turn, game.pots]).toEqual(['READY red steal', '0/0']);
    game.reveal().correct();
    expect(game.score).toBe('2/0');

    const emptySideWins = new Game({ wordsPerTeam: 1, winningScore: 2 });
    emptySideWins.reveal().skip().reveal().skip().reveal().expire().reveal().correct();
    expect([emptySideWins.turn.split(' ')[0], emptySideWins.score]).toEqual(['FINISHED', '1/0']);
    expect(emptySideWins.match.result).toEqual({ winner: 'red', reason: 'pots' });
  });

  test('G09 reaching the target wins at once on a turn, steal or bonus', () => {
    const target = { winningScore: 1 };
    const games = [
      new Game(target).reveal().correct(),
      new Game(target).reveal().skip().reveal().correct(),
      new Game(target).reveal().foul().reveal().correct(),
    ];
    expect(games.map((game) => game.match.result)).toEqual([
      { winner: 'red', reason: 'target' },
      { winner: 'blue', reason: 'target' },
      { winner: 'blue', reason: 'target' },
    ]);
    for (const game of games) {
      expect(game.reveal().match.stage).toBe('FINISHED');
      expect(game.undo().match.stage).toBe('PAUSED');
    }
  });

  test('G10 sudden death ignores the target and compares after both attempts', () => {
    const game = new Game({ wordsPerTeam: 1, winningScore: 1 }, 4);
    game.reveal().skip().reveal().skip().reveal().skip().reveal().skip();
    expect(game.turn).toBe('READY red sudden');
    expect(game.match.attempt.remainingMs).toBe(30_000);
    game.reveal().correct();
    expect([game.turn, game.score]).toEqual(['READY blue sudden', '1/0']);
    game.reveal().correct();
    expect([game.turn, game.score, game.match.attempt.pair!.number]).toEqual(['READY blue sudden', '1/1', 2]);
    game.reveal().foul();
    expect([game.turn, game.score]).toEqual(['READY red sudden', '1/1']);
    game.reveal().correct();
    expect(game.match.result).toEqual({ winner: 'red', reason: 'sudden' });
  });

  test('G11 undoing a foul returns the second word and the original word', () => {
    const game = new Game().reveal().wait(4).foul().undo();
    expect([game.turn, game.cardId, game.pots]).toEqual(['PAUSED red normal', 'r1', '9/10']);
    expect(game.match.queues.red[0]).toBe('r2');
    game.wait(60).resume();
    expect([game.cardId, game.pots]).toEqual(['r1', '9/10']);
    expect(game.match.clock!.deadline - game.now).toBe(26_000);
  });

  test('G12 undoing a timeout allows a late Correct without extra time', () => {
    const game = new Game().reveal().expire().undo();
    expect(game.turn).toBe('REVIEW_ZERO red normal');
    expect(game.resume().match.stage).toBe('REVIEW_ZERO');
    game.correct();
    expect([game.turn, game.score, game.pots]).toEqual(['READY blue normal', '1/0', '9/10']);
  });
});

describe('clock and corrections', () => {
  test('timeout beats any tap at or after zero, and sounds once', () => {
    for (const late of [30, 31]) {
      const game = new Game().reveal().wait(late).correct();
      expect([game.turn, game.score]).toEqual(['READY blue steal', '0/0']);
      expect(game.match.outcome).toMatchObject({ type: 'timeout', alarm: true });
    }
    expect(new Game().reveal().wait(29.999).correct().score).toBe('1/0');
  });

  test('an early or stale expiry does nothing', () => {
    const game = new Game().reveal();
    const stale = { type: 'EXPIRE', now: game.now + 30_000, ...stampOf(game.match) } as const;
    game.wait(5).send({ type: 'EXPIRE', now: game.now });
    expect(game.match.stage).toBe('LIVE');
    game.correct().reveal();
    const live = game.match;
    expect(matchReducer(live, stale)).toBe(live);
  });

  test('U03 a late tap or timer from an earlier attempt cannot touch a new one', () => {
    const game = new Game().reveal();
    const old = stampOf(game.match);
    game.expire().reveal();
    const live = game.match;
    expect(game.turn).toBe('LIVE blue steal');
    for (const type of ['CORRECT', 'FOUL', 'SKIP', 'PAUSE'] as const) {
      expect(matchReducer(live, { type, now: game.now, ...old })).toBe(live);
    }
    expect(matchReducer(live, { type: 'EXPIRE', now: game.now + 60_000, ...old })).toBe(live);
  });

  test('keeping a timeout restores the steal with no second alarm', () => {
    const game = new Game().reveal().expire().undo().keepTimeout();
    expect(game.turn).toBe('READY blue steal');
    expect(game.match.outcome).toMatchObject({ type: 'timeout', alarm: false });
  });

  test('a timeout reviewed as a foul takes the penalty word', () => {
    const game = new Game().reveal().expire().undo().foul();
    expect([game.turn, game.pots]).toEqual(['READY blue bonus', '8/10']);
  });

  test('U01 pause keeps the exact time left', () => {
    const game = new Game().reveal().wait(17.6).pause();
    expect([game.turn, game.match.attempt.remainingMs, game.match.clock]).toEqual(['PAUSED red normal', 12_400, null]);
    game.wait(300).resume();
    expect(game.match.clock!.deadline - game.now).toBe(12_400);
    expect(game.pots).toBe('9/10');
  });

  test('rulings can be made while paused', () => {
    expect(new Game().reveal().pause().correct().score).toBe('1/0');
    expect(new Game().reveal().pause().skip().turn).toBe('READY blue steal');
    expect(new Game().reveal().pause().foul().turn).toBe('READY blue bonus');
  });

  test('only the last ruling can be undone, and Reveal ends the chance', () => {
    const game = new Game().reveal().correct();
    const revision = game.match.revision;
    game.undo();
    expect([game.turn, game.score]).toEqual(['PAUSED red normal', '0/0']);
    expect(game.match.revision).toBeGreaterThan(revision);
    expect(game.match.undo).toBeNull();
    const next = new Game().reveal().correct().reveal();
    expect(next.match.undo).toBeNull();
  });

  test('undo after a refill keeps the added words at the back of the spares', () => {
    const game = new Game({ wordsPerTeam: 1, winningScore: 2 }).reveal().foul().add('x1', 'x2').undo();
    expect([game.turn, game.cardId]).toEqual(['PAUSED red normal', 'r1']);
    expect(game.match.reserve).toEqual(['x1', 'x2']);
    expect(Object.keys(game.match.cards)).toEqual(['r1', 'b1', 'x1', 'x2']);
    game.foul();
    expect([game.turn, game.cardId]).toEqual(['READY blue bonus', 'x1']);
  });

  test('undo works from the refill screen itself', () => {
    const game = new Game({ wordsPerTeam: 1, winningScore: 2 }).reveal().foul().undo();
    expect([game.turn, game.match.refill]).toEqual(['PAUSED red normal', null]);
  });
});

describe('reload recovery', () => {
  test('a live word comes back paused, with elapsed time taken off', () => {
    const game = new Game().reveal();
    const recovered = recoverMatch(game.match, game.now + 5_000_000 + 10_000);
    expect([recovered.stage, recovered.attempt.remainingMs, recovered.clock]).toEqual(['PAUSED', 20_000, null]);
  });

  test('a clock that moved backwards never adds time', () => {
    const recovered = recoverMatch(new Game().reveal().match, 0);
    expect(recovered.attempt.remainingMs).toBe(30_000);
  });

  test('a word that ran out while away times out once, silently', () => {
    const game = new Game().reveal();
    game.match = recoverMatch(game.match, game.now + 9_000_000);
    expect(game.turn).toBe('READY blue steal');
    expect(game.match.outcome).toMatchObject({ type: 'timeout', alarm: false });
    expect(game.undo().match.stage).toBe('REVIEW_ZERO');
  });

  test('covered screens come back unchanged', () => {
    const { match } = new Game().reveal().skip();
    expect(recoverMatch(match, 0)).toBe(match);
  });
});
