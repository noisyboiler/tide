import type { Bg } from "../components/RotatingBackground";

export const kmBetween = (a: [number, number], b: [number, number]) => {
  const rad = Math.PI / 180;
  const dLat = (b[0] - a[0]) * rad;
  const dLon = (b[1] - a[1]) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dLon / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
};

export function nearestPhoto(list: Bg[], lat: number, lon: number, maxKm = 25): Bg | null {
  let best: Bg | null = null;
  let bestKm = maxKm;
  for (const b of list) {
    if (typeof b.lat !== "number" || typeof b.lon !== "number") continue;
    const d = kmBetween([lat, lon], [b.lat, b.lon]);
    if (d <= bestKm) {
      best = b;
      bestKm = d;
    }
  }
  return best;
}

export const gridKey = (lat: number, lon: number, grid: number) =>
  `${(Math.floor(lat / grid) * grid).toFixed(1)},${(Math.floor(lon / grid) * grid).toFixed(1)}`;
