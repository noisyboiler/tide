import { useEffect, useState } from "react";
import { api } from "./api";

let load: Promise<Set<string>> | null = null;
let loadedAt = 0;

function fetchSlugs() {
  if (load && Date.now() - loadedAt > 10 * 60 * 1000) load = null;
  if (!load) {
    loadedAt = Date.now();
    load = api<{ slugs: string[] }>("/sewage-now").then((r) => new Set(r.slugs)).catch(() => { load = null; return new Set<string>(); });
  }
  return load;
}

export function useSewage() {
  const [s, setS] = useState<Set<string> | null>(null);
  useEffect(() => {
    let stop = false;
    const get = () => fetchSlugs().then((v) => { if (!stop) setS(v); });
    get();
    const t = setInterval(get, 10 * 60 * 1000);
    return () => { stop = true; clearInterval(t); };
  }, []);
  return s;
}
