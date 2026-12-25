import { matchReducer, stampOf, type MatchEvent, type Stamp } from './match';
import { DEFAULT_SETTINGS, type SettingsDraft } from './settings';
import type { Match } from './types';

/** Everything the referee's tab holds: the setup draft and, once started, one match. */
export interface AppState {
  settings: SettingsDraft;
  setupView: 'settings' | 'list';
  /** The setup list, or the extra words being typed during a refill. */
  list: string;
  /** Hides the list after the page has been in the background. */
  listCovered: boolean;
  match: Match | null;
}

export type AppEvent =
  | { type: 'EDIT_SETTINGS'; patch: Partial<SettingsDraft> }
  | { type: 'EDIT_LIST'; list: string }
  | { type: 'SHOW_LIST' }
  | { type: 'SET_VIEW'; view: AppState['setupView'] }
  | { type: 'START'; match: Match }
  | { type: 'MATCH'; event: MatchEvent }
  | { type: 'PAGE_HIDDEN'; now: number }
  | ({ type: 'END_GAME' } & Stamp)
  | { type: 'REMATCH' }
  | { type: 'NEW_GAME' };

export const initialState: AppState = {
  settings: DEFAULT_SETTINGS,
  setupView: 'settings',
  list: '',
  listCovered: false,
  match: null,
};

export function appReducer(state: AppState, event: AppEvent): AppState {
  const { match } = state;
  switch (event.type) {
    case 'EDIT_SETTINGS':
      return match ? state : { ...state, settings: { ...state.settings, ...event.patch } };

    case 'EDIT_LIST':
      return { ...state, list: event.list };

    case 'SHOW_LIST':
      return { ...state, listCovered: false };

    case 'SET_VIEW':
      return match ? state : { ...state, setupView: event.view, listCovered: false };

    case 'START':
      return match ? state : { ...state, match: event.match, setupView: 'settings', list: '', listCovered: false };

    case 'MATCH': {
      if (!match) return state;
      const next = matchReducer(match, event.event);
      if (next === match) return state;
      const leftRefill = match.stage === 'REFILL' && next.stage !== 'REFILL';
      return { ...state, match: next, list: leftRefill ? '' : state.list };
    }

    case 'PAGE_HIDDEN':
      if (match?.stage === 'LIVE') {
        return { ...state, match: matchReducer(match, { type: 'PAUSE', now: event.now, ...stampOf(match) }) };
      }
      return state.list === '' || state.listCovered ? state : { ...state, listCovered: true };

    case 'END_GAME':
      if (!match || event.revision !== match.revision) return state;
      return match.stage === 'READY' || match.stage === 'PAUSED' || match.stage === 'REFILL' ? initialState : state;

    case 'REMATCH':
      return match?.stage === 'FINISHED' ? { ...initialState, settings: state.settings, setupView: 'list' } : state;

    case 'NEW_GAME':
      return match?.stage === 'FINISHED' ? initialState : state;
  }
}
