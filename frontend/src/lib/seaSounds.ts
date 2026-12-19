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

// One independent sea: calm (wave ~0) is slow and soft, rough (wave 3 m+) is quicker and fuller.
export function makeSea() {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let nodes: AudioScheduledSourceNode[] = [];
  let lfos: OscillatorNode[] = [];
  let filters: BiquadFilterNode[] = [];
  const shape = (wave: number, loud: number) => {
    const k = Math.min(Math.max(wave, 0), 3) / 3;
    return { gain: loud * (0.45 + 0.55 * k), rate: 1 + 0.9 * k, freq: 0.75 + 0.7 * k };
  };
  const swell = (c: AudioContext, out: AudioNode, rate: number, depth: number, freq: number) => {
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
    lfos.push(lfo);
    filters.push(filter);
  };
  const BASE = [[0.09, 0.45, 650], [0.055, 0.35, 380]] as const;
  const start = (wave = 1, loud = 0.35) => {
    if (master) return;
    ctx = ctx || new AudioContext();
    ctx.resume().catch(() => {});
    const s = shape(wave, loud);
    master = ctx.createGain();
    master.gain.setValueAtTime(0, ctx.currentTime);
    master.gain.linearRampToValueAtTime(s.gain, ctx.currentTime + 3);
    master.connect(ctx.destination);
    BASE.forEach(([r, d, f]) => swell(ctx!, master!, r * s.rate, d, f * s.freq));
  };
  const update = (wave: number, loud = 0.35) => {
    if (!ctx || !master) return start(wave, loud);
    const s = shape(wave, loud), t = ctx.currentTime;
    master.gain.setTargetAtTime(s.gain, t, 1.5);
    lfos.forEach((l, i) => l.frequency.setTargetAtTime(BASE[i][0] * s.rate, t, 2));
    filters.forEach((f, i) => f.frequency.setTargetAtTime(BASE[i][2] * s.freq, t, 2));
  };
  const stop = () => {
    if (!ctx || !master) return;
    const m = master, old = nodes, c = ctx;
    master = null; nodes = []; lfos = []; filters = [];
    m.gain.cancelScheduledValues(c.currentTime);
    m.gain.setValueAtTime(m.gain.value, c.currentTime);
    m.gain.linearRampToValueAtTime(0, c.currentTime + 1.2);
    setTimeout(() => { old.forEach((n) => n.stop()); m.disconnect(); }, 1400);
  };
  return { start, update, stop };
}

const shared = makeSea();
export const startSea = () => shared.start();
export const stopSea = () => shared.stop();
