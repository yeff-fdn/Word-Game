import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import type { MatchAction } from '../game/match';
import type { Match } from '../game/types';
import { PlayedWord } from './PlayedWord';
import { Scoreboard } from './Scoreboard';
import { attemptLabel, describeOutcome, formatTime, TEAM } from './text';

interface Props {
  match: Match;
  notice: ReactNode;
  onAct: (type: Exclude<MatchAction['type'], 'ADD_WORDS'>) => void;
  onAskUndo: () => void;
  onAskEnd: () => void;
}

const CAPTION = { READY: 'Seconds', LIVE: 'Seconds left', PAUSED: 'Seconds saved', REVIEW_ZERO: 'Time’s up' } as const;

/** Ready, live, paused and review share one layout, so nothing jumps between them. */
export function PlayScreen({ match, notice, onAct, onAskUndo, onAskEnd }: Props) {
  const { attempt, clock } = match;
  const stage = match.stage as keyof typeof CAPTION;
  const team = TEAM[attempt.active];

  const action = (type: Parameters<Props['onAct']>[0], label: string, style = 'button outline') => (
    <button type="button" key={type} className={style} onClick={() => onAct(type)}>
      {label}
    </button>
  );
  const endGame = (
    <button type="button" className="text-button" onClick={onAskEnd}>
      End game
    </button>
  );

  return (
    <main className="screen play">
      <Scoreboard match={match} />
      <h1 tabIndex={-1}>
        {team} <span aria-hidden="true">/</span> {attemptLabel(match)}
      </h1>
      <div className="clock" role="timer" aria-live="off">
        {stage === 'LIVE' && clock ? <Countdown deadline={clock.deadline} budget={attempt.remainingMs} /> : formatTime(attempt.remainingMs)}
      </div>
      <p className="clock-caption">{CAPTION[stage]}</p>

      {stage === 'LIVE' && <Word text={match.cards[attempt.cardId!]!.text} />}
      {stage === 'READY' && <Cover title="Word hidden" detail={`Ready for ${team}`} />}
      {stage === 'PAUSED' && <Cover title="Paused" detail="Word hidden" />}
      {stage === 'REVIEW_ZERO' && <Cover title="Review at zero" detail="Word hidden" />}

      {stage === 'READY' && (
        <>
          <p className="status">
            {match.outcome && <strong>{describeOutcome(match.outcome)}</strong>}
            <PlayedWord match={match} />
            <span>Show only {team}’s clue-giver</span>
          </p>
          {action('REVEAL', 'Reveal', 'button light')}
          <div className="footer">
            {match.undo && (
              <button type="button" className="text-button" onClick={onAskUndo}>
                Undo last result
              </button>
            )}
            {endGame}
          </div>
        </>
      )}

      {stage === 'LIVE' && (
        <>
          {action('CORRECT', 'Correct', 'button light')}
          <div className="rulings">
            {action('FOUL', 'Foul')}
            {action('SKIP', 'Skip')}
          </div>
          <div className="footer">
            <button type="button" className="text-button" data-instant onClick={() => onAct('PAUSE')}>
              Pause
            </button>
          </div>
        </>
      )}

      {stage === 'PAUSED' && (
        <>
          {action('RESUME', 'Resume', 'button light')}
          <div className="rulings">
            {action('CORRECT', 'Correct')}
            {action('FOUL', 'Foul')}
            {action('SKIP', 'Skip')}
          </div>
          <div className="footer">{endGame}</div>
        </>
      )}

      {stage === 'REVIEW_ZERO' && (
        <>
          <p className="status">
            <span>Did {team} answer or foul before time ran out?</span>
          </p>
          {action('KEEP_TIMEOUT', 'Keep timeout', 'button light')}
          <div className="rulings">
            {action('CORRECT', 'Correct')}
            {action('FOUL', 'Foul')}
          </div>
        </>
      )}

      {stage !== 'LIVE' && notice}
    </main>
  );
}

function Cover({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="word-card">
      <p className="card-title">{title}</p>
      <p>{detail}</p>
    </div>
  );
}

/** Mounted only while live. Hidden from screen readers so the answer is never read out. */
function Word({ text }: { text: string }) {
  const longest = Math.max(...text.split(' ').map((token) => token.length));
  return (
    <div className="word-card">
      <p className="word" aria-hidden="true" translate="no" style={{ '--letters': longest } as CSSProperties}>
        {text}
      </p>
    </div>
  );
}

function Countdown({ deadline, budget }: { deadline: number; budget: number }) {
  const [left, setLeft] = useState(budget);
  useEffect(() => {
    let frame = 0;
    const tick = () => {
      setLeft(Math.max(0, deadline - performance.now()));
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [deadline]);
  return formatTime(left);
}
