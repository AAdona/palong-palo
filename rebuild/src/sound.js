let ctx;
export function unlock() {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  } catch {
    /* Visual feedback remains available. */
  }
}
// Start Hz, end Hz, duration, delay, waveform, relative gain.
const cues = {
  tap: [[510, 390, 0.045, 0, 'sine', 0.34]],
  join: [
    [440, 530, 0.09],
    [740, 790, 0.14, 0.07],
  ],
  leave: [
    [520, 350, 0.13],
    [330, 240, 0.11, 0.075],
  ],
  next: [
    [740, 740, 0.12],
    [988, 988, 0.2, 0.115],
  ],
  turn: [
    [880, 880, 0.14],
    [1320, 1320, 0.14, 0, 'sine', 0.55],
    [1175, 1175, 0.15, 0.15],
    [1568, 1568, 0.35, 0.31, 'triangle', 1.15],
    [2352, 2352, 0.29, 0.31, 'sine', 0.44],
  ],
  start: [
    [1460, 2370, 0.09],
    [2260, 2170, 0.21, 0.055],
    [2310, 2200, 0.18, 0.067, 'sine', 0.35],
  ],
  hit: [
    [820, 128, 0.068, 0, 'triangle', 1.4],
    [3200, 510, 0.026, 0, 'sawtooth', 0.34],
  ],
  end: [
    [523, 523, 0.18],
    [659, 659, 0.19, 0.07],
    [784, 784, 0.23, 0.14],
    [1047, 1047, 0.32, 0.23],
  ],
  error: [
    [185, 140, 0.13, 0, 'triangle'],
    [165, 113, 0.13, 0.13, 'triangle'],
  ],
  undo: [[620, 360, 0.13]],
};
export function play(type, prefs) {
  if (!prefs.sound) return;
  const pattern = { turn: [95, 65, 160], next: 45, error: 25, end: [20, 40, 25], tap: 6 }[type];
  if (pattern && navigator.vibrate) {
    try {
      navigator.vibrate(pattern);
    } catch {
      // Some embedded browsers expose vibration but disallow calling it.
    }
  }
  if (!ctx || !prefs.volume) return;
  for (const [from, to, length, delay = 0, wave = 'sine', gain = 1] of cues[type]) {
    const osc = ctx.createOscillator(),
      amp = ctx.createGain(),
      t = ctx.currentTime + delay;
    osc.type = wave;
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + length);
    amp.gain.setValueAtTime(0.00001, t);
    amp.gain.exponentialRampToValueAtTime((0.115 * gain * prefs.volume) / 100, t + 0.006);
    amp.gain.exponentialRampToValueAtTime(0.00001, t + length);
    osc.connect(amp).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + length + 0.01);
  }
}
export async function notifyTurn(body) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const options = { body, icon: '/icons/icon-192.png', tag: 'electric-turn' };
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) await reg.showNotification('You’re up next!', options);
    else new Notification('You’re up next!', options);
  } catch {
    /* The same alert is always shown in the app. */
  }
}
