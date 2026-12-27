// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { audio, heading, LIST, open, setVisibility, start, tap, tapNow, type, wait, wakeLock, words } from './ui';

const startButton = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Start' });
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
  expect(heading()).toBe('Blue / Normal turn');
});

test('U04 a refused wake lock shows a warning and play continues', async () => {
  wakeLock.allowed = false;
  await start(words(20));
  expect(screen.getByText(/screen may lock/)).toBeTruthy();
  await tap('Reveal');
  expect(heading()).toBe('Red / Normal turn');
});

test('the wake lock is held during a match and released at the end', async () => {
  await start(words(2), { 'Words per team': '1', 'Score to reach': '1' });
  expect(wakeLock.held).toBe(1);
  await tap('Reveal');
  await tap('Correct');
  for (const button of ['Reveal', 'Skip', 'Reveal', 'Skip']) await tap(button);
  await wait(0);
  expect(heading()).toBe('Red wins');
  expect(wakeLock.held).toBe(0);
});
