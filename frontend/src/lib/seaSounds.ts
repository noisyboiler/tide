let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let nodes: AudioScheduledSourceNode[] = [];

function brownNoise(c: AudioContext) {
  const len = c.sampleRate * 4;
  const buf = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let last = 0;
    for (let i = 0; i < len; i++) {
      last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
      d[i] = last * 3.5;
    }
  }
  const src = c.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  return src;
}

function swell(c: AudioContext, out: AudioNode, rate: number, depth: number, freq: number) {
  const noise = brownNoise(c);
  const filter = c.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = freq;
  const gain = c.createGain();
  gain.gain.value = 0.5;
  const lfo = c.createOscillator();
  lfo.frequency.value = rate;
  const lfoGain = c.createGain();
  lfoGain.gain.value = depth;
  lfo.connect(lfoGain).connect(gain.gain);
  const fLfo = c.createGain();
  fLfo.gain.value = freq * 0.6;
  lfo.connect(fLfo).connect(filter.frequency);
  noise.connect(filter).connect(gain).connect(out);
  noise.start();
  lfo.start();
  nodes.push(noise, lfo);
}

export function startSea() {
  if (master) return;
  ctx = ctx || new AudioContext();
  ctx.resume().catch(() => {});
  master = ctx.createGain();
  master.gain.setValueAtTime(0, ctx.currentTime);
  master.gain.linearRampToValueAtTime(0.35, ctx.currentTime + 3);
  master.connect(ctx.destination);
  swell(ctx, master, 0.09, 0.45, 650);
  swell(ctx, master, 0.055, 0.35, 380);
}

export function stopSea() {
  if (!ctx || !master) return;
  const m = master;
  const old = nodes;
  master = null;
  nodes = [];
  m.gain.cancelScheduledValues(ctx.currentTime);
  m.gain.setValueAtTime(m.gain.value, ctx.currentTime);
  m.gain.linearRampToValueAtTime(0, ctx.currentTime + 1.2);
  setTimeout(() => {
    old.forEach((n) => n.stop());
    m.disconnect();
  }, 1400);
}
