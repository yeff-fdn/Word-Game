import type { Match, Team } from '../game/types';
import { Confetti } from './Confetti';
import { PlayedWord } from './PlayedWord';
import { describeResult } from './text';

interface Props {
  match: Match;
  onRematch: () => void;
  onNewGame: () => void;
  onAskUndo: () => void;
}

export function GameOverScreen({ match, onRematch, onNewGame, onAskUndo }: Props) {
  const { names } = match.settings;
  const winner = match.result!.winner;
  const total = (team: Team) => (
    <div className={`total ${team} ${team === winner ? 'won' : ''}`}>
      <p className="total-team">{names[team]}</p>
      <p className="total-points">{match.scores[team]}</p>
      <p>{match.queues[team].length} left</p>
    </div>
  );
  return (
    <>
      <Confetti />
      <main className="screen over">
        <h1 tabIndex={-1}>
          <span className="victory">Victory for</span> <span className="victor">{names[winner]}</span>
        </h1>
        <p className="chip">{describeResult(match)}</p>
        <div className="totals">
          {total('red')}
          {total('blue')}
        </div>
        <p>
          <PlayedWord match={match} />
        </p>
        <button type="button" className="button main" onClick={onRematch}>
          Rematch
        </button>
        <button type="button" className="button soft" onClick={onNewGame}>
          New game
        </button>
        <button type="button" className="text-button centred" onClick={onAskUndo}>
          Undo last result
        </button>
      </main>
    </>
  );
}
