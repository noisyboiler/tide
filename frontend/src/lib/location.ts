import { useEffect, useState } from "react";

export type GeoStatus = "unknown" | "prompt" | "granted" | "denied" | "unsupported";
interface GeoState { status: GeoStatus; lat?: number; lon?: number; nameLat?: number; nameLon?: number }

const ASKED_KEY = "tide:geo-asked";
let state: GeoState = { status: "unknown" };
const listeners = new Set<(s: GeoState) => void>();
const set = (s: GeoState) => {
  state = s;
  listeners.forEach((l) => l(s));
};

export function requestLocation() {
  if (!("geolocation" in navigator)) return set({ status: "unsupported" });
  localStorage.setItem(ASKED_KEY, "1");
  navigator.geolocation.getCurrentPosition(
    (p) => set({
      status: "granted",
      lat: Math.round(p.coords.latitude * 10) / 10, lon: Math.round(p.coords.longitude * 10) / 10,
      nameLat: Math.round(p.coords.latitude * 100) / 100, nameLon: Math.round(p.coords.longitude * 100) / 100,
    }),
    (e) => set({ status: e.code === e.PERMISSION_DENIED ? "denied" : "prompt" }),
    { maximumAge: 30 * 60 * 1000, timeout: 15000 },
  );
}

let started = false;
function init() {
  if (started) return;
  started = true;
  if (!("geolocation" in navigator)) return set({ status: "unsupported" });
  const perms = navigator.permissions?.query({ name: "geolocation" as PermissionName });
  if (!perms) return set({ status: "prompt" });
  perms.then((p) => {
    const apply = () => {
      if (p.state === "granted") requestLocation();
      else set({ status: p.state === "denied" ? "denied" : "prompt" });
    };
    apply();
    p.onchange = apply;
    if (p.state === "prompt" && !localStorage.getItem(ASKED_KEY)) setTimeout(requestLocation, 3000);
  }).catch(() => set({ status: "prompt" }));
}

export function useMyLocation() {
  const [s, setS] = useState(state);
  useEffect(() => {
    listeners.add(setS);
    init();
    setS(state);
    return () => {
      listeners.delete(setS);
    };
  }, []);
  return s;
}
