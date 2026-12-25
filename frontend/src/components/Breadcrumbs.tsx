import { useEffect, useState } from "react";
import { Link, useLocation, useNavigationType } from "react-router-dom";
import { ChevronRight, Home } from "lucide-react";
import { nudeMode } from "../lib/secret";

interface Crumb { path: string; label: string }

const NAMES: Record<string, string> = { "/cams": "beach cams", "/map": "world map", "/sitemap": "beach list", "/naturist": "naturist beaches", "/stories": "stories",
  "/species": "wildlife search", "/sunset-cams": "sunset cams", "/sunrise-cams": "sunrise cams", "/tidal-walks": "tidal walks" };
const guess = (path: string) => NAMES[path] || decodeURIComponent(path.split("/").filter(Boolean).pop() || "page").replace(/-/g, " ");
const read = (): Crumb[] => { try { return JSON.parse(sessionStorage.getItem("tide-trail") || "[]"); } catch { return []; } };

export function ScrollToTop() {
  const { pathname } = useLocation();
  const nav = useNavigationType();
  useEffect(() => {
    if ("scrollRestoration" in window.history) window.history.scrollRestoration = "manual";
    if (nav !== "POP") window.scrollTo(0, 0);
  }, [pathname, nav]);
  return null;
}

export function Breadcrumbs() {
  const { pathname, search } = useLocation();
  const nav = useNavigationType();
  const [trail, setTrail] = useState<Crumb[]>(read);
  useEffect(() => {
    const path = pathname + search;
    let t = read();
    const at = t.findIndex((c) => c.path === path);
    t = at >= 0 ? t.slice(0, at + 1) : nav === "REPLACE" ? [...t.slice(0, -1), { path, label: guess(pathname) }] : [...t, { path, label: guess(pathname) }];
    t = t.slice(-8);
    sessionStorage.setItem("tide-trail", JSON.stringify(t));
    setTrail(t);
    const timers = [800, 2000, 4000, 7000].map((ms) => setTimeout(() => {
      const h1 = document.querySelector("main h1, h1")?.textContent?.trim();
      if (!h1 || h1.length > 60) return;
      const u = read().map((c) => (c.path === path ? { ...c, label: h1.toLowerCase() } : c));
      sessionStorage.setItem("tide-trail", JSON.stringify(u));
      setTrail(u);
    }, ms));
    return () => timers.forEach(clearTimeout);
  }, [pathname, search, nav]);
  if (pathname === "/" || pathname === "/map" || nudeMode()) return null;
  const here = trail[trail.length - 1];
  const prev = [...trail.slice(0, -1)].reverse().find((c) => c.path !== "/" && c.path !== here?.path);
  return (
    <nav data-testid="breadcrumbs" aria-label="Breadcrumb" className="relative z-30 flex items-center gap-1.5 overflow-hidden px-5 pt-3 md:max-w-[calc(50vw-16rem)] font-mono text-[11px] text-[#8BA2B9] max-md:pt-2">
      <Link to="/" data-testid="breadcrumb-home" className="flex shrink-0 items-center gap-1 rounded-full px-1.5 py-1 transition-colors hover:text-[#7DD3FC]"><Home size={12} /> home</Link>
      {prev && <><ChevronRight size={12} className="shrink-0 opacity-50" />
        <Link to={prev.path} data-testid="breadcrumb-previous" className="min-w-0 truncate rounded-full px-1.5 py-1 transition-colors hover:text-[#7DD3FC]">{prev.label}</Link></>}
      {here && <><ChevronRight size={12} className="shrink-0 opacity-50" />
        <span data-testid="breadcrumb-current" aria-current="page" className="min-w-0 truncate px-1.5 py-1 text-[#C9DCEC]">{here.label}</span></>}
    </nav>
  );
}
