import type { CSSProperties } from 'react';

export function Progress({ done }: { done: number }) {
  return <span className="progress" aria-hidden="true" style={{ '--done': Math.min(1, done) } as CSSProperties} />;
}
