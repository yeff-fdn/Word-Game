import type { Card } from './types';

/**
 * Word checks for a referee's list.
 *
 * Without a catalogue, a word's family is simply its normalised spelling. That
 * catches repeats and phrases that share a word, but not relatives such as
 * Defying and Defiant. A phase 2 service can return richer `families` without
 * changing anything that consumes a WordCheck.
 */

export const MAX_ENTRY_LENGTH = 60;
export const MAX_ENTRIES = 500;

export interface Entry {
  line: number;
  text: string;
  families: string[];
}

export interface Issue {
  code: 'too_many_words' | 'invalid_characters' | 'too_long' | 'conflict' | 'already_used' | 'list_too_long';
  line: number;
  message: string;
  conflictsWithLine?: number;
}

export interface WordCheck {
  entries: Entry[];
  issues: Issue[];
}

const TOKEN = /^\p{L}[\p{L}\p{M}]*(?:['-]\p{L}[\p{L}\p{M}]*)*$/u;

/** Tidies an entry for display: one spacing, one apostrophe, one hyphen. */
export function cleanText(raw: string): string {
  return raw
    .normalize('NFC')
    .replace(/[\u00AD\u200B\u2060]/g, '') // invisible characters that come with pasted text
    .replace(/[\u2018\u2019\u201B\u02BC\u2032\u0060\u00B4]/g, "'")
    .replace(/[\u2010-\u2015\u2212]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalise(raw: string): string {
  return cleanText(raw).toLowerCase();
}

export function checkWords(list: string, alreadyUsed: readonly Card[] = []): WordCheck {
  const entries: Entry[] = [];
  const issues: Issue[] = [];
  const used = new Set(alreadyUsed.flatMap((card) => card.families));
  const claimedBy = new Map<string, Entry>();

  list.split(/\r\n|\r|\n/).forEach((raw, index) => {
    const line = index + 1;
    const text = cleanText(raw);
    if (text === '') return;

    const tokens = normalise(raw).split(' ');
    if ([...text].length > MAX_ENTRY_LENGTH) {
      issues.push({ code: 'too_long', line, message: `Keep it to ${MAX_ENTRY_LENGTH} characters.` });
      return;
    }
    if (tokens.length > 2) {
      issues.push({ code: 'too_many_words', line, message: 'Use one word or a two-word phrase.' });
      return;
    }
    if (!tokens.every((token) => TOKEN.test(token))) {
      issues.push({ code: 'invalid_characters', line, message: 'Use letters only. Apostrophes and hyphens can go inside a word.' });
      return;
    }

    const families = [...new Set(tokens)];
    if (families.some((family) => used.has(family))) {
      // Never name the hidden card this clashes with.
      issues.push({ code: 'already_used', line, message: 'Uses a word already in this match.' });
      return;
    }

    const shared = families.find((family) => claimedBy.has(family));
    if (shared !== undefined) {
      const earlier = claimedBy.get(shared)!;
      const identical = normalise(earlier.text) === normalise(text);
      issues.push({
        code: 'conflict',
        line,
        conflictsWithLine: earlier.line,
        message: identical ? `Same as line ${earlier.line}.` : `Shares a word with line ${earlier.line}.`,
      });
      return;
    }

    if (entries.length === MAX_ENTRIES) {
      issues.push({ code: 'list_too_long', line, message: `Use ${MAX_ENTRIES} entries or fewer.` });
      return;
    }

    const entry = { line, text, families };
    families.forEach((family) => claimedBy.set(family, entry));
    entries.push(entry);
  });

  return { entries, issues };
}

/** Removes one line, keeping the rest of the list as typed. */
export function removeLine(list: string, line: number): string {
  return list
    .split(/\r\n|\r|\n/)
    .filter((_, index) => index !== line - 1)
    .join('\n');
}
