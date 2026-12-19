import { useSyncExternalStore } from "react";

let playing = false;
const subs = new Set<() => void>();

export const setEigengrau = (on: boolean) => { playing = on; subs.forEach((f) => f()); };
export const useEigengrau = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => playing);
