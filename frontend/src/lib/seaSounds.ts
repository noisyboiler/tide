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

function whiteNoise(c: AudioContext) {
  const len = c.sampleRate * 3;
  const buf = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }
  const src = c.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  return src;
}

export interface SeaWeather { rain: number; wind: number; thunder: boolean }

// One independent sea: calm (wave ~0) is slow and soft, rough (wave 3 m+) is quicker and fuller.
export function makeSea() {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let nodes: AudioScheduledSourceNode[] = [];
  let lfos: OscillatorNode[] = [];
  let filters: BiquadFilterNode[] = [];
  let rainGain: GainNode | null = null;
  let windGain: GainNode | null = null;
  let thunderTimer: ReturnType<typeof setTimeout> | null = null;
  let patterTimer: ReturnType<typeof setInterval> | null = null;
  let tick: AudioBuffer | null = null;
  let wx: SeaWeather = { rain: 0, wind: 0, thunder: false };
  const layers = (c: AudioContext, out: AudioNode) => {
    const rain = whiteNoise(c), hp = c.createBiquadFilter(), lp = c.createBiquadFilter();
    hp.type = "highpass"; hp.frequency.value = 1800;
    lp.type = "lowpass"; lp.frequency.value = 8000;
    rainGain = c.createGain(); rainGain.gain.value = 0;
    rain.connect(hp).connect(lp).connect(rainGain).connect(out);
    const wind = brownNoise(c), bp = c.createBiquadFilter();
    bp.type = "bandpass"; bp.frequency.value = 500; bp.Q.value = 0.8;
    windGain = c.createGain(); windGain.gain.value = 0;
    const gust = c.createOscillator(), gustDepth = c.createGain();
    gust.frequency.value = 0.07; gustDepth.gain.value = 260;
    gust.connect(gustDepth).connect(bp.frequency);
    wind.connect(bp).connect(windGain).connect(out);
    rain.start(); wind.start(); gust.start();
    nodes.push(rain, wind, gust);
  };
  const rumble = () => {
    if (!ctx || !master || !wx.thunder) return;
    const c = ctx, n = brownNoise(c), lp = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime;
    lp.type = "lowpass"; lp.frequency.value = 140;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.9, t + 0.4);
    g.gain.exponentialRampToValueAtTime(0.001, t + 6);
    n.connect(lp).connect(g).connect(master);
    n.start(t); n.stop(t + 6.5);
    thunderTimer = setTimeout(rumble, 18000 + Math.random() * 25000);
  };
  const patter = () => {
    if (!ctx || !master || wx.rain <= 0) return;
    const c = ctx, out = master, now = c.currentTime;
    if (!tick) {
      tick = c.createBuffer(1, Math.round(c.sampleRate * 0.03), c.sampleRate);
      const d = tick.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (c.sampleRate * 0.004));
    }
    const rate = 4 + 90 * wx.rain ** 1.5;
    let at = now + Math.random() * 0.02;
    while ((at += -Math.log(1 - Math.random()) / rate) < now + 0.12) {
      const src = c.createBufferSource(), bp = c.createBiquadFilter(), g = c.createGain(), pan = c.createStereoPanner();
      src.buffer = tick;
      src.playbackRate.value = 0.7 + Math.random() * 0.9;
      bp.type = "bandpass"; bp.frequency.value = 1500 + Math.random() * 5000; bp.Q.value = 1.5 + Math.random() * 3;
      g.gain.value = (0.04 + Math.random() * 0.12) * (0.5 + wx.rain * 0.7);
      pan.pan.value = Math.random() * 1.6 - 0.8;
      src.connect(bp).connect(g).connect(pan).connect(out);
      src.start(at);
    }
  };
  const applyWeather = () => {
    if (!ctx || !rainGain || !windGain) return;
    const t = ctx.currentTime;
    rainGain.gain.setTargetAtTime(wx.rain ** 1.3 * 0.2, t, 2);
    if (patterTimer) { clearInterval(patterTimer); patterTimer = null; }
    if (wx.rain > 0) patterTimer = setInterval(patter, 100);
    windGain.gain.setTargetAtTime(wx.wind * 0.5, t, 2);
    if (thunderTimer) { clearTimeout(thunderTimer); thunderTimer = null; }
    if (wx.thunder) thunderTimer = setTimeout(rumble, 4000);
  };
  const setWeather = (w: SeaWeather) => { wx = w; applyWeather(); };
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
    layers(ctx, master);
    applyWeather();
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
    master = null; nodes = []; lfos = []; filters = []; rainGain = null; windGain = null;
    if (thunderTimer) { clearTimeout(thunderTimer); thunderTimer = null; }
    if (patterTimer) { clearInterval(patterTimer); patterTimer = null; }
    m.gain.cancelScheduledValues(c.currentTime);
    m.gain.setValueAtTime(m.gain.value, c.currentTime);
    m.gain.linearRampToValueAtTime(0, c.currentTime + 1.2);
    setTimeout(() => { old.forEach((n) => n.stop()); m.disconnect(); }, 1400);
  };
  return { start, update, stop, setWeather };
}

const shared = makeSea();
export const startSea = () => shared.start();
export const stopSea = () => shared.stop();
