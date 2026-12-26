import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, Check, Flag, Newspaper } from "lucide-react";
import { API, api, mediaUrl } from "../lib/api";
import { BeachSearch } from "./BeachSearch";

interface Report { id: string; slug: string; beach: string; area: string; kind: string; note: string; name: string; created_at: string; photo?: string | null; photo_status?: string | null }
const ago = (iso: string) => { const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000); return m < 60 ? `${Math.max(1, m)} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`; };
const KINDS = ["sewage smell", "sewage or waste in the water", "discoloured water", "foam or scum", "litter or sanitary waste", "overflow pipe running"];

function ReportRow({ r, i, showBeach, prefix }: { r: Report; i: number; showBeach?: boolean; prefix: string }) {
  const [flagged, setFlagged] = useState(false);
  return (
    <li data-testid={`${prefix}-${i}`} className="rounded-2xl bg-[#070F18]/70 p-3 text-sm">
      <p><b className="text-[#FCA5A5]">{r.kind}</b>{showBeach && <> at <Link to={`/beach/${r.slug}`} className="text-[#7DD3FC] hover:underline">{r.beach}</Link></>}</p>
      {r.note && <p className="mt-1 text-[#C9DCEC]">“{r.note}”</p>}
      {r.photo && <a href={mediaUrl(r.photo)} target="_blank" rel="noreferrer"><img src={mediaUrl(r.photo)} alt={`${r.kind} reported at ${r.beach}`} loading="lazy" data-testid={`${prefix}-${i}-photo`} className="mt-2 max-h-48 rounded-xl object-cover" /></a>}
      {!r.photo && r.photo_status === "checking" && <p className="mt-1 font-mono text-[10px] text-[#FCD34D]">photo being checked…</p>}
      <p className="mt-1 flex items-center justify-between gap-2 font-mono text-[10px] text-[#8BA2B9]"><span>{r.name} · {ago(r.created_at)}</span>
        <button data-testid={`${prefix}-${i}-flag`} disabled={flagged} onClick={() => api(`/sewage-reports/${r.id}/flag`, { method: "POST" }).then(() => setFlagged(true)).catch(() => {})}
          className="flex items-center gap-1 hover:text-[#FCA5A5] disabled:opacity-50"><Flag size={10} /> {flagged ? "reported" : "report abuse"}</button></p>
    </li>
  );
}

export function SewageReportForm({ slug, name, onSent }: { slug: string; name: string; onSent: (r: Report) => void }) {
  const [kind, setKind] = useState("");
  const [note, setNote] = useState("");
  const [who, setWho] = useState(() => localStorage.getItem("tide-credit") || "");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const upload = (r: Report) => new Promise<Report>((ok) => {
    if (!file) return ok(r);
    const fd = new FormData(); fd.append("file", file);
    fetch(`${API}/sewage-reports/${r.id}/photo`, { method: "POST", body: fd, headers: { "X-Tide-Client": "web" } })
      .then((res) => ok(res.ok ? { ...r, photo_status: "checking" } : r)).catch(() => ok(r));
  });
  const send = () => {
    setBusy(true); setMsg(null);
    api<Report>(`/beach-pages/${slug}/sewage-reports`, { method: "POST", json: { kind, note: note.trim(), name: who.trim() } })
      .then(upload)
      .then((r) => {
        onSent(r); setKind(""); setNote(""); setFile(null);
        setMsg({ ok: true, text: r.photo_status === "checking" ? "thank you, your report is live. your photo shows once our AI check passes it" : "thank you, your report is live and helps other swimmers" });
        if (r.photo_status === "checking") { let n = 0; const poll = () => api<Report>(`/sewage-reports/${r.id}`).then((x) => { if (x.photo_status !== "checking") onSent(x); else if (++n < 10) setTimeout(poll, 3000); }).catch(() => {}); setTimeout(poll, 4000); }
      })
      .catch((e) => setMsg({ ok: false, text: e?.message || "couldn't send, please try again" })).finally(() => setBusy(false));
  };
  return (
    <div data-testid="sewage-report-form" className="mt-3">
      <p className="text-sm text-[#C9DCEC]">seen or smelt sewage at {name} today? tell other swimmers</p>
      <div className="mt-2 flex flex-wrap gap-2">{KINDS.map((k) => (
        <button key={k} data-testid={`sewage-kind-${k.split(" ")[0]}`} aria-pressed={kind === k} onClick={() => setKind(k)}
          className={`rounded-full border px-3 py-1.5 text-xs transition-colors ${kind === k ? "border-[#F87171] bg-[#F87171]/15 text-[#FCA5A5]" : "border-[#1E3A57] text-[#C9DCEC] hover:border-[#F87171]"}`}>{k}</button>))}
      </div>
      <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_12rem]">
        <input data-testid="sewage-report-note" value={note} maxLength={280} onChange={(e) => setNote(e.target.value)} placeholder="what did you see? (optional)" className="min-h-10 rounded-xl border border-[#1E3A57] bg-[#070F18] px-3 text-sm outline-none focus:border-[#F87171]" />
        <input data-testid="sewage-report-name" value={who} maxLength={40} onChange={(e) => setWho(e.target.value)} placeholder="your name (optional)" className="min-h-10 rounded-xl border border-[#1E3A57] bg-[#070F18] px-3 text-sm outline-none focus:border-[#F87171]" />
      </div>
      <label className="mt-2 inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full border border-[#1E3A57] px-4 text-sm text-[#C9DCEC] hover:border-[#F87171]">
        <input type="file" accept="image/jpeg,image/png,image/webp" data-testid="sewage-report-photo" className="hidden" onChange={(e) => setFile(e.target.files?.[0] || null)} />
        {file ? file.name : "add a photo (optional)"}
      </label>
      <br />
      <button data-testid="sewage-report-submit" disabled={!kind || busy} onClick={send} className="mt-3 min-h-10 rounded-full bg-[#F87171] px-5 text-sm font-semibold text-[#070F18] disabled:opacity-40">report sewage</button>
      {msg && <p data-testid="sewage-report-message" className={`mt-2 flex items-center gap-1.5 text-sm ${msg.ok ? "text-[#86EFAC]" : "text-[#FCA5A5]"}`}>{msg.ok && <Check size={14} />}{msg.text}</p>}
    </div>
  );
}

export function BeachSewageReports({ slug, name }: { slug: string; name: string }) {
  const [items, setItems] = useState<Report[]>([]);
  const [open, setOpen] = useState(false);
  useEffect(() => { api<{ items: Report[] }>(`/beach-pages/${slug}/sewage-reports`).then((r) => setItems(r.items)).catch(() => {}); }, [slug]);
  return (
    <section data-testid="beach-sewage-reports" className="mt-10 rounded-3xl border border-[#F87171]/30 bg-[#0B1724]/80 p-5 backdrop-blur-xl">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-display text-lg font-semibold"><AlertTriangle size={16} className="text-[#F87171]" /> sewage reports from swimmers</h2>
        {!open && <button data-testid="sewage-report-open" onClick={() => setOpen(true)} className="rounded-full border border-[#F87171]/60 px-4 py-1.5 text-sm text-[#FCA5A5] hover:bg-[#F87171]/10">report sewage on this beach</button>}
      </div>
      {open && <SewageReportForm slug={slug} name={name} onSent={(r) => setItems((x) => [r, ...x.filter((y) => y.id !== r.id)])} />}
      {items.length ? <ul className="mt-4 space-y-2">{items.map((r, i) => <ReportRow key={r.id} r={r} i={i} prefix="beach-sewage-report" />)}</ul>
        : <p className="mt-2 text-sm text-[#8BA2B9]">no sewage reported here in the last 30 days</p>}
      <p className="mt-3 text-[10px] text-[#577390]">reports come from visitors and show straight away. they are not official readings</p>
    </section>
  );
}

export function HomeSewage({ className = "" }: { className?: string }) {
  const [items, setItems] = useState<Report[]>([]);
  const [at, setAt] = useState<{ slug: string; name: string } | null>(null);
  useEffect(() => { api<{ items: Report[] }>("/sewage-reports/recent").then((r) => setItems(r.items)).catch(() => {}); }, []);
  return (
    <section data-testid="home-sewage-reports" className={`${className} rounded-3xl border border-[#F87171]/40 bg-[#1A0B0B]/60 p-4 backdrop-blur-md`}>
      <h2 className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.25em] text-[#FCA5A5]"><AlertTriangle size={12} /> report sewage on a beach</h2>
      {at ? <><p className="mt-2 text-sm">reporting for <Link to={`/beach/${at.slug}`} className="text-[#7DD3FC] hover:underline">{at.name}</Link> · <button data-testid="home-sewage-change" onClick={() => setAt(null)} className="text-[#8BA2B9] hover:text-white">change beach</button></p>
        <SewageReportForm slug={at.slug} name={at.name} onSent={(r) => setItems((x) => [r, ...x.filter((y) => y.id !== r.id)])} /></>
        : <div className="relative z-20 mt-2"><BeachSearch small onPick={(b) => b.slug && setAt({ slug: b.slug, name: b.name })} /></div>}
      {items.length > 0 && <><p className="mt-4 font-mono text-[10px] uppercase tracking-[0.2em] text-[#8BA2B9]">latest reports</p>
        <ul className="mt-2 space-y-2">{items.slice(0, 5).map((r, i) => <ReportRow key={r.id} r={r} i={i} showBeach prefix="home-sewage-report" />)}</ul></>}
    </section>
  );
}

export function SewageNews({ className = "" }: { className?: string }) {
  const [items, setItems] = useState<{ title: string; url: string; source: string; date: string | null }[]>([]);
  useEffect(() => { api<{ items: typeof items }>("/sewage-news").then((r) => setItems(r.items || [])).catch(() => {}); }, []);
  if (!items.length) return null;
  return (
    <section data-testid="sewage-news" className={`${className} rounded-3xl border-2 border-[#F87171]/60 bg-[#1A0B0B]/70 p-4 backdrop-blur-md`}>
      <h2 className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.25em] text-[#FCA5A5]"><Newspaper size={12} /> latest sewage news <span className="ml-1 rounded-full bg-[#F87171] px-1.5 py-0.5 text-[9px] font-bold tracking-normal text-[#070F18]">LIVE</span></h2>
      <ul className="mt-3 space-y-2">{items.slice(0, 6).map((n, i) => (
        <li key={n.url}><a href={n.url} target="_blank" rel="noreferrer" data-testid={`sewage-news-${i}`} className="group block">
          <span className="block text-sm leading-snug group-hover:text-[#FCA5A5]">{n.title}</span>
          <span className="font-mono text-[10px] text-[#8BA2B9]">{n.source}{n.date ? ` · ${ago(n.date)}` : ""}</span></a></li>))}
      </ul>
    </section>
  );
}

export function SewageHotspots({ className = "" }: { className?: string }) {
  const [items, setItems] = useState<{ slug: string; beach: string; area: string; reports: number; last: string; kinds: string[] }[]>([]);
  useEffect(() => { api<{ items: typeof items }>("/sewage-hotspots").then((r) => setItems(r.items)).catch(() => {}); }, []);
  if (!items.length) return null;
  return (
    <section data-testid="sewage-hotspots" className={`${className} rounded-3xl border border-[#F87171]/40 bg-[#1A0B0B]/60 p-4 backdrop-blur-md`}>
      <h2 className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.25em] text-[#FCA5A5]"><AlertTriangle size={12} /> sewage hotspots this month</h2>
      <ol className="mt-3 space-y-1">{items.map((r, i) => (
        <li key={r.slug}><Link to={`/beach/${r.slug}`} data-testid={`sewage-hotspot-${i}`} className="group flex items-baseline gap-3 py-0.5">
          <span className="w-5 shrink-0 font-mono text-[11px] text-[#FCA5A5]">{i + 1}</span>
          <span className="min-w-0 flex-1"><span className="block truncate text-sm group-hover:text-[#FCA5A5]">{r.beach}</span>
            <span className="block truncate text-[11px] text-[#8BA2B9]">{r.area.split(",").slice(-2).join(",").trim()} · {r.kinds.join(", ")}</span></span>
          <span className="shrink-0 font-mono text-[11px] text-[#FCA5A5]">{r.reports} report{r.reports === 1 ? "" : "s"}</span>
        </Link></li>))}</ol>
      <p className="mt-2 text-[10px] text-[#577390]">visitor reports from the last 30 days, not official readings</p>
    </section>
  );
}
