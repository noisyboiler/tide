import { useSyncExternalStore } from "react";

let state = { playing: false, wave: null as number | null };
const subs = new Set<() => void>();
const set = (s: Partial<typeof state>) => { state = { ...state, ...s }; subs.forEach((f) => f()); };
const sub = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };

export const setEigengrau = (playing: boolean) => set({ playing });
export const setSeaWave = (wave: number | null) => set({ wave });
export const useEigengrau = () => useSyncExternalStore(sub, () => state.playing);
export const useSeaWave = () => useSyncExternalStore(sub, () => state.wave);
