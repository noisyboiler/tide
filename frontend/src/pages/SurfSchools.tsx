import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { BadgeCheck, Waves } from "lucide-react";
import { api } from "../lib/api";
import { usePageMeta } from "../lib/seo";

interface School { id: string; name: string; website?: string | null; phone?: string | null; lessons?: string; kind?: string; slug: string; beach: string; listed: boolean; price_from?: number | null; currency?: string; board_hire?: boolean; hire_from?: number | null }
interface Dir { countries: { country: string; items: School[] }[]; listed: number; total: number }
const money = (v: number, c = "GBP") => new Intl.NumberFormat("en", { style: "currency", currency: c, maximumFractionDigits: v % 1 ? 2 : 0 }).format(v);
const cid = (c: string) => c.toLowerCase().replace(/[^a-z]+/g, "-");

function Row({ s, i }: { s: School; i: string }) {
  return (
    <li data-testid={`school-dir-row-${i}`} className="border-t border-[#1E3A57]/60 py-3">
      <div className="flex flex-wrap items-baseline gap-x-2">
        {s.website ? <a href={s.website} target="_blank" rel="noopener noreferrer nofollow ugc" className="font-semibold text-white hover:text-[#86EFAC] hover:underline">{s.name}</a> : <span className="font-semibold text-white">{s.name}</span>}
        {s.listed ? <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[#86EFAC]"><BadgeCheck size={11} /> listed by the school</span>
          : <span className="font-mono text-[10px] text-[#8BA2B9]">{s.kind === "surf shop" ? "surf shop · may offer lessons" : s.kind} · OpenStreetMap</span>}
        <Link to={`/beach/${s.slug}`} className="font-mono text-[11px] text-[#7DD3FC] hover:underline">at {s.beach} →</Link>
      </div>
      {s.lessons && <p className="mt-0.5 text-sm text-[#C9DCEC]">lessons: {s.lessons}</p>}
      <p className="mt-1 flex flex-wrap gap-1.5 font-mono text-[10px]">
        {s.price_from != null && <span data-testid={`school-dir-price-${i}`} className="rounded-full bg-[#4ADE80]/15 px-2 py-0.5 text-[#86EFAC]">lessons from {money(s.price_from, s.currency)}</span>}
        {s.board_hire && <span className="rounded-full bg-[#22D3EE]/15 px-2 py-0.5 text-[#67E8F9]">board hire{s.hire_from != null ? ` from ${money(s.hire_from, s.currency)}` : ""}</span>}
        {s.listed && s.price_from == null && <span className="text-[#577390]">price not given</span>}
        {s.phone && <a href={`tel:${s.phone}`} className="text-[#7DD3FC]">{s.phone}</a>}
      </p>
    </li>
  );
}

export default function SurfSchools() {
  const [d, setD] = useState<Dir | null>(null);
  usePageMeta("Surf schools by country, with lesson prices · Tide", "Every surf school on Tide, grouped by country, with lesson times, starting prices and board hire.", "/surf-schools");
  useEffect(() => { api<Dir>("/surf-school-directory").then(setD).catch(() => setD({ countries: [], listed: 0, total: 0 })); }, []);
  return (
    <div data-testid="surf-schools-page" className="min-h-screen bg-[#070F18] px-6 py-10 text-[#F0F9FF]">
      <div className="mx-auto max-w-3xl">
        <Link to="/" className="font-mono text-xs text-[#7DD3FC] hover:underline">← tide</Link>
        <h1 className="mt-6 flex items-center gap-3 font-display text-4xl font-semibold sm:text-5xl"><Waves className="text-[#4ADE80]" /> surf schools</h1>
        <p className="mt-3 text-base text-[#C9DCEC]">every surf school on Tide, by country. schools listed by themselves show lesson times and prices; others come from OpenStreetMap.</p>
        {d && <p data-testid="surf-schools-count" className="mt-2 font-mono text-xs text-[#8BA2B9]">{d.total} schools and shops in {d.countries.length} countr{d.countries.length === 1 ? "y" : "ies"} · {d.listed} listed by the school</p>}
        {d && d.countries.length > 1 && <nav data-testid="surf-schools-countries" className="mt-5 flex flex-wrap gap-2">{d.countries.map((c) => (
          <a key={c.country} href={`#${cid(c.country)}`} className="rounded-full border border-[#1E3A57] px-3 py-1 font-mono text-[11px] text-[#C9DCEC] hover:border-[#4ADE80]">{c.country} · {c.items.length}</a>))}</nav>}
        {!d ? <p className="mt-10 font-mono text-sm text-[#8BA2B9]">loading surf schools…</p> : d.countries.map((c, ci) => (
          <section key={c.country} id={cid(c.country)} data-testid={`surf-schools-country-${cid(c.country)}`} className="mt-10 scroll-mt-24">
            <h2 className="font-display text-2xl font-semibold">{c.country}</h2>
            <ul className="mt-3">{c.items.map((s, i) => <Row key={s.id} s={s} i={`${ci}-${i}`} />)}</ul>
          </section>))}
        <div data-testid="surf-schools-add" className="mt-14 rounded-3xl border border-[#4ADE80]/30 bg-[#06161A]/70 p-5">
          <p className="font-display text-lg font-semibold">run a surf school?</p>
          <p className="mt-1 text-sm text-[#C9DCEC]">open the page of the beach where you teach and use "list it here, free" in the learn to surf box. add your lesson times, prices and board hire, then confirm by email.</p>
          <Link to="/beaches" data-testid="surf-schools-find-beach" className="mt-3 inline-block rounded-full bg-[#4ADE80] px-4 py-2 font-mono text-[11px] font-semibold text-[#070F18] hover:bg-[#86EFAC]">find your beach</Link>
        </div>
      </div>
    </div>
  );
}
