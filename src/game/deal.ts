import type { Card } from './types';
import type { Entry } from './words';

/** Returns a whole number from 0 up to, but not including, `limit`. */
export type RandomInt = (limit: number) => number;

export interface Deal {
  dealId: string;
  red: Card[];
  blue: Card[];
  reserve: Card[];
}

export const secureRandomInt: RandomInt = (limit) => {
  const buffer = new Uint32Array(1);
  const ceiling = 2 ** 32 - (2 ** 32 % limit);
  do crypto.getRandomValues(buffer);
  while (buffer[0]! >= ceiling);
  return buffer[0]! % limit;
};

/** crypto.randomUUID is missing on plain-HTTP pages, such as a phone on the local network. */
export function newId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(8)), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function shuffle<T>(items: readonly T[], random: RandomInt): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = random(i + 1);
    [result[i], result[j]] = [result[j]!, result[i]!];
  }
  return result;
}

/** Shuffled cards for a refill. */
export function makeCards(entries: readonly Entry[], random: RandomInt = secureRandomInt, id = newId): Card[] {
  return shuffle(entries, random).map(({ text, families }) => ({ id: id(), text, families }));
}

/** Shuffles the whole list together, so typing order never picks a team. */
export function dealWords(
  entries: readonly Entry[],
  wordsPerTeam: number,
  random: RandomInt = secureRandomInt,
  id = newId,
): Deal {
  if (entries.length < wordsPerTeam * 2) throw new Error('Not enough words to deal.');
  const cards = makeCards(entries, random, id);
  return {
    dealId: id(),
    red: cards.slice(0, wordsPerTeam),
    blue: cards.slice(wordsPerTeam, wordsPerTeam * 2),
    reserve: cards.slice(wordsPerTeam * 2),
  };
}
