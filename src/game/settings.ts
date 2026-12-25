import type { Settings } from './types';

/** Settings as typed, so an invalid entry stays visible for the referee to fix. */
export interface SettingsDraft {
  roundSeconds: string;
  wordsPerTeam: string;
  winningScore: string;
}

export const DEFAULT_SETTINGS: SettingsDraft = {
  roundSeconds: '30',
  wordsPerTeam: '10',
  winningScore: '10',
};

export interface SettingsCheck {
  /** Each value on its own, or null if it is not usable yet. */
  roundSeconds: number | null;
  wordsPerTeam: number | null;
  winningScore: number | null;
  errors: Partial<Record<keyof SettingsDraft, string>>;
  /** Present only when every setting is valid. */
  settings: Settings | null;
}

function wholeNumber(text: string, min: number, max: number): number | null {
  if (!/^\d{1,4}$/.test(text.trim())) return null;
  const value = Number(text);
  return value >= min && value <= max ? value : null;
}

export function checkSettings(draft: SettingsDraft): SettingsCheck {
  const errors: SettingsCheck['errors'] = {};

  const roundSeconds = wholeNumber(draft.roundSeconds, 10, 120);
  if (roundSeconds === null) errors.roundSeconds = 'Enter 10 to 120 seconds.';

  const wordsPerTeam = wholeNumber(draft.wordsPerTeam, 1, 50);
  if (wordsPerTeam === null) errors.wordsPerTeam = 'Enter 1 to 50 words.';

  const highestScore = (wordsPerTeam ?? 50) * 2;
  const winningScore = wholeNumber(draft.winningScore, 1, highestScore);
  if (winningScore === null) {
    const typed = wholeNumber(draft.winningScore, 1, 100);
    errors.winningScore =
      typed !== null && wordsPerTeam !== null
        ? `Out of reach with ${wordsPerTeam} ${wordsPerTeam === 1 ? 'word' : 'words'} each. Enter 1 to ${highestScore}.`
        : `Enter 1 to ${highestScore} points.`;
  }

  const settings =
    roundSeconds !== null && wordsPerTeam !== null && winningScore !== null
      ? { roundSeconds, wordsPerTeam, winningScore }
      : null;

  return { roundSeconds, wordsPerTeam, winningScore, errors, settings };
}
