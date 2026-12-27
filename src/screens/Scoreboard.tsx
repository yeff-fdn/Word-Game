import type { CSSProperties } from 'react';
import type { Match, Team } from '../game/types';
import { plural } from './text';

export function Scoreboard({ match, playing }: { match: Match; playing?: Team }) {
  const { names, winningScore } = match.settings;
  const side = (team: Team) => {
    const left = match.queues[team].length;
    const points = match.scores[team];
    return (
      <div className={`score ${team} ${playing === team ? 'playing' : ''}`}>
        <span className="visually-hidden">
          {names[team]}: {plural(points, 'point')}, {plural(left, 'word')} left
        </span>
        <span className="score-team" aria-hidden="true">
          {names[team]}
        </span>
        <span key={points} className="score-points" aria-hidden="true">
          {points}
        </span>
        <span className="score-left" aria-hidden="true">
          {left} left
        </span>
        <span className="score-bar" aria-hidden="true" style={{ '--done': Math.min(1, points / winningScore) } as CSSProperties} />
      </div>
    );
  };
  return (
    <>
      <div className="scoreboard">
        {side('red')}
        {side('blue')}
      </div>
      <p className="target">First to {winningScore}, equal rounds</p>
    </>
  );
}
