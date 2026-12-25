import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, vi } from 'vitest';
import { App } from '../src/App';

/** Counts the beeps that were really scheduled: three per alarm. */
export const audio = { beeps: 0, allowed: true };
export const wakeLock = { allowed: true, held: 0 };

const node = () => {
  const self = {
    connect: () => self,
    gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
    frequency: { value: 0 },
    start: () => void audio.beeps++,
    stop() {},
  };
  return self;
};

class FakeAudioContext {
  currentTime = 0;
  destination = {};
  get state() { return audio.allowed ? 'running' : 'suspended'; }
  async resume() {}
  createOscillator = node;
  createGain = node;
}

export function setVisibility(value: 'visible' | 'hidden') {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => value });
  document.dispatchEvent(new Event('visibilitychange'));
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('AudioContext', FakeAudioContext);
  vi.stubGlobal('scrollTo', () => {});
  Object.assign(audio, { beeps: 0, allowed: true });
  Object.assign(wakeLock, { allowed: true, held: 0 });
  Object.defineProperty(navigator, 'wakeLock', {
    configurable: true,
    value: {
      request: async () => {
        if (!wakeLock.allowed) throw new Error('refused');
        wakeLock.held++;
        return { addEventListener() {}, release: async () => void wakeLock.held-- };
      },
    },
  });
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
  sessionStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  setVisibility('visible');
});

export const open = () => render(<StrictMode><App /></StrictMode>);

/** Advances the clock and lets promises and effects settle. */
export const wait = (seconds: number) => act(async () => void (await vi.advanceTimersByTimeAsync(seconds * 1000)));

/** A tap with no pause before it, as a double tap would be. */
export const tapNow = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));

/** A normal tap: comes after the screen has been up for a moment. */
export async function tap(name: string | RegExp) {
  await wait(0.5);
  tapNow(name);
  await wait(0);
}

export const type = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

export const LIST = /per line/;

export async function start(words: string[], settings: Record<string, string> = {}) {
  open();
  for (const [label, value] of Object.entries(settings)) type(label, value);
  await tap(/(Enter|Edit) words/);
  type(LIST, words.join('\n'));
  await tap('Check list');
  await tap('Start');
}

export const heading = () => screen.getByRole('heading', { level: 1 }).textContent;
export const scores = () => [...document.querySelectorAll('.score .visually-hidden')].map((side) => side.textContent);
export const shownWord = () => document.querySelector('.word')?.textContent ?? null;
export const clock = () => document.querySelector('.clock')?.textContent;
export const spoken = () => [...document.querySelectorAll('[role="status"]')].map((region) => region.textContent).join(' ');

export function words(count: number): string[] {
  return Array.from({ length: count }, (_, i) => `Zebra${String.fromCharCode(97 + Math.floor(i / 26), 97 + (i % 26))}`);
}
