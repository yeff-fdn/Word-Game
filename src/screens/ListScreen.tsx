import { useState } from 'react';
import { checkWords } from '../game/words';
import { Progress } from './Progress';
import { plural } from './text';
import { WordListEditor } from './WordListEditor';

interface Props {
  list: string;
  covered: boolean;
  wordsPerTeam: number;
  onChange: (list: string) => void;
  onShow: () => void;
  onDone: () => void;
}

export function ListScreen({ list, covered, wordsPerTeam, onChange, onShow, onDone }: Props) {
  const [checked, setChecked] = useState(false);
  const { entries, issues } = checkWords(list);
  const needed = wordsPerTeam * 2;
  const missing = Math.max(0, needed - entries.length);
  const spares = Math.max(0, entries.length - needed);

  let message = '';
  if (checked && issues.length > 0) message = 'Edit the list to continue';
  else if (checked && missing > 0) message = `${plural(missing, 'more word')} needed`;

  return (
    <main className="screen">
      <h1 tabIndex={-1}>Custom words</h1>
      <p className="subtitle">
        {wordsPerTeam} per team <span aria-hidden="true">/</span> {needed} needed
      </p>

      <WordListEditor
        label="One word or two-word phrase per line"
        list={list}
        covered={covered}
        issues={checked ? issues : []}
        minRows={6}
        onChange={onChange}
        onShow={onShow}
      />

      <div>
        <p className="counts">
          {entries.length} valid <span aria-hidden="true">/</span> {plural(spares, 'spare')}
        </p>
        <Progress done={entries.length / needed} />
      </div>
      <p className="note">
        Repeats are checked for you. Related words aren’t, so avoid pairs like Defying and Defiant. Spares cover fouls and
        tie-breaks.
      </p>

      <p className="hint" role="status">
        {message}
      </p>
      <button
        type="button"
        className="button main"
        disabled={covered}
        onClick={() => (issues.length === 0 && missing === 0 ? onDone() : setChecked(true))}
      >
        Check list
      </button>
      <button type="button" className="text-button centred" onClick={onDone}>
        Back to settings
      </button>
    </main>
  );
}
