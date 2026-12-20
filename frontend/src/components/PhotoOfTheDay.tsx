import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Camera } from "lucide-react";
import { api, mediaUrl } from "../lib/api";

interface Pod { slug: string | null; name: string; area: string; url: string; title: string; artist: string; license: string; page: string }

const copyright = (p: Pod) => /public domain|^PD|^CC0/i.test(p.license) ? `Public domain, by ${p.artist}` : `© ${p.artist}${p.license ? `, ${p.license}` : ""}`;

export function PhotoOfTheDay({ className = "" }: { className?: string }) {
  const [p, setP] = useState<Pod | null>(null);
  useEffect(() => { api<Pod>("/photo-of-the-day").then(setP).catch(() => {}); }, []);
  useEffect(() => {
    if (!p?.slug) return;
    const el = document.createElement("script");
    el.type = "application/ld+json";
    el.text = JSON.stringify({ "@context": "https://schema.org", "@type": "ImageObject", contentUrl: p.url, name: `${p.name} · photo of the day`,
      creditText: p.artist, creator: { "@type": "Person", name: p.artist }, copyrightNotice: copyright(p), ...(p.page ? { acquireLicensePage: p.page } : {}) });
    document.head.appendChild(el);
    return () => el.remove();
  }, [p]);
  if (!p?.slug) return null;
  return (
    <figure data-testid="photo-of-the-day" className={`overflow-hidden rounded-3xl border border-[#1E3A57] bg-[#070F18]/60 backdrop-blur-md ${className}`}>
      <Link to={`/beach/${p.slug}`} data-testid="photo-of-the-day-link" className="group block overflow-hidden">
        <img src={mediaUrl(p.url)} alt={`${p.name}, photo by ${p.artist}`} loading="lazy" className="aspect-[16/9] w-full object-cover transition-transform duration-700 group-hover:scale-[1.03]" />
      </Link>
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 px-4 py-3">
        <span className="min-w-0">
          <span className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.25em] text-[#7DD3FC]"><Camera size={12} /> photo of the day</span>
          <Link to={`/beach/${p.slug}`} className="mt-0.5 block truncate font-display text-lg font-semibold hover:text-[#7DD3FC]">{p.name}<span className="font-sans text-sm font-normal text-[#8BA2B9]">{p.area ? ` · ${p.area.split(",").slice(-1)[0].trim()}` : ""}</span></Link>
        </span>
        <a href={p.page || undefined} target="_blank" rel="noreferrer" data-testid="photo-of-the-day-credit" className="font-mono text-[10px] text-[#8BA2B9] hover:text-white">{copyright(p)} · Wikimedia Commons</a>
      </figcaption>
    </figure>
  );
}
