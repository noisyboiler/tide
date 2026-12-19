import { useSyncExternalStore } from "react";

import type { SeaWeather } from "./seaSounds";

let state = { playing: false, wave: null as number | null, weather: null as SeaWeather | null };
const subs = new Set<() => void>();
const set = (s: Partial<typeof state>) => { state = { ...state, ...s }; subs.forEach((f) => f()); };
const sub = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };

export const setSeaSounds = (playing: boolean) => set({ playing });
export const setSeaWave = (wave: number | null) => set({ wave });
export const useSeaSounds = () => useSyncExternalStore(sub, () => state.playing);
export const useSeaWave = () => useSyncExternalStore(sub, () => state.wave);
export const setSeaWeather = (weather: SeaWeather | null) => set({ weather });
export const useSeaWeather = () => useSyncExternalStore(sub, () => state.weather);
