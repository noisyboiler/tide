import { useEffect, useState } from "react";

export interface FocusPlace { name: string; area: string; lat: number; lon: number; slug?: string; photo?: string | null; photos?: string[]; safety?: { level: "danger" | "warn" | "ok" | "unknown"; text: string } | null }

let focus: FocusPlace | null = null;
const listeners = new Set<(f: FocusPlace | null) => void>();

export const setFocusPlace = (f: FocusPlace | null) => {
  focus = f;
  listeners.forEach((l) => l(f));
};

export function useFocusPlace() {
  const [f, setF] = useState(focus);
  useEffect(() => {
    listeners.add(setF);
    return () => {
      listeners.delete(setF);
    };
  }, []);
  return f;
}
