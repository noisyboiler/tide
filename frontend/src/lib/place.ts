import { useEffect, useState } from "react";

const cache = new Map<string, Promise<string>>();
const regionName = (code: string) => {
  try {
    return new Intl.DisplayNames(["en"], { type: "region" }).of(code) || code;
  } catch {
    return code;
  }
};

export function placeName(lat: number, lon: number): Promise<string> {
  const key = `${lat.toFixed(2)},${lon.toFixed(2)}`;
  if (!cache.has(key)) {
    const url = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat.toFixed(2)}&longitude=${lon.toFixed(2)}&localityLanguage=en`;
    cache.set(key, fetch(url).then((r) => r.json()).then((d) => {
      const parts = [d.city || d.locality, d.principalSubdivision, d.countryCode ? regionName(d.countryCode) : d.countryName]
        .filter((p: string | undefined) => p && p.trim());
      return parts.filter((p: string, i: number) => parts.indexOf(p) === i).join(", ");
    }).catch(() => ""));
  }
  return cache.get(key) as Promise<string>;
}

export function usePlaceName(lat?: number, lon?: number) {
  const [name, setName] = useState("");
  useEffect(() => {
    setName("");
    if (typeof lat === "number" && typeof lon === "number") placeName(lat, lon).then(setName);
  }, [lat, lon]);
  return name;
}
