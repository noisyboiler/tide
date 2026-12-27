import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../lib/api";

interface Wave { url: string; title: string; artist: string | null; license: string | null; page: string | null; slug?: string; beach?: string }

export function CommonsCarousel({ endpoint, label, testId, className = "mt-8" }: { endpoint: string; label: string; testId: string; className?: string }) {
  const [items, setItems] = useState<Wave[]>([]);
  const [i, setI] = useState(0);
  useEffect(() => { api<{ items: Wave[] }>(endpoint).then((r) => setItems(r.items || [])).catch(() => {}); }, [endpoint]);
  useEffect(() => {
    if (items.length < 2) return;
    const t = setInterval(() => setI((v) => (v + 1) % items.length), 6000);
    return () => clearInterval(t);
  }, [items]);
  if (!items.length) return null;
  const w = items[i];
  const copyright = `${w.license && /public domain|cc0/i.test(w.license) ? "Public domain" : `© ${w.artist || "Wikimedia Commons contributor"}`}${w.license && !/public domain/i.test(w.license) ? `, ${w.license}` : ""}`;
  return (
    <section data-testid={testId} aria-label={label} className={`relative ${className} h-56 w-full overflow-hidden rounded-3xl sm:h-72`}>
      {items.map((x, n) => (
        <img key={x.url} src={x.url} alt={x.title} loading={n === 0 ? "eager" : "lazy"} title={n === i ? copyright : undefined} data-copyright={n === i ? copyright : undefined}
          className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-[1500ms] ${n === i ? "opacity-100" : "opacity-0"}`} />
      ))}
      {w.slug ? <Link to={`/beach/${w.slug}`} aria-label={`Open ${w.beach}`} data-testid={`${testId}-link`} className="absolute inset-0 bg-gradient-to-t from-[#070F18]/85 via-transparent to-transparent" />
        : <span className="absolute inset-0 bg-gradient-to-t from-[#070F18]/85 via-transparent to-transparent" />}
      <span className="pointer-events-none absolute bottom-3 left-4 right-4 flex items-end justify-between gap-3">
        <span className="pointer-events-auto">
          <span className="block font-mono text-[10px] uppercase tracking-[0.25em] text-[#7DD3FC]">{label}</span>
          <span data-testid={`${testId}-title`} className="block text-sm font-semibold">{w.title}</span>
          {w.slug && <Link to={`/beach/${w.slug}`} data-testid={`${testId}-beach`} className="mt-0.5 block font-mono text-[11px] text-[#7DD3FC] hover:underline">at {w.beach} →</Link>}
        </span>
        <a href={w.page || "#"} target="_blank" rel="noreferrer" data-testid={`${testId}-credit`} className="pointer-events-auto shrink-0 text-right font-mono text-[9px] text-[#C9DCEC]/80 hover:text-white">{copyright}<br />Wikimedia Commons</a>
      </span>
    </section>
  );
}

export const HugeWaves = () => <CommonsCarousel endpoint="/huge-waves" label="huge waves" testId="huge-waves" className="mt-0" />;
