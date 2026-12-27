import type { Match, Team } from '../game/types';
import { plural, TEAM } from './text';

export function Scoreboard({ match }: { match: Match }) {
  const side = (team: Team, number: number) => {
    const left = match.queues[team].length;
    return (
      <div className={`score ${team}`}>
        <span className="visually-hidden">
          {TEAM[team]}: {plural(match.scores[team], 'point')}, {plural(left, 'word')} left
        </span>
        <span className="score-team" aria-hidden="true">
          {number} {TEAM[team]}
        </span>
        <span className="score-points" aria-hidden="true">
          {match.scores[team]}
        </span>
        <span className="score-left" aria-hidden="true">
          {left} left
        </span>
      </div>
    );
  };
  return (
    <>
      <div className="scoreboard">
        {side('red', 1)}
        {side('blue', 2)}
      </div>
      <p className="target">First to {match.settings.winningScore}, equal rounds</p>
    </>
  );
}
