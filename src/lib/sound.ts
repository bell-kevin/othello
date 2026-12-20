/**
 * Small sounds made on the fly with the Web Audio API, so the game ships no
 * audio files. Nothing plays until the player has touched the page.
 */
let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

/** A soft wooden click: a short burst of filtered noise over a low thump. */
export function playPlace(flips: number): void {
  const ac = audio();
  if (!ac) return;
  const now = ac.currentTime;
  const length = Math.floor(ac.sampleRate * 0.06);
  const buffer = ac.createBuffer(1, length, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 3;
  const noise = ac.createBufferSource();
  noise.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 1800;
  filter.Q.value = 0.9;
  const gain = ac.createGain();
  gain.gain.value = 0.5;
  noise.connect(filter).connect(gain).connect(ac.destination);
  noise.start(now);

  const thump = ac.createOscillator();
  thump.type = 'sine';
  thump.frequency.setValueAtTime(190, now);
  thump.frequency.exponentialRampToValueAtTime(90, now + 0.08);
  const tg = ac.createGain();
  tg.gain.setValueAtTime(0.35, now);
  tg.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
  thump.connect(tg).connect(ac.destination);
  thump.start(now);
  thump.stop(now + 0.13);

  // A faint tick for each flipped disc.
  for (let i = 0; i < Math.min(flips, 8); i++) {
    const t = now + 0.09 + i * 0.045;
    const o = ac.createOscillator();
    o.type = 'triangle';
    o.frequency.value = 900 + i * 40;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.06, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    o.connect(g).connect(ac.destination);
    o.start(t);
    o.stop(t + 0.06);
  }
}

/** Two falling notes for a pass. */
export function playPass(): void {
  chime([660, 440], 0.12);
}

/** A short rising or falling phrase at the end of the game. */
export function playGameOver(happy: boolean): void {
  chime(happy ? [523, 659, 784, 1047] : [523, 466, 392], 0.14);
}

function chime(freqs: number[], step: number): void {
  const ac = audio();
  if (!ac) return;
  const now = ac.currentTime;
  freqs.forEach((f, i) => {
    const t = now + i * step;
    const o = ac.createOscillator();
    o.type = 'sine';
    o.frequency.value = f;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.15, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + step * 1.8);
    o.connect(g).connect(ac.destination);
    o.start(t);
    o.stop(t + step * 2);
  });
}
