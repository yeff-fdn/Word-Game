import type { AppState } from '../game/app';
import { DEFAULT_NAMES, DEFAULT_SETTINGS } from '../game/settings';
import { recoverMatch } from '../game/match';
import type { Attempt, Match, MatchCore } from '../game/types';

const KEY = 'word-game';
const SCHEMA = 1;

export type Loaded = { status: 'ok'; state: AppState } | { status: 'empty' } | { status: 'invalid' };

export function loadGame(wall = Date.now()): Loaded {
  let raw: string | null;
  try {
    raw = sessionStorage.getItem(KEY);
  } catch {
    return { status: 'empty' };
  }
  if (raw === null) return { status: 'empty' };

  try {
    const saved = JSON.parse(raw) as { schema: number; state: AppState };
    if (saved.schema !== SCHEMA) return { status: 'invalid' };
    const state = addNames(saved.state);
    if (!isAppState(state)) return { status: 'invalid' };
    return {
      status: 'ok',
      state: { ...state, listCovered: state.list !== '', match: state.match && recoverMatch(state.match, wall) },
    };
  } catch {
    return { status: 'invalid' };
  }
}

/** Returns false when this browser will not store the game. */
export function saveGame(state: AppState): boolean {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ schema: SCHEMA, state }));
    return true;
  } catch {
    return false;
  }
}

export function clearGame(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // Nothing was stored, so there is nothing to clear.
  }
}

/** Games saved before teams could be named carry on as Team 1 and Team 2. */
function addNames(state: AppState): AppState {
  const { match } = state;
  return {
    ...state,
    settings: { ...DEFAULT_SETTINGS, ...state.settings },
    match: match && { ...match, settings: { ...match.settings, names: match.settings.names ?? DEFAULT_NAMES } },
  };
}

const isText = (value: unknown): value is string => typeof value === 'string';
const isCount = (value: unknown) => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const isTeam = (value: unknown) => value === 'red' || value === 'blue';

function isAppState(state: AppState): boolean {
  const { settings, setupView, list, match } = state;
  return (
    isText(settings.roundSeconds) &&
    isText(settings.wordsPerTeam) &&
    isText(settings.winningScore) &&
    isText(settings.redName) &&
    isText(settings.blueName) &&
    (setupView === 'settings' || setupView === 'list') &&
    isText(list) &&
    (match === null || isMatch(match))
  );
}

function isMatch(match: Match): boolean {
  const { cards, settings, clock, undo } = match;
  return (
    isText(match.dealId) &&
    isCount(match.revision) &&
    isCount(match.attemptCount) &&
    isCount(settings.roundSeconds) &&
    isCount(settings.wordsPerTeam) &&
    isCount(settings.winningScore) &&
    isText(settings.names.red) &&
    isText(settings.names.blue) &&
    Object.values(cards).every((card) => isText(card.id) && isText(card.text) && card.families.every(isText)) &&
    isCore(match, cards) &&
    (match.stage === 'LIVE' ? clock !== null && isCount(clock.wallExpiry) : clock === null) &&
    (undo === null || (isCore(undo.core, cards) && undo.added.every((id) => id in cards)))
  );
}

function isCore(core: MatchCore, cards: Match['cards']): boolean {
  const known = (id: string) => id in cards;
  return (
    ['READY', 'LIVE', 'PAUSED', 'REFILL', 'REVIEW_ZERO', 'FINISHED'].includes(core.stage) &&
    isCount(core.scores.red) &&
    isCount(core.scores.blue) &&
    core.queues.red.every(known) &&
    core.queues.blue.every(known) &&
    core.reserve.every(known) &&
    isAttempt(core.attempt, known) &&
    (core.stage === 'REFILL') === (core.refill !== null) &&
    (core.stage === 'FINISHED') === (core.result !== null)
  );
}

function isAttempt({ id, owner, active, kind, cardId, durationMs, remainingMs, pair }: Attempt, known: (id: string) => boolean): boolean {
  return (
    isText(id) &&
    isTeam(owner) &&
    isTeam(active) &&
    ['normal', 'steal', 'bonus', 'sudden'].includes(kind) &&
    (cardId === null || known(cardId)) &&
    isCount(durationMs) &&
    isCount(remainingMs) &&
    (kind === 'sudden' ? pair !== null : kind === 'steal' || pair === null) &&
    (!pair?.cardIds || pair.cardIds.every(known))
  );
}
