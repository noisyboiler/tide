import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, errMsg, TideSpot } from "./api";
import { useAuth } from "./auth";

const KEY = "tide:spots";
const readLocal = (): TideSpot[] => JSON.parse(localStorage.getItem(KEY) || "[]");
const same = (a: TideSpot, b: { lat: number; lon: number }) => Math.abs(a.lat - b.lat) < 1e-4 && Math.abs(a.lon - b.lon) < 1e-4;
const round = (s: TideSpot): TideSpot => ({ ...s, lat: Math.round(s.lat * 1e4) / 1e4, lon: Math.round(s.lon * 1e4) / 1e4 });

export function useTideSpots() {
  const { user, setUser } = useAuth();
  const [local, setLocal] = useState<TideSpot[]>(readLocal);
  useEffect(() => {
    if (!user) setLocal(readLocal());
  }, [user]);
  const spots = user ? user.tide_spots || [] : local;

  const isPinned = (p: { lat: number; lon: number }) => spots.some((s) => same(s, round({ name: "", area: "", ...p })));
  const toggle = async (p: TideSpot) => {
    const spot = round(p);
    const pinned = isPinned(spot);
    if (!user) {
      if (!pinned && local.length >= 12) return toast.error("You can pin up to 12 tide spots");
      const next = pinned ? local.filter((s) => !same(s, spot)) : [...local, spot];
      localStorage.setItem(KEY, JSON.stringify(next));
      return setLocal(next);
    }
    try {
      const r = await api<{ tide_spots: TideSpot[] }>(pinned ? "/me/tide-spots/remove" : "/me/tide-spots", { method: "POST", json: pinned ? { lat: spot.lat, lon: spot.lon } : spot });
      setUser({ ...user, tide_spots: r.tide_spots });
    } catch (e) {
      toast.error(errMsg(e));
    }
  };
  return { spots, isPinned, toggle };
}
