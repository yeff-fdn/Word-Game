import { useRef, type CSSProperties } from 'react';
import { removeLine, type Issue } from '../game/words';

const MAX_SHOWN = 4;

interface Props {
  label: string;
  list: string;
  covered: boolean;
  /** Empty until the referee asks for a check. */
  issues: Issue[];
  minRows: number;
  onChange: (list: string) => void;
  onShow: () => void;
}

export function WordListEditor({ label, list, covered, issues, minRows, onChange, onShow }: Props) {
  const lines = useRef<HTMLDivElement>(null);

  if (covered) {
    return (
      <div className="list-cover">
        <p className="card-title">List hidden</p>
        <p>Check that no player can see the screen.</p>
        <button type="button" className="button outline" onClick={onShow}>
          Show list
        </button>
      </div>
    );
  }

  const flagged = new Set(issues.map((issue) => issue.line));
  const count = list.split('\n').length;
  const rows = Math.min(Math.max(count, minRows), 10);

  return (
    <>
      <label className="field-label" htmlFor="word-list">
        {label}
      </label>
      <div className="editor" style={{ '--rows': rows } as CSSProperties}>
        <div className="editor-lines" ref={lines} aria-hidden="true">
          {Array.from({ length: count }, (_, index) => (
            <div key={index} className={flagged.has(index + 1) ? 'flagged' : undefined}>
              {index + 1}
            </div>
          ))}
        </div>
        <textarea
          id="word-list"
          value={list}
          wrap="off"
          autoCapitalize="words"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          translate="no"
          data-gramm="false"
          aria-invalid={issues.length > 0}
          aria-describedby={issues.length > 0 ? 'list-issues' : undefined}
          onChange={(event) => onChange(event.target.value)}
          onScroll={(event) => {
            if (lines.current) lines.current.style.transform = `translateY(${-event.currentTarget.scrollTop}px)`;
          }}
        />
      </div>
      {issues.length > 0 && (
        <ul className="issues" id="list-issues">
          {issues.slice(0, MAX_SHOWN).map((issue) => (
            <li key={issue.line}>
              <div>
                <strong>Line {issue.line} needs changing</strong>
                <p>{issue.message}</p>
              </div>
              <button
                type="button"
                className="text-button"
                aria-label={`Remove line ${issue.line}`}
                onClick={() => onChange(removeLine(list, issue.line))}
              >
                Remove
              </button>
            </li>
          ))}
          {issues.length > MAX_SHOWN && <li>And {issues.length - MAX_SHOWN} more to fix.</li>}
        </ul>
      )}
    </>
  );
}
