import { useEffect, useState } from 'react';

let played = false;

/** Two halves that join into one, like the clues do. Slides together on the first visit only. */
export function Logo() {
  const [animate] = useState(() => !played);
  useEffect(() => {
    played = true;
  }, []);
  const half = (word: string, team: string) => (
    <span className={`logo-half ${team}`}>
      {[...word].map((letter) => (
        <span key={letter}>{letter}</span>
      ))}
    </span>
  );
  return (
    <div className={animate ? 'logo joining' : 'logo'} aria-hidden="true">
      {half('WORD', 'red')}
      {half('GAME', 'blue')}
    </div>
  );
}
