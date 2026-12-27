// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import { expect, test } from 'vitest';
import { audio, clock, heading, LIST, open, scores, setVisibility, shownWord, spoken, start, tap, tapNow, type, wait, words } from './ui';

const tiny = { 'Words per team': '1', 'Score to reach': '2' };
const hasSecret = (html: string) => html.includes('Zebra');

test('G01 the word is nowhere on the page until Reveal', async () => {
  await start(words(20));
  await wait(10);
  expect([heading(), clock()]).toEqual(['Team 1, Normal turn', '30.0']);
  expect(scores()).toEqual(['Team 1: 0 points, 10 words left', 'Team 2: 0 points, 10 words left']);
  expect(hasSecret(document.documentElement.outerHTML)).toBe(false);
  expect(audio.beeps).toBe(0);
  await tap('Reveal');
  expect(shownWord()).toMatch(/^Zebra/);
  expect(document.querySelector('.word')!.getAttribute('aria-hidden')).toBe('true');
  expect(hasSecret(spoken() + document.title + location.href)).toBe(false);
});

test('G02 a double tap never presses the button that replaces it', async () => {
  await start(words(20));
  await tap('Reveal');
  tapNow('Correct');
  expect(scores()[0]).toBe('Team 1: 0 points, 9 words left');
  await tap('Correct');
  expect(scores()).toEqual(['Team 1: 1 point, 9 words left', 'Team 2: 0 points, 10 words left']);
  tapNow('Reveal');
  expect(shownWord()).toBeNull();
  expect([heading(), clock()]).toEqual(['Team 2, Normal turn', '30.0']);
});

test('G03 time up sounds once, hides the word and waits for the other team', async () => {
  await start(words(20));
  await tap('Reveal');
  const word = shownWord();
  await wait(6);
  expect(clock()).toBe('24.0');
  await wait(24.1);
  expect([heading(), clock(), shownWord()]).toEqual(['Team 2, Steal', '15.0', null]);
  expect(screen.getByText('Time’s up. Same word.')).toBeTruthy();
  expect(spoken()).toContain('Team 2, Steal');
  await wait(60);
  expect(audio.beeps).toBe(3);
  await tap('Reveal');
  expect(shownWord()).toBe(word);
  await wait(15.1);
  expect([heading(), audio.beeps]).toEqual(['Team 2, Normal turn', 6]);
});

test('G07 a foul with no spare asks for one word, checks it, then continues', async () => {
  await start(['Zebra', 'Double Chance'], tiny);
  await tap('Reveal');
  await tap('Foul');
  expect(heading()).toBe('Add words');
  expect(screen.getByText(/One more word needed/)).toBeTruthy();
  type(LIST, 'zebra');
  await tap('Check and continue');
  expect(screen.getByText('Uses a word already in this match.')).toBeTruthy();
  type(LIST, 'Harvest');
  await tap('Check and continue');
  expect([heading(), clock(), shownWord()]).toEqual(['Team 2, Foul bonus', '15.0', null]);
  await tap('Reveal');
  expect(shownWord()).toBe('Harvest');
});

test('G09 and U05 game over, undo, rematch and new game', async () => {
  await start(words(2), { ...tiny, 'Score to reach': '1', 'Round time': '20' });
  await tap('Reveal');
  await tap('Correct');
  expect([heading(), scores()[0]]).toEqual(['Team 2, Normal turn', 'Team 1: 1 point, 0 words left']);
  await tap('Reveal');
  await tap('Foul');
  type(LIST, 'Harvest');
  await tap('Check and continue');
  await tap('Reveal');
  await tap('Skip');
  expect([heading(), screen.getByText('Reached 1 point').textContent]).toEqual(['Victory for Team 1', 'Reached 1 point']);

  await tap('Undo last result');
  await tap('Undo result');
  expect(screen.getByText('Paused')).toBeTruthy();
  await tap('Correct');
  await tap('Rematch');
  expect(heading()).toBe('Custom words');
  expect(screen.getByLabelText<HTMLTextAreaElement>(LIST).value).toBe('');
  type(LIST, 'Carpet\nHarvest');
  await tap('Check list');
  expect(screen.getByLabelText<HTMLInputElement>('Round time').value).toBe('20');
  await tap('Start');
  expect([heading(), ...scores()]).toEqual(['Team 1, Normal turn', 'Team 1: 0 points, 1 word left', 'Team 2: 0 points, 1 word left']);
  expect(screen.queryByText('Undo last result')).toBeNull();

  await tap('Reveal');
  await tap('Correct');
  for (const button of ['Reveal', 'Skip', 'Reveal', 'Skip']) await tap(button);
  await tap('New game');
  expect(screen.getByLabelText<HTMLInputElement>('Round time').value).toBe('30');
});

test('the word is shown once finished, right or wrong, but not before a steal', async () => {
  await start(words(2), { ...tiny, 'Score to reach': '1' });
  const played = () => document.querySelector('.played-word')?.textContent ?? null;
  await tap('Reveal');
  const first = shownWord();
  await tap('Skip');
  expect([heading(), played()]).toEqual(['Team 2, Steal', null]);
  expect(document.body.innerHTML).not.toContain(first);
  await tap('Reveal');
  await tap('Skip');
  expect([heading(), played()]).toEqual(['Team 2, Normal turn', `The word was ${first}`]);
  await tap('Reveal');
  const second = shownWord();
  expect(played()).toBeNull();
  await tap('Correct');
  expect([heading(), played()]).toEqual(['Victory for Team 2', `The word was ${second}`]);
});

test('a sudden death steal survives a reload', async () => {
  await start(words(4), tiny);
  for (const ruling of ['Skip', 'Skip', 'Skip', 'Skip', 'Foul']) {
    await tap('Reveal');
    await tap(ruling);
  }
  expect(heading()).toBe('Team 2, Steal / Pair 1');
  expect(screen.getByText('Foul. Same word.')).toBeTruthy();
  expect(document.querySelector('.played-word')).toBeNull();
  document.body.innerHTML = '';
  open();
  expect([heading(), clock()]).toEqual(['Team 2, Steal / Pair 1', '15.0']);
});

test('G12 undoing a timeout opens a silent review at zero', async () => {
  await start(words(20));
  await tap('Reveal');
  await wait(31);
  await tap('Undo last result');
  await tap('Undo result');
  expect(screen.getByText('Review at zero')).toBeTruthy();
  expect(clock()).toBe('0.0');
  expect(screen.queryByRole('button', { name: 'Resume' })).toBeNull();
  await tap('Keep timeout');
  expect([heading(), audio.beeps]).toEqual(['Team 2, Steal', 3]);
  await tap('Undo last result');
  await tap('Undo result');
  await tap('Correct');
  expect(scores()[0]).toBe('Team 1: 1 point, 9 words left');
});

test('U01 pause hides the word and keeps the time', async () => {
  await start(words(20));
  await tap('Reveal');
  const word = shownWord();
  await wait(17.6);
  tapNow('Pause');
  expect([shownWord(), clock()]).toEqual([null, '12.4']);
  await wait(120);
  await tap('Resume');
  expect(shownWord()).toBe(word);
  await wait(12);
  expect(shownWord()).toBe(word);
  await wait(1);
  expect(heading()).toBe('Team 2, Steal');
});

test('U02 leaving the page covers the word at once, and a reload stays covered', async () => {
  await start(words(20));
  await tap('Reveal');
  const word = shownWord();
  await wait(10);
  setVisibility('hidden');
  expect(shownWord()).toBeNull();
  await wait(300);
  setVisibility('visible');
  expect([clock(), audio.beeps]).toEqual(['20.0', 0]);

  document.body.innerHTML = '';
  open();
  expect([heading(), clock(), shownWord()]).toEqual(['Team 1, Normal turn', '20.0', null]);
  await tap('Resume');
  expect(shownWord()).toBe(word);
});

test('U02 a crash in the middle of a word comes back paused or timed out, silently', async () => {
  await start(words(20));
  await tap('Reveal');
  const live = sessionStorage.getItem('word-game')!;
  for (const [seconds, title, time] of [[10, 'Team 1, Normal turn', '20.0'], [60, 'Team 2, Steal', '15.0']] as const) {
    sessionStorage.setItem('word-game', live);
    const elapsed = JSON.parse(live).state.match.clock.wallExpiry - 30_000 + seconds * 1000;
    const { loadGame } = await import('../src/device/storage');
    const loaded = loadGame(elapsed);
    if (loaded.status !== 'ok') throw new Error('should load');
    const { attempt, outcome } = loaded.state.match!;
    expect((attempt.remainingMs / 1000).toFixed(1)).toBe(time);
    expect(title.startsWith(attempt.active === 'red' ? 'Team 1' : 'Team 2')).toBe(true);
    expect(outcome?.alarm ?? false).toBe(false);
  }
});

test('ending a game asks first, and cancelling keeps the cover', async () => {
  await start(words(20));
  await tap('End game');
  await tap('Keep playing');
  expect([heading(), shownWord()]).toEqual(['Team 1, Normal turn', null]);
  await tap('End game');
  await wait(0.5);
  within(screen.getByRole('dialog')).getByRole('button', { name: 'End game' }).click();
  await wait(0);
  expect(heading()).toBe('New game');
  expect(sessionStorage.getItem('word-game')).not.toContain('Zebra');
});

test('the deciding-word prompts name the team, stay up during play and never give the word away', async () => {
  await start(words(2), tiny);
  expect(screen.queryByText('Last chance!')).toBeNull();
  await tap('Reveal');
  await tap('Correct');
  expect(screen.getByText('Last chance!')).toBeTruthy();
  expect(screen.getByText('Team 2, miss this word and you lose.')).toBeTruthy();
  expect(spoken()).toContain('Last chance! Team 2, miss this word and you lose.');
  await tap('Reveal');
  expect(shownWord()).toMatch(/^Zebra/);
  expect(screen.getByText('Last chance!')).toBeTruthy();
  await tap('Pause');
  expect(screen.getByText('Last chance!')).toBeTruthy();
  await tap('Skip');
  expect([heading(), screen.queryByText('Last chance!'), screen.queryByText('Match point!')]).toEqual(['Team 1, Steal', null, null]);
  expect(screen.getByText('Team 1 can’t be caught now')).toBeTruthy();
});

test('the leaders see match point when the next word settles it', async () => {
  await start(words(4), { 'Words per team': '2', 'Score to reach': '4', 'Team 1 name': 'The Owls' });
  for (const ruling of ['Correct', 'Skip', 'Skip']) {
    expect(screen.queryByText('Match point!')).toBeNull();
    await tap('Reveal');
    await tap(ruling);
  }
  expect(screen.getByText('Match point!')).toBeTruthy();
  expect(screen.getByText('The Owls, get this word and you win.')).toBeTruthy();
  await tap('Reveal');
  await tap('Correct');
  expect(screen.getByText('The Owls can’t be caught now')).toBeTruthy();
});
