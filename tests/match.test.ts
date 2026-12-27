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

  test('G09 the target only decides the match once both teams have had their turn', () => {
    const target = { winningScore: 1 };
    const red = { winner: 'red', reason: 'target' };
    const blue = { winner: 'blue', reason: 'target' };

    const turn = new Game(target).reveal().correct();
    expect([turn.turn, turn.score]).toEqual(['READY blue normal', '1/0']);
    turn.reveal().skip();
    expect(turn.turn).toBe('READY red steal');
    expect(turn.reveal().skip().match.result).toEqual(red);

    const steal = new Game(target).reveal().skip().reveal().correct();
    expect([steal.turn, steal.score]).toEqual(['READY blue normal', '0/1']);
    expect(steal.reveal().correct().match.result).toEqual(blue);

    const bonus = new Game(target).reveal().foul().reveal().correct();
    expect([bonus.turn, bonus.score]).toEqual(['READY blue normal', '0/1']);
    expect(bonus.reveal().correct().match.result).toEqual(blue);

    for (const game of [turn, steal, bonus]) {
      expect(game.reveal().match.stage).toBe('FINISHED');
      expect(game.undo().match.stage).toBe('PAUSED');
    }
  });

  test('level at the target plays on by whole rounds until one team leads', () => {
    const game = new Game({ winningScore: 1 }).reveal().correct().reveal().correct();
    expect([game.turn, game.score]).toEqual(['READY red normal', '1/1']);
    game.reveal().correct();
    expect([game.turn, game.score]).toEqual(['READY blue normal', '2/1']);
    game.reveal().skip().reveal().skip();
    expect(game.match.result).toEqual({ winner: 'red', reason: 'target' });
  });

  test('level at the target with empty pots goes to sudden death', () => {
    const game = new Game({ wordsPerTeam: 1, winningScore: 1 }, 2).reveal().correct().reveal().correct();
    expect([game.turn, game.score]).toEqual(['READY red sudden', '1/1']);
  });

  test('a team that fouled its last word away has no turn to wait for', () => {
    const game = new Game({ wordsPerTeam: 2, winningScore: 2 });
    game.reveal().correct().reveal().foul().reveal().skip();
    expect([game.turn, game.pots]).toEqual(['READY red normal', '1/0']);
    expect(game.reveal().correct().match.result).toEqual({ winner: 'red', reason: 'target' });
  });

  test('G10 sudden death ignores the target and compares after both words', () => {
    const game = new Game({ wordsPerTeam: 1, winningScore: 1 }, 4);
    game.reveal().skip().reveal().skip().reveal().skip().reveal().skip();
    expect(game.turn).toBe('READY red sudden');
    expect(game.match.attempt.remainingMs).toBe(30_000);
    game.reveal().correct();
    expect([game.turn, game.score]).toEqual(['READY blue sudden', '1/0']);
    game.reveal().correct();
    expect([game.turn, game.score, game.match.attempt.pair!.number]).toEqual(['READY blue sudden', '1/1', 2]);
    game.reveal().skip().reveal().skip();
    expect([game.turn, game.score]).toEqual(['READY red sudden', '1/1']);
    game.reveal().correct();
    expect(game.match.result).toEqual({ winner: 'red', reason: 'sudden' });
  });

  test('a missed sudden death word can be stolen, by either team', () => {
    const game = new Game({ wordsPerTeam: 1, winningScore: 2 }, 4);
    game.reveal().skip().reveal().skip().reveal().skip().reveal().skip();
    const first = game.reveal().cardId;
    game.expire();
    expect([game.turn, game.cardId, game.match.attempt.remainingMs]).toEqual(['READY blue steal', first, 15_000]);
    game.reveal().correct();
    expect([game.turn, game.score, game.match.attempt.pair!.slot]).toEqual(['READY blue sudden', '0/1', 1]);
    game.reveal().skip();
    expect(game.turn).toBe('READY red steal');
    game.reveal().correct();
    expect([game.turn, game.score, game.match.attempt.pair!.number]).toEqual(['READY blue sudden', '1/1', 2]);

    game.reveal().skip().reveal().correct();
    expect([game.turn, game.score]).toEqual(['READY red sudden', '2/1']);
    game.reveal().skip().reveal().skip();
    expect(game.match.result).toEqual({ winner: 'red', reason: 'sudden' });
    expect(game.undo().turn).toBe('PAUSED blue steal');
  });

  test('a sudden death foul offers the same word as a steal, and a foul in that steal ends it', () => {
    const game = new Game({ wordsPerTeam: 1, winningScore: 2 }, 2);
    game.reveal().skip().reveal().skip().reveal().skip().reveal().skip();
    const word = game.reveal().cardId;
    game.foul();
    expect([game.turn, game.cardId, game.match.attempt.remainingMs]).toEqual(['READY blue steal', word, 15_000]);
    expect(game.match.outcome!.playedCardId).toBeNull();
    game.reveal().foul();
    expect([game.turn, game.score, game.match.outcome!.playedCardId]).toEqual(['READY blue sudden', '0/0', word]);
    game.reveal().foul().reveal().correct();
    expect([game.score, game.match.result]).toEqual(['1/0', { winner: 'red', reason: 'sudden' }]);
  });

  test('the word is given out once finished, but never while it can be stolen', () => {
    const played = (game: Game) => game.match.outcome!.playedCardId;
    expect(played(new Game().reveal().correct())).toBe('r1');
    expect(played(new Game().reveal().foul())).toBe('r1');
    expect(played(new Game().reveal().foul().reveal().skip())).toBe('r2');
    for (const missed of [new Game().reveal().skip(), new Game().reveal().expire()]) {
      expect(played(missed)).toBeNull();
      expect(played(missed.reveal().skip())).toBe('r1');
    }
    const tie = new Game({ wordsPerTeam: 1, winningScore: 2 }, 2);
    tie.reveal().skip().reveal().skip().reveal().skip().reveal().skip().reveal().skip();
    expect(played(tie)).toBeNull();
    expect(played(tie.reveal().skip())).toBe('s1');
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
