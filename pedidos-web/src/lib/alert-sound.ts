/**
 * The sound of the alert of a new order.
 *
 * It is a short beep made with the Web Audio API: there is no file to
 * download and nothing to keep in sync with the rest of the app.
 *
 * The browser only lets a sound play after the person has interacted with
 * the page once, so the context is primed on the first click (see
 * `primeAlertSound`).
 */

const STORAGE_KEY = 'pedidos-alert-sound';

let context: AudioContext | null = null;

/**
 * Whether the alert of a new order makes a sound.
 *
 * The choice is kept in the browser of the person: it is a decision about
 * her own machine, not about the business.
 */
export function isAlertSoundEnabled(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) !== 'off';
  } catch {
    // The storage can be blocked (private mode, policies): the sound stays
    // on, because a silent alert is worse than an unwanted noise.
    return true;
  }
}

export function setAlertSoundEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(STORAGE_KEY, enabled ? 'on' : 'off');
  } catch {
    // Nothing to do: the choice lasts for this page only.
  }
}

function audioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (context) return context;
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctor) return null;
  try {
    context = new Ctor();
  } catch {
    context = null;
  }
  return context;
}

/**
 * Prepares the sound for the first alert.
 *
 * Browsers start the audio context suspended until the person interacts
 * with the page. This is called on the first click or key press, so the
 * beep of a new order is heard even if the person did not touch anything
 * since the panel was opened.
 */
export function primeAlertSound(): void {
  const ctx = audioContext();
  if (ctx && ctx.state === 'suspended') {
    void ctx.resume();
  }
}

/**
 * The beep of a new order: two short notes, so it is heard over the noise
 * of a bakery without being annoying.
 */
export function playAlertSound(): void {
  if (!isAlertSoundEnabled()) return;
  const ctx = audioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    void ctx.resume();
  }

  const now = ctx.currentTime;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.12, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.4);
  gain.connect(ctx.destination);

  const notes = [880, 1174];
  notes.forEach((frequency, index) => {
    const oscillator = ctx.createOscillator();
    oscillator.type = 'sine';
    oscillator.frequency.value = frequency;
    oscillator.connect(gain);
    oscillator.start(now + index * 0.12);
    oscillator.stop(now + index * 0.12 + 0.2);
  });
}
