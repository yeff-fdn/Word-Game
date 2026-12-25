import { useState } from 'react';
import { playAlarm, prepareAlarm } from '../device/alarm';
import { checkSettings, type SettingsDraft } from '../game/settings';
import type { Settings } from '../game/types';
import { checkWords, type Entry } from '../game/words';
import { plural } from './text';

interface Props {
  draft: SettingsDraft;
  list: string;
  onEdit: (patch: Partial<SettingsDraft>) => void;
  onOpenList: () => void;
  onStart: (settings: Settings, entries: Entry[]) => void;
}

export function SetupScreen({ draft, list, onEdit, onOpenList, onStart }: Props) {
  const [soundFailed, setSoundFailed] = useState(false);
  const { errors, settings, roundSeconds, wordsPerTeam } = checkSettings(draft);
  const { entries, issues } = checkWords(list);
  const needed = (wordsPerTeam ?? 0) * 2;
  const missing = needed - entries.length;

  let wordStatus = `${needed} needed`;
  if (wordsPerTeam === null) wordStatus = 'Set words per team first';
  else if (issues.length > 0) wordStatus = `${plural(issues.length, 'line')} to fix`;
  else if (missing <= 0) wordStatus = `${entries.length} ready / ${plural(-missing, 'spare')}`;
  else if (entries.length > 0) wordStatus = `${entries.length} ready / ${missing} more needed`;

  const wordsReady = wordsPerTeam !== null && issues.length === 0 && missing <= 0;
  let hint = 'Red plays first';
  if (!settings) hint = 'Fix the highlighted settings to start';
  else if (!wordsReady) hint = 'Enter the words to start';

  const testSound = async () => {
    const ready = await prepareAlarm();
    setSoundFailed(!ready);
    playAlarm();
  };

  const field = (name: keyof SettingsDraft, label: string, unit?: string) => (
    <div className="field">
      <label className="field-label" htmlFor={name}>
        {label}
      </label>
      <div className="input">
        <input
          id={name}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          maxLength={4}
          value={draft[name]}
          aria-invalid={errors[name] !== undefined}
          aria-describedby={errors[name] ? `${name}-error` : undefined}
          onChange={(event) => onEdit({ [name]: event.target.value })}
        />
        {unit && <span aria-hidden="true">{unit}</span>}
      </div>
      {errors[name] && (
        <p className="field-error" id={`${name}-error`}>
          {errors[name]}
        </p>
      )}
    </div>
  );

  return (
    <main className="screen">
      <h1 tabIndex={-1}>New game</h1>
      <div className="teams">
        <p className="team-chip red">
          <span>1</span> Red
        </p>
        <p className="team-chip blue">
          <span>2</span> Blue
        </p>
      </div>

      <div className="fields">
        {field('wordsPerTeam', 'Words per team')}
        {field('winningScore', 'Score to reach')}
        {field('roundSeconds', 'Round time', 'sec')}
        <p className="field-note">
          {roundSeconds === null ? 'Steals and bonuses last half the round.' : `Steals and bonuses last ${roundSeconds / 2} seconds.`}
        </p>
      </div>

      <div className="row-card">
        <div>
          <p className="row-title">Words</p>
          <p className={issues.length > 0 ? 'row-detail bad' : 'row-detail'}>{wordStatus}</p>
        </div>
        <button type="button" className="text-button" disabled={wordsPerTeam === null} onClick={onOpenList}>
          {list.trim() === '' ? 'Enter words' : 'Edit words'}
        </button>
      </div>

      <div className="row-card">
        <div>
          <p className="row-title">Alarm</p>
          <p className="row-detail" role="status">
            {soundFailed && 'No sound here. “Time’s up” will still show.'}
          </p>
        </div>
        <button type="button" className="text-button" onClick={() => void testSound()}>
          Test sound
        </button>
      </div>

      <p className="hint">{hint}</p>
      <button
        type="button"
        className="button navy"
        disabled={!settings || !wordsReady}
        onClick={() => settings && onStart(settings, entries)}
      >
        Start
      </button>
    </main>
  );
}
