// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { audio, heading, LIST, open, scores, setVisibility, start, tap, tapNow, type, wait, wakeLock, words } from './ui';

const startButton = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Start' });
const name = (label: string) => screen.getByLabelText<HTMLInputElement>(label);
const listValue = () => screen.getByLabelText<HTMLTextAreaElement>(LIST).value;

test('Start stays disabled until the settings and the words are both ready', async () => {
  open();
  expect(startButton().disabled).toBe(true);
  type('Words per team', '2');
  expect(screen.getByText('Out of reach with 2 words each. Enter 1 to 4.')).toBeTruthy();
  expect(screen.getByLabelText<HTMLInputElement>('Score to reach').value).toBe('10');
  type('Score to reach', '4');
  type('Round time', '45');
  expect(screen.getByText('Steals and bonuses last 22.5 seconds.')).toBeTruthy();
  expect(startButton().disabled).toBe(true);

  await tap('Enter words');
  type(LIST, 'Defying\nSecond Chance\nDouble Chance\nHarvest');
  expect(screen.getByText(/3 valid/)).toBeTruthy();
  await tap('Check list');
  expect(screen.getByText('Line 3 needs changing')).toBeTruthy();
  expect(screen.getByText('Shares a word with line 2.')).toBeTruthy();
  await tap('Remove line 3');
  expect(listValue()).toBe('Defying\nSecond Chance\nHarvest');
  await tap('Check list');
  expect(screen.getByText('1 more word needed')).toBeTruthy();
  type(LIST, `${listValue()}\nCarpet\nMountain`);
  await tap('Check list');

  expect(heading()).toBe('New game');
  expect(screen.getByText('5 ready / 1 spare')).toBeTruthy();
  expect(startButton().disabled).toBe(false);
  type('Words per team', '3');
  expect(screen.getByText('5 ready / 1 more needed')).toBeTruthy();
  expect(startButton().disabled).toBe(true);
});

test('the list is covered after leaving the page and after a reload', async () => {
  const page = open();
  await tap('Enter words');
  type(LIST, 'Carpet\nHarvest');
  setVisibility('hidden');
  expect(document.body.innerHTML).not.toContain('Carpet');
  setVisibility('visible');
  expect(screen.getByText('List hidden')).toBeTruthy();
  await tap('Show list');
  expect(listValue()).toBe('Carpet\nHarvest');

  page.unmount();
  open();
  expect(document.body.innerHTML).not.toContain('Carpet');
  await tap('Show list');
  expect(listValue()).toBe('Carpet\nHarvest');
});

test('Test sound plays the alarm, or explains when it cannot', async () => {
  open();
  await tap('Test sound');
  expect(audio.beeps).toBe(3);
  audio.allowed = false;
  await tap('Test sound');
  expect(audio.beeps).toBe(3);
  expect(screen.getByText(/No sound here/)).toBeTruthy();
});

test('a saved game that makes no sense can be cleared', async () => {
  for (const bad of ['not json', '{"schema":99}', '{"schema":1,"state":{"match":{}}}', 'null']) {
    sessionStorage.setItem('word-game', bad);
    const page = open();
    expect(heading()).toBe('Saved game can’t be opened');
    tapNow('Clear and start again');
    expect(heading()).toBe('New game');
    page.unmount();
  }
});

test('without storage the game warns and still plays', async () => {
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('blocked');
  });
  await start(words(2), { 'Words per team': '1', 'Score to reach': '2' });
  expect(screen.getByText(/can’t save the game/)).toBeTruthy();
  await tap('Reveal');
  await tap('Correct');
  expect(heading()).toBe('Team 2, Normal turn');
});

test('U04 a refused wake lock shows a warning and play continues', async () => {
  wakeLock.allowed = false;
  await start(words(20));
  expect(screen.getByText(/screen may lock/)).toBeTruthy();
  await tap('Reveal');
  expect(heading()).toBe('Team 1, Normal turn');
});

test('the wake lock is held during a match and released at the end', async () => {
  await start(words(2), { 'Words per team': '1', 'Score to reach': '1' });
  expect(wakeLock.held).toBe(1);
  await tap('Reveal');
  await tap('Correct');
  for (const button of ['Reveal', 'Skip', 'Reveal', 'Skip']) await tap(button);
  await wait(0);
  expect(heading()).toBe('Victory for Team 1');
  expect(wakeLock.held).toBe(0);
});

test('team names are used everywhere, kept for a rematch and cleared for a new game', async () => {
  await start(words(2), { 'Words per team': '1', 'Score to reach': '1', 'Team 1 name': '  The   Owls ', 'Team 2 name': 'Foxes' });
  expect([heading(), ...scores()]).toEqual(['The Owls, Normal turn', 'The Owls: 0 points, 1 word left', 'Foxes: 0 points, 1 word left']);
  for (const button of ['Reveal', 'Correct']) await tap(button);
  expect(screen.getByText('Point to The Owls!')).toBeTruthy();
  for (const button of ['Reveal', 'Skip', 'Reveal', 'Skip']) await tap(button);
  expect(heading()).toBe('Victory for The Owls');
  expect(document.body.textContent).not.toMatch(/Team [12]|\bRed\b|\bBlue\b/);

  await tap('Rematch');
  type(LIST, 'Carpet\nHarvest');
  await tap('Check list');
  expect(name('Team 2 name').value).toBe('Foxes');
  await tap('Start');
  expect(heading()).toBe('The Owls, Normal turn');
  for (const button of ['Reveal', 'Correct', 'Reveal', 'Skip', 'Reveal', 'Skip', 'New game']) await tap(button);
  expect([name('Team 1 name').value, name('Team 2 name').value]).toEqual(['', '']);
});

test('one name can be left blank, but the two teams can’t share one', async () => {
  await start(words(20), { 'Team 2 name': 'Foxes' });
  expect(scores().map((score) => score.split(':')[0])).toEqual(['Team 1', 'Foxes']);
  document.body.innerHTML = '';
  sessionStorage.clear();
  open();
  for (const [red, blue] of [['Foxes', 'foxes '], ['team 2', ''], ['', 'Team 1']] as const) {
    type('Team 1 name', red);
    type('Team 2 name', blue);
    expect(screen.getByText('Both teams have this name.')).toBeTruthy();
    expect(screen.getByText('Fix the highlighted settings to start')).toBeTruthy();
  }
  type('Team 1 name', 'Owls');
  expect(screen.queryByText('Both teams have this name.')).toBeNull();
});

test('the plus and minus buttons stay within the limits and keep to whole steps', async () => {
  open();
  await tap('More: Words per team');
  expect(name('Words per team').value).toBe('11');
  await tap('Less: Round time');
  expect(name('Round time').value).toBe('25');
  type('Round time', '32');
  await tap('More: Round time');
  expect(name('Round time').value).toBe('35');
  type('Round time', '10');
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Less: Round time' }).disabled).toBe(true);
  type('Words per team', '1');
  type('Score to reach', '2');
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'More: Score to reach' }).disabled).toBe(true);
});

test('a game saved before teams had names carries on as Team 1 and Team 2', async () => {
  await start(words(20));
  const saved = JSON.parse(sessionStorage.getItem('word-game')!);
  delete saved.state.match.settings.names;
  delete saved.state.settings.redName;
  delete saved.state.settings.blueName;
  sessionStorage.setItem('word-game', JSON.stringify(saved));
  document.body.innerHTML = '';
  open();
  expect(heading()).toBe('Team 1, Normal turn');
});
