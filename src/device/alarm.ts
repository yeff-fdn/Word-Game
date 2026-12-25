let context: AudioContext | null = null;

/** Call from a tap. Browsers only allow sound that a gesture has unlocked. */
export async function prepareAlarm(): Promise<boolean> {
  try {
    context ??= new AudioContext();
    if (context.state !== 'running') await context.resume();
    return context.state === 'running';
  } catch {
    return false;
  }
}

/**
 * Three short beeps. Does nothing if sound is not ready, because notes queued on
 * a suspended context would play later, in the middle of someone else's turn.
 */
export function playAlarm(): void {
  if (context?.state !== 'running') return;
  for (let beep = 0; beep < 3; beep++) {
    const start = context.currentTime + beep * 0.28;
    const oscillator = context.createOscillator();
    const volume = context.createGain();
    oscillator.type = 'square';
    oscillator.frequency.value = 880;
    volume.gain.setValueAtTime(0.0001, start);
    volume.gain.exponentialRampToValueAtTime(0.35, start + 0.01);
    volume.gain.setValueAtTime(0.35, start + 0.17);
    volume.gain.exponentialRampToValueAtTime(0.0001, start + 0.2);
    oscillator.connect(volume).connect(context.destination);
    oscillator.start(start);
    oscillator.stop(start + 0.22);
  }
}
