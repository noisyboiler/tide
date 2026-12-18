import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";

interface Pin { slug: string; name: string; lat: number; lon: number }

const TILE = 256;
const project = (lat: number, lon: number, z: number) => {
  const n = TILE * 2 ** z, s = Math.sin((lat * Math.PI) / 180);
  return { x: ((lon + 180) / 360) * n, y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n };
};

export function RegionMap({ pins, height = 320 }: { pins: Pin[]; height?: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  if (!pins.length) return null;
  const lats = pins.map((p) => p.lat), lons = pins.map((p) => p.lon);
  const [n, s, w, e] = [Math.max(...lats), Math.min(...lats), Math.min(...lons), Math.max(...lons)];
  let z = 14;
  while (z > 2 && width) {
    const a = project(n, w, z), b = project(s, e, z);
    if (b.x - a.x <= width - 60 && b.y - a.y <= height - 60) break;
    z--;
  }
  const c = project((n + s) / 2, (w + e) / 2, z);
  const ox = c.x - width / 2, oy = c.y - height / 2;
  const tiles: [number, number][] = [];
  if (width) for (let tx = Math.floor(ox / TILE); tx <= Math.floor((ox + width) / TILE); tx++) for (let ty = Math.floor(oy / TILE); ty <= Math.floor((oy + height) / TILE); ty++) tiles.push([tx, ty]);
  const max = 2 ** z;
  return (
    <div ref={box} data-testid="region-map" className="relative mt-8 overflow-hidden rounded-2xl border border-[#1E3A57] bg-[#0B1724]" style={{ height }}>
      {tiles.map(([tx, ty]) => ty >= 0 && ty < max && (
        <img key={`${tx}-${ty}`} alt="" draggable={false} loading="lazy" className="absolute select-none [filter:invert(1)_hue-rotate(195deg)_brightness(0.85)_contrast(0.9)_saturate(0.6)]" width={TILE} height={TILE}
          style={{ left: tx * TILE - ox, top: ty * TILE - oy }} src={`https://tile.openstreetmap.org/${z}/${((tx % max) + max) % max}/${ty}.png`} />
      ))}
      {width > 0 && pins.map((p) => {
        const q = project(p.lat, p.lon, z);
        return (
          <Link key={p.slug} to={`/beach/${p.slug}`} data-testid={`region-map-pin-${p.slug}`} aria-label={`${p.name} beach page`}
            className="group absolute -translate-x-1/2 -translate-y-1/2" style={{ left: q.x - ox, top: q.y - oy }}>
            <span className="block h-3 w-3 rounded-full border-2 border-white bg-[#FF6B6B] shadow-[0_0_8px_rgba(255,107,107,0.8)] transition-transform group-hover:scale-150" />
            <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1.5 -translate-x-1/2 whitespace-nowrap rounded-md bg-[#0B1724]/95 px-2 py-0.5 text-[11px] opacity-0 transition-opacity group-hover:opacity-100">{p.name}</span>
          </Link>
        );
      })}
      <p className="absolute bottom-1 right-2 font-mono text-[9px] text-[#8BA2B9]">© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="hover:underline">OpenStreetMap</a> contributors</p>
    </div>
  );
}
