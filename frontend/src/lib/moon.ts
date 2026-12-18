const SYNODIC = 29.530588853;
const NEW_MOON_2000 = Date.UTC(2000, 0, 6, 18, 14);
const NAMES = ["new moon", "waxing crescent", "first quarter", "waxing gibbous", "full moon", "waning gibbous", "last quarter", "waning crescent"];

export function moonTonight(date = new Date()) {
  const evening = new Date(date);
  evening.setHours(22, 0, 0, 0);
  const days = (evening.getTime() - NEW_MOON_2000) / 86400000;
  const phase = (((days % SYNODIC) + SYNODIC) % SYNODIC) / SYNODIC;
  const lit = (1 - Math.cos(2 * Math.PI * phase)) / 2;
  return { phase, lit, name: NAMES[Math.round(phase * 8) % 8] };
}

export function moonPath(phase: number, r = 5, c = 6) {
  const lit = (1 - Math.cos(2 * Math.PI * phase)) / 2;
  const right = phase < 0.5;
  const rx = Math.abs(1 - 2 * lit) * r;
  const outer = right ? 1 : 0;
  const inner = lit < 0.5 ? (right ? 0 : 1) : (right ? 1 : 0);
  return `M${c},${c - r} A${r},${r} 0 0 ${outer} ${c},${c + r} A${rx},${r} 0 0 ${inner} ${c},${c - r} Z`;
}
