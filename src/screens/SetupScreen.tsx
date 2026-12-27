import { useState } from 'react';
import { playAlarm, prepareAlarm } from '../device/alarm';
import { checkSettings, DEFAULT_NAMES, LIMITS, MAX_NAME_LENGTH, type SettingsDraft } from '../game/settings';
import type { Settings, Team } from '../game/types';
import { checkWords, type Entry } from '../game/words';
import { Logo } from './Logo';
import { Progress } from './Progress';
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
  const { errors, settings, names, roundSeconds, wordsPerTeam, highestScore } = checkSettings(draft);
  const { entries, issues } = checkWords(list);
  const needed = (wordsPerTeam ?? 0) * 2;
  const missing = needed - entries.length;

  let wordStatus = `${needed} needed`;
  if (wordsPerTeam === null) wordStatus = 'Set words per team first';
  else if (issues.length > 0) wordStatus = `${plural(issues.length, 'line')} to fix`;
  else if (missing <= 0) wordStatus = `${entries.length} ready / ${plural(-missing, 'spare')}`;
  else if (entries.length > 0) wordStatus = `${entries.length} ready / ${missing} more needed`;

  const wordsReady = wordsPerTeam !== null && issues.length === 0 && missing <= 0;
  let hint = `First up: ${names.red}`;
  if (!settings) hint = 'Fix the highlighted settings to start';
  else if (!wordsReady) hint = 'Enter the words to start';

  const testSound = async () => {
    const ready = await prepareAlarm();
    setSoundFailed(!ready);
    playAlarm();
  };

  const error = (name: keyof SettingsDraft) =>
    errors[name] && (
      <p className="field-error" id={`${name}-error`}>
        {errors[name]}
      </p>
    );
  const errorProps = (name: keyof SettingsDraft) => ({
    'aria-invalid': errors[name] !== undefined,
    'aria-describedby': errors[name] ? `${name}-error` : undefined,
  });

  const team = (side: Team, key: 'redName' | 'blueName') => (
    <div className={`team ${side}`}>
      <label htmlFor={key}>{DEFAULT_NAMES[side]} name</label>
      <input
        id={key}
        type="text"
        autoComplete="off"
        autoCapitalize="words"
        spellCheck={false}
        enterKeyHint="done"
        maxLength={MAX_NAME_LENGTH}
        placeholder={DEFAULT_NAMES[side]}
        value={draft[key]}
        {...errorProps(key)}
        onChange={(event) => onEdit({ [key]: event.target.value })}
      />
      {error(key)}
    </div>
  );

  const number = (
    name: 'wordsPerTeam' | 'winningScore' | 'roundSeconds',
    label: string,
    { min, max, step = 1, note }: { min: number; max: number; step?: number; note?: string },
  ) => {
    const typed = /^\d+$/.test(draft[name].trim()) ? Number(draft[name]) : min;
    const change = (next: number) => onEdit({ [name]: String(Math.min(max, Math.max(min, next))) });
    return (
      <div className="setting">
        <div>
          <label htmlFor={name}>{label}</label>
          {note && <p className="setting-note">{note}</p>}
        </div>
        <div className="stepper">
          <button
            type="button"
            aria-label={`Less: ${label}`}
            disabled={typed <= min}
            onClick={() => change((Math.ceil(typed / step) - 1) * step)}
          >
            −
          </button>
          <input
            id={name}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            maxLength={4}
            value={draft[name]}
            {...errorProps(name)}
            onChange={(event) => onEdit({ [name]: event.target.value })}
          />
          <button
            type="button"
            aria-label={`More: ${label}`}
            disabled={typed >= max}
            onClick={() => change((Math.floor(typed / step) + 1) * step)}
          >
            +
          </button>
        </div>
        {error(name)}
      </div>
    );
  };

  return (
    <main className="screen setup">
      <h1 tabIndex={-1} className="visually-hidden">
        New game
      </h1>
      <Logo />

      <div className="teams">
        {team('red', 'redName')}
        <span className="versus" aria-hidden="true">
          VS
        </span>
        {team('blue', 'blueName')}
      </div>

      <div className="panel">
        {number('wordsPerTeam', 'Words per team', LIMITS.wordsPerTeam)}
        {number('winningScore', 'Score to reach', { min: 1, max: highestScore })}
        {number('roundSeconds', 'Round time', {
          ...LIMITS.roundSeconds,
          step: 5,
          note: roundSeconds === null ? 'Steals and bonuses last half the round.' : `Steals and bonuses last ${roundSeconds / 2} seconds.`,
        })}
      </div>

      <div className="panel">
        <div className="setting">
          <div>
            <p className="setting-title">Words</p>
            <p className={issues.length > 0 ? 'setting-note bad' : 'setting-note'}>{wordStatus}</p>
          </div>
          <button type="button" className="button small" disabled={wordsPerTeam === null} onClick={onOpenList}>
            {list.trim() === '' ? 'Enter words' : 'Edit words'}
          </button>
          <Progress done={needed ? entries.length / needed : 0} />
        </div>
        <div className="setting">
          <div>
            <p className="setting-title">Alarm</p>
            <p className="setting-note" role="status">
              {soundFailed && 'No sound here. “Time’s up” will still show.'}
            </p>
          </div>
          <button type="button" className="button small" onClick={() => void testSound()}>
            Test sound
          </button>
        </div>
      </div>

      <p className="hint">{hint}</p>
      <button
        type="button"
        className="button main"
        disabled={!settings || !wordsReady}
        onClick={() => settings && onStart(settings, entries)}
      >
        Start
      </button>
    </main>
  );
}
