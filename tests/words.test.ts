import { describe, expect, test } from 'vitest';
import { dealWords, secureRandomInt, shuffle } from '../src/game/deal';
import { checkSettings, DEFAULT_SETTINGS } from '../src/game/settings';
import { checkWords, cleanText, removeLine } from '../src/game/words';
import { card } from './helpers';

const problems = (list: string) => checkWords(list).issues.map(({ line, code }) => `${line} ${code}`);

describe('checking a list', () => {
  test('D03 blanks are ignored and bad lines are named', () => {
    const { entries, issues } = checkWords('  Carpet \n\n double   CHANCE\nOne two three\ncarpet\n');
    expect(entries.map(({ line, text }) => [line, text])).toEqual([[1, 'Carpet'], [3, 'double CHANCE']]);
    expect(issues).toEqual([
      { code: 'too_many_words', line: 4, message: 'Use one word or a two-word phrase.' },
      { code: 'conflict', line: 5, conflictsWithLine: 1, message: 'Same as line 1.' },
    ]);
  });

  test('D02 phrases that share a word clash in either order', () => {
    expect(problems('Double Chance\nSecond Chance\nDouble Act\nSecond Hand')).toEqual(['2 conflict', '3 conflict']);
    expect(problems('Second Chance\nDouble Chance\nChance')).toEqual(['2 conflict', '3 conflict']);
  });

  test('apostrophes, hyphens and accents are understood', () => {
    expect(cleanText('  Rock\u2011n\u2019roll\u200B ')).toBe("Rock-n'roll");
    expect(problems("Don\u2019t\nDon't")).toEqual(['2 conflict']);
    expect(problems('Café\nCafe\u0301')).toEqual(['2 conflict']);
    expect(problems("Mother-in-law\nO'clock")).toEqual([]);
  });

  test('numbers, symbols and stray punctuation are rejected', () => {
    expect(problems("7 Up\nR2D2\n-dash\ndash-\nwow!\nit--is")).toHaveLength(6);
  });

  test('entries stop at 60 characters', () => {
    expect(problems('a'.repeat(60))).toEqual([]);
    expect(problems('a'.repeat(61))).toEqual(['1 too_long']);
  });

  test('a refill cannot reuse a word, and the message does not reveal it', () => {
    const used = [{ ...card('c1'), text: 'Double Chance', families: ['double', 'chance'] }];
    const { issues } = checkWords('Last Chance', used);
    expect(issues[0]!.code).toBe('already_used');
    expect(issues[0]!.message.toLowerCase()).not.toMatch(/double|chance/);
  });

  test('Windows line endings and removing a line both work', () => {
    expect(checkWords('One\r\nTwo\r\nThree').entries).toHaveLength(3);
    expect(removeLine('One\nTwo\nThree', 2)).toBe('One\nThree');
  });
});

describe('dealing', () => {
  const words = Array.from({ length: 23 }, (_, i) => String.fromCharCode(97 + i).repeat(3));

  test('23 words become 10, 10 and 3 spares, each used once', () => {
    const { red, blue, reserve } = dealWords(checkWords(words.join('\n')).entries, 10);
    expect([red.length, blue.length, reserve.length]).toEqual([10, 10, 3]);
    const cards = [...red, ...blue, ...reserve];
    expect(cards.map(({ text }) => text).sort()).toEqual(words);
    expect(new Set(cards.map(({ id }) => id)).size).toBe(23);
  });

  test('typing order does not favour a position', () => {
    const rounds = 6000;
    const counts = [0, 0, 0, 0];
    for (let i = 0; i < rounds; i++) counts[shuffle(['w', 'x', 'y', 'z'], secureRandomInt).indexOf('w')]!++;
    // Expected 1,500 each. Five standard deviations is about 168.
    for (const count of counts) expect(Math.abs(count - rounds / 4)).toBeLessThan(170);
  });

  test('too few words cannot be dealt', () => {
    expect(() => dealWords(checkWords('One\nTwo\nThree').entries, 2)).toThrow();
  });
});

describe('settings', () => {
  test('the defaults are valid', () => {
    expect(checkSettings(DEFAULT_SETTINGS).settings).toEqual({
      roundSeconds: 30,
      wordsPerTeam: 10,
      winningScore: 10,
      names: { red: 'Team 1', blue: 'Team 2' },
    });
  });

  test('limits are enforced and bad values are explained', () => {
    const errors = (patch: object) => Object.keys(checkSettings({ ...DEFAULT_SETTINGS, ...patch }).errors);
    expect(errors({ roundSeconds: '9' })).toEqual(['roundSeconds']);
    expect(errors({ roundSeconds: '121' })).toEqual(['roundSeconds']);
    expect(errors({ roundSeconds: '22.5' })).toEqual(['roundSeconds']);
    expect(errors({ wordsPerTeam: '0' })).toEqual(['wordsPerTeam']);
    expect(errors({ wordsPerTeam: '51' })).toEqual(['wordsPerTeam']);
    expect(errors({ winningScore: '' })).toEqual(['winningScore']);
    expect(errors({ winningScore: '20' })).toEqual([]);
    expect(errors({ winningScore: '21' })).toEqual(['winningScore']);
  });

  test('team names are tidied, and blanks fall back to Team 1 and Team 2', () => {
    const names = (redName: string, blueName: string) => checkSettings({ ...DEFAULT_SETTINGS, redName, blueName }).names;
    expect(names('  The   Owls ', '   ')).toEqual({ red: 'The Owls', blue: 'Team 2' });
    expect(names('', 'A name far too long to fit')).toEqual({ red: 'Team 1', blue: 'A name far too l' });
    expect(checkSettings({ ...DEFAULT_SETTINGS, redName: 'Owls', blueName: ' OWLS' }).settings).toBeNull();
  });

  test('shrinking the pots flags a target that is now out of reach', () => {
    expect(checkSettings({ ...DEFAULT_SETTINGS, wordsPerTeam: '3' }).errors.winningScore).toBe(
      'Out of reach with 3 words each. Enter 1 to 6.',
    );
  });
});
