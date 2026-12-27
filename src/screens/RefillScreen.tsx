import { useState, type ReactNode } from 'react';
import type { Match } from '../game/types';
import { checkWords, type Entry } from '../game/words';
import { PlayedWord } from './PlayedWord';
import { Scoreboard } from './Scoreboard';
import { attemptLabel, describeOutcome, plural, TEAM } from './text';
import { WordListEditor } from './WordListEditor';

interface Props {
  match: Match;
  list: string;
  covered: boolean;
  notice: ReactNode;
  onChange: (list: string) => void;
  onShow: () => void;
  onAdd: (entries: Entry[]) => void;
  onAskUndo: () => void;
  onAskEnd: () => void;
}

export function RefillScreen({ match, list, covered, notice, onChange, onShow, onAdd, onAskUndo, onAskEnd }: Props) {
  const [checked, setChecked] = useState(false);
  const { missing, reason } = match.refill!;
  const { entries, issues } = checkWords(list, Object.values(match.cards));
  const short = missing - entries.length;
  const spares = match.reserve.length;

  let message = 'Scores saved. Timer stopped.';
  if (checked && issues.length > 0) message = 'Edit the list to continue';
  else if (checked && short > 0) message = `${plural(short, 'more word')} needed`;

  return (
    <main className="screen">
      <Scoreboard match={match} />
      <h1 tabIndex={-1}>Add words</h1>
      <p className="subtitle blue">
        {reason === 'sudden' ? attemptLabel(match) : `${TEAM[match.attempt.active]} / ${attemptLabel(match)}`}
      </p>
      <p className="reason">
        <strong>
          {describeOutcome(match.outcome)} {missing === 1 ? 'One more word needed.' : 'Two more words needed.'}
        </strong>
        <PlayedWord match={match} />
        {spares > 0 && <span>{spares === 1 ? 'One spare is available.' : `${spares} spares are available.`}</span>}
      </p>

      <WordListEditor
        label="One word or two-word phrase per line"
        list={list}
        covered={covered}
        issues={checked ? issues : []}
        minRows={3}
        onChange={onChange}
        onShow={onShow}
      />

      <p className="hint" role="status">
        {message}
      </p>
      <button
        type="button"
        className="button navy"
        disabled={covered}
        onClick={() => (issues.length === 0 && short <= 0 ? onAdd(entries) : setChecked(true))}
      >
        Check and continue
      </button>
      <div className="footer">
        <button type="button" className="text-button" onClick={onAskUndo}>
          Undo last result
        </button>
        <button type="button" className="text-button" onClick={onAskEnd}>
          End game
        </button>
      </div>
      {notice}
    </main>
  );
}
