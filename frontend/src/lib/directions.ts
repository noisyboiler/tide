export const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

export function directionsUrl(lat: number, lon: number, name: string, mode: "drive" | "walk" | "transit" = "drive") {
  if (isIos()) return `https://maps.apple.com/?daddr=${lat},${lon}&q=${encodeURIComponent(name)}&dirflg=${mode === "walk" ? "w" : mode === "transit" ? "r" : "d"}`;
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}&travelmode=${mode === "walk" ? "walking" : mode === "transit" ? "transit" : "driving"}`;
}

export const duration = (min: number) => (min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ""}`);
