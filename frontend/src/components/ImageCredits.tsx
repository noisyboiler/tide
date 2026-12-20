import { useEffect } from "react";
import { api } from "../lib/api";

interface Credit { title?: string; artist?: string | null; credit: string; copyright: string; license?: string | null; license_url?: string | null; page?: string }

const known = new Map<string, Credit | null>();
const SKIP = /tile\.openstreetmap|basemaps|\/world-map\.png|data:image|\.svg(\?|$)/;

function label(img: HTMLImageElement, c: Credit) {
  if (!img.dataset.copyright) img.dataset.copyright = c.copyright;
  if (c.license && !img.dataset.license) img.dataset.license = c.license;
  if (!img.title) img.title = c.copyright;
}

function writeLd() {
  const imgs = Array.from(document.images).filter((i) => i.dataset.copyright);
  const seen = new Set<string>();
  const items = imgs.flatMap((i) => {
    const c = known.get(i.currentSrc || i.src) || known.get(i.src);
    if (!c || seen.has(i.src)) return [];
    seen.add(i.src);
    return [{ "@type": "ImageObject", contentUrl: i.src, name: c.title || i.alt || undefined, creditText: c.credit, copyrightNotice: i.dataset.copyright || c.copyright,
      ...(c.artist ? { creator: { "@type": "Person", name: c.artist } } : {}), ...(c.license_url ? { license: c.license_url } : {}), ...(c.page ? { acquireLicensePage: c.page } : {}) }];
  });
  let el = document.getElementById("image-credits-ld") as HTMLScriptElement | null;
  if (!items.length) { el?.remove(); return; }
  if (!el) { el = document.createElement("script"); el.type = "application/ld+json"; el.id = "image-credits-ld"; document.head.appendChild(el); }
  el.text = JSON.stringify({ "@context": "https://schema.org", "@graph": items.slice(0, 200) });
}

export function ImageCredits() {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const scan = () => {
      const imgs = Array.from(document.images).filter((i) => i.src.startsWith("http") && !SKIP.test(i.src));
      imgs.forEach((i) => { const c = known.get(i.src); if (c) label(i, c); });
      const todo = Array.from(new Set(imgs.map((i) => i.src).filter((u) => !known.has(u)))).slice(0, 80);
      if (!todo.length) { writeLd(); return; }
      todo.forEach((u) => known.set(u, null));
      api<{ credits: Record<string, Credit> }>("/image-credits", { method: "POST", json: { urls: todo } }).then((r) => {
        Object.entries(r.credits).forEach(([u, c]) => known.set(u, c));
        imgs.forEach((i) => { const c = known.get(i.src); if (c) label(i, c); });
        writeLd();
      }).catch(() => todo.forEach((u) => known.delete(u)));
    };
    const obs = new MutationObserver(() => { clearTimeout(timer); timer = setTimeout(scan, 800); });
    obs.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["src"] });
    timer = setTimeout(scan, 800);
    return () => { obs.disconnect(); clearTimeout(timer); };
  }, []);
  return null;
}
