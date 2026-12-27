import { expect, test } from 'vitest';
import { Game } from './helpers';

/** The worked match in spec section 11, with steals added to its sudden death: three words each, 30 seconds, first to five. */
test('the worked match plays out as written, plus sudden death steals', () => {
  const game = new Game({ wordsPerTeam: 3, winningScore: 5 });
  const line = () => [game.score, game.pots, game.turn];
  expect(line()).toEqual(['0/0', '3/3', 'READY red normal']);

  game.reveal().skip().reveal().correct();
  expect(line()).toEqual(['0/1', '2/3', 'READY blue normal']);

  game.reveal();
  expect(game.pots).toBe('2/2');
  game.foul();
  expect(game.pots).toBe('2/1');
  game.reveal().correct();
  expect(line()).toEqual(['1/1', '2/1', 'READY red normal']);

  game.reveal().expire().reveal().foul();
  expect(line()).toEqual(['1/1', '1/1', 'READY blue normal']);

  game.reveal().foul();
  expect(game.match.refill).toEqual({ reason: 'bonus', missing: 1 });
  game.add('x1').reveal().skip();
  expect(line()).toEqual(['1/1', '1/0', 'READY red normal']);

  game.reveal().skip();
  expect(line()).toEqual(['1/1', '0/0', 'READY blue steal']);
  game.reveal().skip();
  expect(line()).toEqual(['1/1', '0/0', 'REFILL red sudden']);
  expect(game.match.refill).toEqual({ reason: 'sudden', missing: 2 });

  game.add('x2', 'x3').reveal().correct();
  expect(game.score).toBe('2/1');
  game.reveal().correct();
  expect(line()).toEqual(['2/2', '0/0', 'REFILL blue sudden']);

  game.add('x4', 'x5').reveal().skip();
  expect(line()).toEqual(['2/2', '0/0', 'READY red steal']);
  game.reveal().skip();
  expect(line()).toEqual(['2/2', '0/0', 'READY red sudden']);
  game.reveal().correct();
  expect(game.score).toBe('3/2');
  expect(game.match.result).toEqual({ winner: 'red', reason: 'sudden' });
  expect(game.match.attempt.pair!.number).toBe(2);
});

test('with a target of one, the first steal still leaves Blue its own turn', () => {
  const game = new Game({ wordsPerTeam: 3, winningScore: 1 }).reveal().skip().reveal().correct();
  expect([game.turn, game.score, game.pots]).toEqual(['READY blue normal', '0/1', '2/3']);
  game.reveal().foul().reveal().skip();
  expect([game.match.stage, game.score]).toEqual(['FINISHED', '0/1']);
});

test('one spare left means only one more word is requested', () => {
  const game = new Game({ wordsPerTeam: 1, winningScore: 2 }, 1).reveal().skip().reveal().skip().reveal().skip().reveal().skip();
  expect(game.match.refill).toEqual({ reason: 'sudden', missing: 1 });
  game.add('x1');
  expect(game.match.attempt.pair!.cardIds).toEqual(['s1', 'x1']);
});

/** Plays many random matches and checks what must always hold. */
test('random matches never lose, repeat or recycle a word', () => {
  let seed = 7;
  const random = (limit: number) => {
    seed = (seed * 48271) % 2147483647;
    return seed % limit;
  };
  for (let round = 0; round < 400; round++) {
    const wordsPerTeam = 1 + random(4);
    const game = new Game({ wordsPerTeam, winningScore: 1 + random(wordsPerTeam * 2) }, random(3));
    let added = 0;
    for (let step = 0; step < 400 && game.match.stage !== 'FINISHED'; step++) {
      const { stage, undo } = game.match;
      if (undo && stage !== 'REVIEW_ZERO' && random(6) === 0) game.undo();
      else if (stage === 'READY') game.reveal();
      else if (stage === 'REFILL') game.add(...Array.from({ length: game.match.refill!.missing + random(2) }, () => `x${++added}`));
      else if (stage === 'REVIEW_ZERO') [() => game.correct(), () => game.foul(), () => game.keepTimeout()][random(3)]!();
      else [() => game.correct(), () => game.skip(), () => game.foul(), () => (stage === 'LIVE' ? game.expire() : game.resume())][random(4)]!();

      const { queues, reserve, attempt, cards } = game.match;
      const waiting = [...queues.red, ...queues.blue, ...reserve];
      expect(new Set(waiting).size).toBe(waiting.length);
      if (game.match.stage === 'READY' && attempt.kind === 'steal') expect(game.match.outcome?.playedCardId).toBeNull();
      if (attempt.cardId) expect(waiting).not.toContain(attempt.cardId);
      expect(waiting.every((id) => id in cards)).toBe(true);
    }
    expect(game.match.stage).toBe('FINISHED');
  }
});
