import type { CSSProperties } from 'react';

const PIECES = Array.from({ length: 36 }, (_, index) => {
  const spread = (index * 61) % 100;
  return {
    left: `${spread}%`,
    animationDelay: `${((index * 37) % 90) / 100}s`,
    animationDuration: `${2.4 + ((index * 53) % 160) / 100}s`,
    '--spin': `${(index % 2 ? 1 : -1) * (360 + ((index * 97) % 360))}deg`,
    '--drift': `${((index * 29) % 80) - 40}px`,
  } as CSSProperties;
});

/** One shower of paper tiles for the winners. Decoration only. */
export function Confetti() {
  return (
    <div className="confetti" aria-hidden="true">
      {PIECES.map((style, index) => (
        <span key={index} style={style} />
      ))}
    </div>
  );
}
