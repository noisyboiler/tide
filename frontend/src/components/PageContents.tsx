import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { ListTree } from "lucide-react";

interface Item { id: string; label: string }

const slug = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "section";

function scan(): Item[] {
  const seen = new Set<string>();
  const out: Item[] = [];
  document.querySelectorAll<HTMLElement>("h1, h2").forEach((h) => {
    if (h.closest("[data-page-contents], [role=dialog], .leaflet-container, nav, footer") || !h.offsetParent) return;
    const label = (h.textContent || "").replace(/\s+/g, " ").trim().toLowerCase();
    if (label.length < 2 || label.length > 70 || seen.has(label) || label === "tide" || (h.tagName === "H1" && window.location.pathname === "/")) return;
    seen.add(label);
    if (!h.id) h.id = `sec-${slug(label)}`;
    h.style.scrollMarginTop = "80px";
    out.push({ id: h.id, label });
  });
  return out.slice(0, 40);
}

export function PageContents() {
  const { pathname } = useLocation();
  const [items, setItems] = useState<Item[]>([]);
  const [active, setActive] = useState("");
  const [roomy, setRoomy] = useState(true);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    setItems([]);
    let t = 0;
    const update = () => { window.clearTimeout(t); t = window.setTimeout(() => {
      setItems((old) => { const n = scan(); return n.length === old.length && n.every((x, i) => x.id === old[i].id && x.label === old[i].label) ? old : n; });
      setRoomy(window.innerWidth >= 1440);
    }, 400); };
    update();
    const mo = new MutationObserver(update);
    mo.observe(document.body, { childList: true, subtree: true });
    window.addEventListener("resize", update);
    return () => { mo.disconnect(); window.removeEventListener("resize", update); window.clearTimeout(t); };
  }, [pathname]);
  useEffect(() => {
    const onScroll = () => {
      let cur = "";
      for (const it of items) { const el = document.getElementById(it.id); if (el && el.getBoundingClientRect().top < 140) cur = it.id; }
      setActive(cur || items[0]?.id || "");
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [items]);
  if (pathname === "/map" || items.length < 3) return null;
  const list = (
    <ol className="mt-2 space-y-0.5">{items.map((it, i) => (
      <li key={it.id}><a href={`#${it.id}`} data-testid={`page-contents-link-${i}`} onClick={(e) => { e.preventDefault(); document.getElementById(it.id)?.scrollIntoView({ behavior: "smooth", block: "start" }); setOpen(false); }}
        className={`block truncate rounded-md border-l-2 py-1 pl-2.5 pr-1 text-[12px] leading-tight transition-colors ${active === it.id ? "border-[#38BDF8] text-[#E6F0F8]" : "border-transparent text-[#8BA2B9] hover:text-[#7DD3FC]"}`}>{it.label}</a></li>))}
    </ol>
  );
  return (
    <aside data-page-contents data-testid="page-contents" aria-label="On this page" className="fixed right-4 top-24 z-[900] hidden lg:block"
      onMouseEnter={() => !roomy && setOpen(true)} onMouseLeave={() => setOpen(false)}>
      {roomy || open ? (
        <div className="max-h-[58vh] w-48 overflow-y-auto rounded-2xl border border-[#1E3A57] bg-[#070F18]/85 p-3 shadow-xl backdrop-blur-xl">
          <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.25em] text-[#7DD3FC]"><ListTree size={12} /> on this page</p>
          {list}
        </div>
      ) : (
        <button data-testid="page-contents-open" onClick={() => setOpen(true)} aria-label="On this page"
          className="flex h-10 items-center gap-1.5 rounded-full border border-[#1E3A57] bg-[#070F18]/85 px-3 font-mono text-[11px] text-[#7DD3FC] backdrop-blur-xl hover:border-[#38BDF8]"><ListTree size={13} /> on this page</button>
      )}
    </aside>
  );
}
