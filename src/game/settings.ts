import type { Settings, Team } from './types';

/** Settings as typed, so an invalid entry stays visible for the referee to fix. */
export interface SettingsDraft {
  roundSeconds: string;
  wordsPerTeam: string;
  winningScore: string;
  redName: string;
  blueName: string;
}

export const DEFAULT_NAMES: Record<Team, string> = { red: 'Team 1', blue: 'Team 2' };
export const MAX_NAME_LENGTH = 16;

export const LIMITS = {
  roundSeconds: { min: 10, max: 120 },
  wordsPerTeam: { min: 1, max: 50 },
};

export const DEFAULT_SETTINGS: SettingsDraft = {
  roundSeconds: '30',
  wordsPerTeam: '10',
  winningScore: '10',
  redName: '',
  blueName: '',
};

export interface SettingsCheck {
  /** Each value on its own, or null if it is not usable yet. */
  roundSeconds: number | null;
  wordsPerTeam: number | null;
  winningScore: number | null;
  highestScore: number;
  /** The names in use, with Team 1 and Team 2 standing in for blanks. */
  names: Record<Team, string>;
  errors: Partial<Record<keyof SettingsDraft, string>>;
  /** Present only when every setting is valid. */
  settings: Settings | null;
}

function wholeNumber(text: string, min: number, max: number): number | null {
  if (!/^\d{1,4}$/.test(text.trim())) return null;
  const value = Number(text);
  return value >= min && value <= max ? value : null;
}

const cleanName = (raw: string) => raw.normalize('NFC').replace(/\s+/g, ' ').trim().slice(0, MAX_NAME_LENGTH).trim();

export function checkSettings(draft: SettingsDraft): SettingsCheck {
  const errors: SettingsCheck['errors'] = {};

  const roundSeconds = wholeNumber(draft.roundSeconds, LIMITS.roundSeconds.min, LIMITS.roundSeconds.max);
  if (roundSeconds === null) errors.roundSeconds = 'Enter 10 to 120 seconds.';

  const wordsPerTeam = wholeNumber(draft.wordsPerTeam, LIMITS.wordsPerTeam.min, LIMITS.wordsPerTeam.max);
  if (wordsPerTeam === null) errors.wordsPerTeam = 'Enter 1 to 50 words.';

  const highestScore = (wordsPerTeam ?? LIMITS.wordsPerTeam.max) * 2;
  const winningScore = wholeNumber(draft.winningScore, 1, highestScore);
  if (winningScore === null) {
    const typed = wholeNumber(draft.winningScore, 1, 100);
    errors.winningScore =
      typed !== null && wordsPerTeam !== null
        ? `Out of reach with ${wordsPerTeam} ${wordsPerTeam === 1 ? 'word' : 'words'} each. Enter 1 to ${highestScore}.`
        : `Enter 1 to ${highestScore} points.`;
  }

  const names = { red: cleanName(draft.redName) || DEFAULT_NAMES.red, blue: cleanName(draft.blueName) || DEFAULT_NAMES.blue };
  const sameName = names.red.toLowerCase() === names.blue.toLowerCase();
  if (sameName) errors[draft.blueName.trim() === '' ? 'redName' : 'blueName'] = 'Both teams have this name.';

  const settings =
    roundSeconds !== null && wordsPerTeam !== null && winningScore !== null && !sameName
      ? { roundSeconds, wordsPerTeam, winningScore, names }
      : null;

  return { roundSeconds, wordsPerTeam, winningScore, highestScore, names, errors, settings };
}
