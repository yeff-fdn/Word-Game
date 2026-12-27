import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import type { MatchAction } from '../game/match';
import type { Stakes } from '../game/stakes';
import type { Match } from '../game/types';
import { Icon } from './Icon';
import { PlayedWord } from './PlayedWord';
import { Scoreboard } from './Scoreboard';
import { activeName, attemptLabel, describeOutcome, describeStakes, formatTime } from './text';

interface Props {
  match: Match;
  stakes: Stakes;
  notice: ReactNode;
  onAct: (type: Exclude<MatchAction['type'], 'ADD_WORDS'>) => void;
  onAskUndo: () => void;
  onAskEnd: () => void;
}

const CAPTION = { READY: 'Seconds', LIVE: 'Seconds left', PAUSED: 'Seconds saved', REVIEW_ZERO: 'Time’s up' } as const;
const FINAL_SECONDS = 5;

/** Ready, live, paused and review share one layout, so nothing jumps between them. */
export function PlayScreen({ match, stakes, notice, onAct, onAskUndo, onAskEnd }: Props) {
  const { attempt, clock } = match;
  const stage = match.stage as keyof typeof CAPTION;
  const name = activeName(match);
  const prompt = describeStakes(stakes, match);

  const action = (type: Parameters<Props['onAct']>[0], label: ReactNode, style = 'button soft') => (
    <button type="button" key={type} className={style} onClick={() => onAct(type)}>
      {label}
    </button>
  );
  const correct = <><Icon name="check" />Correct</>;
  const foul = <><Icon name="flag" />Foul</>;
  const skip = <><Icon name="skip" />Skip</>;
  const endGame = (
    <button type="button" className="text-button" onClick={onAskEnd}>
      End game
    </button>
  );

  return (
    <>
      {stage !== 'READY' && (
        <div
          key={`${attempt.id}:${stage}:${attempt.remainingMs}`}
          className={stage === 'LIVE' ? 'drain running' : 'drain'}
          aria-hidden="true"
          style={{ animationDuration: `${attempt.durationMs}ms`, animationDelay: `${attempt.remainingMs - attempt.durationMs}ms` }}
        />
      )}
      <main className="screen play">
        <Scoreboard match={match} playing={attempt.active} />
        <h1 tabIndex={-1} key={attempt.id}>
          <span className="turn-team">{name}</span>
          <span className="visually-hidden">, </span>
          <span className={attempt.kind === 'normal' ? 'chip' : 'chip bright'}>{attemptLabel(match)}</span>
        </h1>
        <div>
          <div className="clock" role="timer" aria-live="off">
            {stage === 'LIVE' && clock ? <Countdown deadline={clock.deadline} budget={attempt.remainingMs} /> : formatTime(attempt.remainingMs)}
          </div>
          <p className="clock-caption">
            {CAPTION[stage]}
            {prompt && stage !== 'READY' && <span className="chip bright">{prompt.title}</span>}
          </p>
        </div>

        {stage === 'LIVE' && <Word text={match.cards[attempt.cardId!]!.text} />}
        {stage === 'READY' && !prompt && <Cover title="Word hidden" detail={`Ready for ${name}`} />}
        {stage === 'READY' && prompt && (
          <div className={`word-card stakes ${stakes!.kind}`}>
            <Icon name={stakes!.kind === 'win' ? 'star' : 'bolt'} />
            <p className="card-title">{prompt.title}</p>
            <p>{prompt.detail}</p>
          </div>
        )}
        {stage === 'PAUSED' && <Cover title="Paused" detail="Word hidden" />}
        {stage === 'REVIEW_ZERO' && <Cover title="Review at zero" detail="Word hidden" />}

        {stage === 'READY' && (
          <>
            <div className="status">
              {match.outcome && <strong>{describeOutcome(match)}</strong>}
              <PlayedWord match={match} />
              {stakes?.kind === 'decided' && <span>{match.settings.names[stakes.team]} can’t be caught now</span>}
              <span>Show only the clue-giver for {name}</span>
            </div>
            {action('REVEAL', 'Reveal', 'button main')}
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
            {action('CORRECT', correct, 'button main')}
            <div className="rulings">
              {action('FOUL', foul)}
              {action('SKIP', skip)}
            </div>
            <div className="footer">
              <button type="button" className="text-button" data-instant onClick={() => onAct('PAUSE')}>
                <Icon name="pause" />
                Pause
              </button>
            </div>
          </>
        )}

        {stage === 'PAUSED' && (
          <>
            {action('RESUME', <><Icon name="play" />Resume</>, 'button main')}
            <div className="rulings three">
              {action('CORRECT', correct)}
              {action('FOUL', foul)}
              {action('SKIP', skip)}
            </div>
            <div className="footer">{endGame}</div>
          </>
        )}

        {stage === 'REVIEW_ZERO' && (
          <>
            <p className="status">
              <span>Did {name} answer or foul before time ran out?</span>
            </p>
            {action('KEEP_TIMEOUT', 'Keep timeout', 'button main')}
            <div className="rulings">
              {action('CORRECT', correct)}
              {action('FOUL', foul)}
            </div>
          </>
        )}

        {stage !== 'LIVE' && notice}
      </main>
    </>
  );
}

function Cover({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="word-card cover">
      <p className="card-title">{title}</p>
      <p>{detail}</p>
    </div>
  );
}

/** Mounted only while live. Hidden from screen readers so the answer is never read out. */
function Word({ text }: { text: string }) {
  const longest = Math.max(...text.split(' ').map((token) => token.length));
  return (
    <div className="word-card face">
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
  const second = Math.ceil(left / 1000);
  // A new key each second restarts the beat.
  return second <= FINAL_SECONDS ? (
    <span key={second} className="beat">
      {formatTime(left)}
    </span>
  ) : (
    formatTime(left)
  );
}
