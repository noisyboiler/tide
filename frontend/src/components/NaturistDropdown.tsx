import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { api } from "../lib/api";
import { NaturistCam } from "./NaturistCam";

interface Spot { name: string; lat: number; lon: number; km: number | null; photo?: string; artist?: string }

export function NaturistDropdown() {
  const [items, setItems] = useState<Spot[] | null>(null);
  useEffect(() => {
    const load = (q: string) => api<{ items: Spot[] }>(`/naturist-beaches${q}`).then((r) => setItems(r.items)).catch(() => setItems([]));
    if (!navigator.geolocation) { load(""); return; }
    navigator.geolocation.getCurrentPosition((p) => load(`?lat=${p.coords.latitude.toFixed(2)}&lon=${p.coords.longitude.toFixed(2)}`), () => load(""), { timeout: 6000, maximumAge: 600000 });
  }, []);
  return (
    <div data-testid="secret-naturist-results" className="tide-rise absolute left-0 top-full z-50 mt-2 w-[min(420px,88vw)] overflow-hidden rounded-2xl border border-[#FDBA74]/40 bg-[#070F18]/95 backdrop-blur-xl">
      <p className="px-4 pt-3 font-mono text-[10px] uppercase tracking-[0.25em] text-[#FDBA74]">psst… naturist beaches</p>
      {items === null ? <p className="flex items-center gap-2 px-4 py-3 font-mono text-[11px] text-[#8BA2B9]"><Loader2 size={12} className="animate-spin" /> finding them…</p>
        : !items.length ? <p className="px-4 py-3 text-xs text-[#8BA2B9]">none mapped nearby</p>
        : <ul className="mt-1 max-h-80 overflow-y-auto">
            {items.slice(0, 8).map((s, i) => (
              <li key={`${s.lat},${s.lon}`}>
                <Link to={`/map?nude=1&lat=${s.lat.toFixed(4)}&lon=${s.lon.toFixed(4)}&z=11`} data-testid={`secret-naturist-result-${i}`} className="flex items-center justify-between gap-3 px-4 py-2 text-sm hover:bg-[#0B1724]">
                  {s.photo ? <img src={s.photo} alt={`${s.name} photo${s.artist ? ` by ${s.artist}` : ""}`} loading="lazy" data-testid={`secret-naturist-photo-${i}`} className="h-10 w-14 shrink-0 rounded-lg object-cover" />
                    : <span className="h-10 w-14 shrink-0 rounded-lg bg-[#0B1724]" />}
                  <span className="min-w-0 flex-1 truncate">{s.name}</span>
                  {s.km != null && <span className="shrink-0 font-mono text-[10px] text-[#8BA2B9]">{Math.round(s.km)} km</span>}
                </Link>
                {i < 5 && <div className="px-4 pb-2 pl-[88px]"><NaturistCam lat={s.lat} lon={s.lon} compact testId={`secret-naturist-cam-${i}`} /></div>}
              </li>
            ))}
          </ul>}
      <Link to="/naturist" data-testid="secret-naturist-link" className="block border-t border-[#1E3A57] px-4 py-2 font-mono text-[11px] text-[#FDBA74] hover:bg-[#0B1724]">see all with directions →</Link>
    </div>
  );
}
