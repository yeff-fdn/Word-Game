import type { Match, Team } from '../game/types';
import { PlayedWord } from './PlayedWord';
import { describeResult, TEAM } from './text';

interface Props {
  match: Match;
  onRematch: () => void;
  onNewGame: () => void;
  onAskUndo: () => void;
}

export function GameOverScreen({ match, onRematch, onNewGame, onAskUndo }: Props) {
  const winner = match.result!.winner;
  const total = (team: Team) => (
    <div className={`total ${team}`}>
      <p>{TEAM[team]}</p>
      <p className="total-points">{match.scores[team]}</p>
      <p>{match.queues[team].length} left</p>
    </div>
  );
  return (
    <main className="screen over">
      <p className="eyebrow">Game over</p>
      <h1 tabIndex={-1} className={winner}>
        {TEAM[winner]} wins
      </h1>
      <p className="subtitle">{describeResult(match)}</p>
      <p>
        <PlayedWord match={match} />
      </p>
      <div className="totals">
        {total('red')}
        {total('blue')}
      </div>
      <button type="button" className="button navy" onClick={onRematch}>
        Rematch
      </button>
      <button type="button" className="button outline" onClick={onNewGame}>
        New game
      </button>
      <button type="button" className="text-button centred" onClick={onAskUndo}>
        Undo last result
      </button>
    </main>
  );
}
