import { useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, type MouseEvent } from 'react';
import { flushSync } from 'react-dom';
import { playAlarm, prepareAlarm } from './device/alarm';
import { clearGame, loadGame, saveGame } from './device/storage';
import { useWakeLock } from './device/useWakeLock';
import { appReducer, initialState, type AppState } from './game/app';
import { dealWords, makeCards } from './game/deal';
import { createMatch, stampOf, type MatchAction } from './game/match';
import { checkSettings } from './game/settings';
import { stakesOf } from './game/stakes';
import { ConfirmDialog } from './screens/ConfirmDialog';
import { GameOverScreen } from './screens/GameOverScreen';
import { ListScreen } from './screens/ListScreen';
import { PlayScreen } from './screens/PlayScreen';
import { RefillScreen } from './screens/RefillScreen';
import { SetupScreen } from './screens/SetupScreen';
import { announcement } from './screens/text';

/** Taps this soon after a screen change were aimed at the previous screen. */
const TAP_GUARD_MS = 400;

export function App() {
  const [loaded, setLoaded] = useState(() => loadGame());
  if (loaded.status === 'invalid') {
    return (
      <main className="screen">
        <h1>Saved game can’t be opened</h1>
        <p className="note">It was saved in a form this version doesn’t recognise. Clearing it starts a new game.</p>
        <button
          type="button"
          className="button main"
          onClick={() => {
            clearGame();
            setLoaded({ status: 'empty' });
          }}
        >
          Clear and start again
        </button>
      </main>
    );
  }
  return <Game initial={loaded.status === 'ok' ? loaded.state : initialState} />;
}

function Game({ initial }: { initial: AppState }) {
  const [state, dispatch] = useReducer(appReducer, initial);
  const [dialog, setDialog] = useState<'undo' | 'end' | null>(null);
  const [saved, setSaved] = useState(true);
  const { match, settings, list, listCovered } = state;
  const stakes = useMemo(() => match && stakesOf(match), [match]);
  const screenAwakeRefused = useWakeLock(match !== null && match.stage !== 'FINISHED');

  // Runs before the next paint, and before the page can be suspended or reloaded.
  useLayoutEffect(() => setSaved(saveGame(state)), [state]);

  useEffect(() => {
    const cover = () => flushSync(() => dispatch({ type: 'PAGE_HIDDEN', now: performance.now() }));
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') cover();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', cover);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', cover);
    };
  }, []);

  useEffect(() => {
    if (!match?.clock) return;
    const { deadline } = match.clock;
    const stamp = stampOf(match);
    let timer = 0;
    const check = () => {
      const now = performance.now();
      if (now >= deadline) dispatch({ type: 'MATCH', event: { type: 'EXPIRE', now, ...stamp } });
      else timer = window.setTimeout(check, Math.max(1, deadline - now));
    };
    check();
    return () => window.clearTimeout(timer);
  }, [match]);

  const heardOutcome = useRef(match?.outcome?.id);
  useEffect(() => {
    const outcome = match?.outcome;
    if (!outcome || outcome.id === heardOutcome.current) return;
    heardOutcome.current = outcome.id;
    if (outcome.alarm) playAlarm();
  }, [match]);

  const theme = !match || match.stage === 'REFILL' ? 'night' : (match.result?.winner ?? match.attempt.active);
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
    const colour = { red: '#B4223B', blue: '#1F50AF', night: '#0E1F3D' }[theme];
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', colour);
  }, [theme]);

  const root = useRef<HTMLDivElement>(null);
  const screen = match ? `${match.dealId}:${match.revision}` : state.setupView;
  const lastScreen = useRef(screen);
  useEffect(() => {
    if (lastScreen.current === screen) return;
    lastScreen.current = screen;
    window.scrollTo(0, 0);
    root.current?.querySelector('h1')?.focus({ preventScroll: true });
  }, [screen]);

  const changedAt = useRef(-Infinity);
  useLayoutEffect(() => {
    changedAt.current = performance.now();
  }, [screen, dialog]);
  const guardTap = (event: MouseEvent) => {
    if ((event.target as Element).closest('[data-instant]')) return;
    if (performance.now() - changedAt.current >= TAP_GUARD_MS) return;
    event.preventDefault();
    event.stopPropagation();
  };

  const send = (action: MatchAction) => {
    if (match) dispatch({ type: 'MATCH', event: { ...action, ...stampOf(match) } });
  };
  const act = (type: Exclude<MatchAction['type'], 'ADD_WORDS'>) => {
    const now = performance.now();
    if (type === 'REVEAL' || type === 'RESUME') {
      void prepareAlarm();
      send({ type, now, wall: Date.now() });
    } else if (type === 'UNDO' || type === 'KEEP_TIMEOUT') send({ type });
    else send({ type, now });
  };

  const editList = (next: string) => dispatch({ type: 'EDIT_LIST', list: next });
  const showList = () => dispatch({ type: 'SHOW_LIST' });
  const askUndo = () => setDialog('undo');
  const askEnd = () => setDialog('end');
  const closeDialog = () => setDialog(null);

  const notice = (screenAwakeRefused || !saved) && (
    <div className="notice">
      {!saved && <p>This browser can’t save the game. Refreshing will lose it.</p>}
      {screenAwakeRefused && <p>The screen may lock by itself during play. A longer auto-lock time in your phone’s settings helps.</p>}
    </div>
  );

  const renderScreen = () => {
    if (!match) {
      const { wordsPerTeam } = checkSettings(settings);
      if (state.setupView === 'list' && wordsPerTeam !== null) {
        return (
          <ListScreen
            list={list}
            covered={listCovered}
            wordsPerTeam={wordsPerTeam}
            onChange={editList}
            onShow={showList}
            onDone={() => dispatch({ type: 'SET_VIEW', view: 'settings' })}
          />
        );
      }
      return (
        <SetupScreen
          draft={settings}
          list={list}
          onEdit={(patch) => dispatch({ type: 'EDIT_SETTINGS', patch })}
          onOpenList={() => dispatch({ type: 'SET_VIEW', view: 'list' })}
          onStart={(checked, entries) => {
            void prepareAlarm();
            dispatch({ type: 'START', match: createMatch(dealWords(entries, checked.wordsPerTeam), checked) });
          }}
        />
      );
    }
    if (match.stage === 'REFILL') {
      return (
        <RefillScreen
          match={match}
          list={list}
          covered={listCovered}
          notice={notice}
          onChange={editList}
          onShow={showList}
          onAdd={(entries) => send({ type: 'ADD_WORDS', cards: makeCards(entries) })}
          onAskUndo={askUndo}
          onAskEnd={askEnd}
        />
      );
    }
    if (match.stage === 'FINISHED') {
      return (
        <GameOverScreen
          match={match}
          onRematch={() => dispatch({ type: 'REMATCH' })}
          onNewGame={() => dispatch({ type: 'NEW_GAME' })}
          onAskUndo={askUndo}
        />
      );
    }
    return <PlayScreen match={match} stakes={stakes} notice={notice} onAct={act} onAskUndo={askUndo} onAskEnd={askEnd} />;
  };

  return (
    <div ref={root} onClickCapture={guardTap}>
      {renderScreen()}
      {!match && !saved && <div className="screen">{notice}</div>}
      <p className="visually-hidden" role="status">
        {announcement(match, stakes)}
      </p>
      {dialog === 'undo' && (
        <ConfirmDialog
          title="Undo the last result?"
          detail="This takes back the last ruling and returns to that attempt with the word hidden."
          confirm="Undo result"
          cancel="Cancel"
          onCancel={closeDialog}
          onConfirm={() => {
            closeDialog();
            act('UNDO');
          }}
        />
      )}
      {dialog === 'end' && match && (
        <ConfirmDialog
          title="End this game?"
          detail="There will be no winner. The scores and words will be cleared."
          confirm="End game"
          cancel="Keep playing"
          onCancel={closeDialog}
          onConfirm={() => {
            closeDialog();
            dispatch({ type: 'END_GAME', ...stampOf(match) });
          }}
        />
      )}
    </div>
  );
}
