import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { MapPin, Navigation, Waves } from "lucide-react";
import { directionsUrl } from "../lib/directions";
import { api, mediaUrl } from "../lib/api";
import { useMyLocation } from "../lib/location";
import { round, useWeather, weatherLook } from "../lib/weather";

interface Near { slug: string; name: string; area: string; km: number; lat: number; lon: number; photo: string | null; artist?: string | null; license?: string | null }

function TileWeather({ b, i }: { b: Near; i: number }) {
  const w = useWeather(b.lat, b.lon);
  if (!w) return null;
  const l = weatherLook(w.current.code, w.current.day);
  return (
    <span data-testid={`nearest-beach-weather-${i}`} title={l.label} className="absolute left-2 top-2 flex items-center gap-1 rounded-full bg-[#070F18]/70 px-2 py-0.5 font-mono text-[10px] text-[#F0F9FF] backdrop-blur-sm">
      <l.Icon size={12} style={{ color: l.c }} /> {round(w.current.temp)}° · {round(w.current.wind)} km/h
    </span>
  );
}

function Tile({ b, i }: { b: Near; i: number }) {
  const [broken, setBroken] = useState(false);
  return (
    <div className="relative shrink-0">
    <Link to={`/beach/${b.slug}`} data-testid={`nearest-beach-${i}`} style={{ animationDelay: `${i * 70}ms` }}
      className="tide-rise group relative block h-36 w-52 overflow-hidden rounded-2xl border border-[#1E3A57]/70 bg-[#102235] sm:h-40 sm:w-60">
      {b.photo && !broken
        ? <img src={mediaUrl(b.photo)} alt={b.name} loading="lazy" onError={() => setBroken(true)} className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-110" />
        : <span data-testid={`nearest-beach-nophoto-${i}`} className="flex h-full w-full items-center justify-center bg-gradient-to-b from-[#0E3A5C] via-[#155E75] to-[#C8B48A]/60 transition-transform duration-700 group-hover:scale-110"><Waves size={28} className="text-[#BAE6FD]/60" /></span>}
      <span className="absolute inset-0 bg-gradient-to-t from-[#070F18]/90 via-[#070F18]/10 to-transparent" />
      <TileWeather b={b} i={i} />
      <span className="absolute bottom-2 left-3 right-3">
        <span className="block truncate font-display text-sm font-semibold">{b.name}</span>
        <span className="block font-mono text-[10px] text-[#BAE6FD]">{b.km < 1 ? "right here" : `${b.km} km away`}</span>
      </span>
      {b.photo && !broken && b.artist && <span className="absolute right-2 top-2 max-w-[70%] truncate rounded bg-[#070F18]/60 px-1.5 py-0.5 font-mono text-[8px] text-[#C9DCEC] opacity-0 transition-opacity group-hover:opacity-100">© {b.artist.replace(/<[^>]+>/g, "")}{b.license ? ` · ${b.license}` : ""}</span>}
    </Link>
    <a href={directionsUrl(b.lat, b.lon, b.name)} target="_blank" rel="noreferrer" data-testid={`nearest-beach-directions-${i}`} aria-label={`Directions to ${b.name}`} title="directions"
      className="absolute bottom-2 right-2 flex h-8 w-8 items-center justify-center rounded-full bg-[#070F18]/75 text-[#7DD3FC] backdrop-blur-sm transition-colors hover:bg-[#38BDF8] hover:text-[#070F18]">
      <Navigation size={14} />
    </a>
    </div>
  );
}

export function NearestBeaches({ className = "" }: { className?: string }) {
  const me = useMyLocation();
  const [items, setItems] = useState<Near[] | null>(null);
  const ready = me.status === "granted" && me.nameLat !== undefined && me.nameLon !== undefined;
  useEffect(() => {
    if (!ready) return;
    api<{ items: Near[] }>(`/beaches-near?lat=${me.nameLat}&lon=${me.nameLon}`).then((r) => setItems(r.items)).catch(() => setItems([]));
  }, [ready, me.nameLat, me.nameLon]);
  if (!items?.length) return null;
  return (
    <section data-testid="nearest-beaches" className={className}>
      <h2 className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.25em] text-[#7DD3FC]"><MapPin size={12} /> your nearest beaches</h2>
      <div className="mt-2 flex max-w-3xl gap-3 overflow-x-auto pb-2">{items.map((b, i) => <Tile key={b.slug} b={b} i={i} />)}</div>
      <p className="font-mono text-[8px] text-[#577390]">photos: Wikimedia Commons</p>
    </section>
  );
}
