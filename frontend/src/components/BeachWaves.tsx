import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, NEW_WAVE_EVENT, Wave } from "../lib/api";

export function BeachWaves({ lat, lon }: { lat: number; lon: number }) {
  const [waves, setWaves] = useState<Wave[]>([]);
  useEffect(() => {
    let live = true;
    const load = () => api<{ items: Wave[] }>(`/beach-waves?lat=${lat}&lon=${lon}`).then((r) => live && setWaves(r.items)).catch(() => live && setWaves([]));
    load();
    window.addEventListener(NEW_WAVE_EVENT, load);
    return () => { live = false; window.removeEventListener(NEW_WAVE_EVENT, load); };
  }, [lat, lon]);
  if (!waves.length) return <p data-testid="beach-waves-empty" className="font-mono text-[10px] opacity-60">no waves near here yet, be the first</p>;
  return (
    <div data-testid="beach-waves">
      <p className="font-mono text-[9px] uppercase tracking-[0.2em] opacity-60">waves near here</p>
      {waves.map((w) => (
        <Link key={w.wave_id} to={`/wave/${w.wave_id}`} data-testid={`beach-wave-${w.wave_id}`}
          className="mt-0.5 block truncate text-[11px] leading-snug transition-colors hover:text-white">
          <span className="text-[#7DD3FC]">@{w.author.handle}</span> {w.text || (w.scene ? "shared a scene" : "")}
        </Link>
      ))}
    </div>
  );
}
