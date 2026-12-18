import { useEffect, useState } from "react";

const KEY = "tide:hidden";
let hidden = new Set<string>(JSON.parse(localStorage.getItem(KEY) || "[]"));
const listeners = new Set<() => void>();
const save = () => {
  localStorage.setItem(KEY, JSON.stringify([...hidden]));
  listeners.forEach((l) => l());
};

export const hideFeature = (id: string) => {
  hidden.add(id);
  save();
};
export const showAllFeatures = () => {
  hidden = new Set();
  save();
};

export function useHidden() {
  const [, tick] = useState(0);
  useEffect(() => {
    const l = () => tick((n) => n + 1);
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  }, []);
  return hidden;
}
