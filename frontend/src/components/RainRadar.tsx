import { useEffect, useState } from "react";
import { TileLayer } from "react-leaflet";

interface Frame { time: number; path: string }

export function useRadar(on: boolean) {
  const [frames, setFrames] = useState<{ host: string; list: Frame[] } | null>(null);
  const [i, setI] = useState(0);
  useEffect(() => {
    if (!on) return;
    const load = () => fetch("https://api.rainviewer.com/public/weather-maps.json").then((r) => r.json())
      .then((d) => {
        const past: Frame[] = d.radar?.past || [];
        const list = past.filter((_, k) => (past.length - 1 - k) % 3 === 0).slice(-5);
        setFrames({ host: d.host, list });
        setI(list.length - 1);
      }).catch(() => setFrames({ host: "", list: [] }));
    load();
    const t = setInterval(load, 10 * 60 * 1000);
    return () => clearInterval(t);
  }, [on]);
  useEffect(() => {
    if (!on || !frames?.list.length) return;
    const t = setInterval(() => setI((x) => (x + 1) % frames.list.length), 900);
    return () => clearInterval(t);
  }, [on, frames]);
  return { frames, i };
}

export function RainLayer({ frames, i }: { frames: { host: string; list: Frame[] }; i: number }) {
  return (
    <>
      {frames.list.map((f, k) => (
        <TileLayer key={f.path} url={`${frames.host}${f.path}/256/{z}/{x}/{y}/2/1_1.png`} maxNativeZoom={7} maxZoom={17} zIndex={300}
          opacity={k === i ? 0.75 : 0} attribution='rain radar &copy; <a href="https://www.rainviewer.com/">RainViewer</a>' />
      ))}
    </>
  );
}

export function RainChip({ frames, i }: { frames: { host: string; list: Frame[] } | null; i: number }) {
  if (!frames) return null;
  const f = frames.list[i];
  const label = !frames.list.length ? "rain radar is out of reach right now"
    : `rain radar · ${new Date(f.time * 1000).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}${i === frames.list.length - 1 ? " (latest)" : ""} · last 2 hours`;
  return (
    <div data-testid="map-rain-chip" className="absolute bottom-20 left-1/2 z-[1000] flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full bg-[#0B1724]/90 px-3 py-1.5 font-mono text-[10px] text-[#BAE6FD]">
      {label}
      {frames.list.length > 0 && <span className="flex gap-0.5">{frames.list.map((x, k) => <span key={x.path} className={`h-1.5 w-3 rounded-full ${k === i ? "bg-[#38BDF8]" : "bg-[#1E3A57]"}`} />)}</span>}
    </div>
  );
}
