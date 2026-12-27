import { useEffect, useState } from "react";
import { BadgeCheck, Plus } from "lucide-react";
import { toast } from "sonner";
import { api } from "../lib/api";

interface Listing { id: string; kind?: string; name: string; website: string; lessons: string; phone?: string; price_from?: number | null; currency?: string; board_hire?: boolean; hire_from?: number | null }
const CURRENCIES = ["GBP", "EUR", "USD", "AUD", "NZD", "CAD", "ZAR", "BRL", "MXN", "IDR", "LKR", "MAD", "JPY", "CHF", "NOK", "SEK", "DKK"];
const money = (v: number, c = "GBP") => new Intl.NumberFormat("en", { style: "currency", currency: c, maximumFractionDigits: v % 1 ? 2 : 0 }).format(v);
const field = "w-full rounded-xl border border-[#1E3A57] bg-[#070F18]/80 px-3 py-2 text-sm text-white placeholder:text-[#577390] focus:border-[#4ADE80] focus:outline-none";

export const WS_KINDS = ["kayak & paddleboard hire", "dive centre", "sailing school or club", "windsurf or kitesurf school", "boat hire", "other watersports"];

export function ListedSchools({ slug, ws = false }: { slug: string; ws?: boolean }) {
  const t = ws ? "listed-ws" : "listed-school";
  const [items, setItems] = useState<Listing[]>([]);
  useEffect(() => { api<{ items: Listing[] }>(`/beach-pages/${slug}/${ws ? "watersports-listings" : "surf-school-listings"}`).then((r) => setItems(r.items)).catch(() => {}); }, [slug, ws]);
  if (!items.length) return null;
  return (
    <ul data-testid={`${t}s`} className="mt-2 space-y-2">{items.map((x, i) => (
      <li key={x.id} data-testid={`${t}-${i}`} className="text-sm">
        <a href={x.website} target="_blank" rel="noopener noreferrer nofollow ugc" className="font-semibold text-white hover:text-[#86EFAC] hover:underline">{x.name}</a>
        <span className="ml-2 inline-flex items-center gap-1 font-mono text-[10px] text-[#86EFAC]"><BadgeCheck size={11} /> {ws ? "listed by the business" : "listed by the school"}</span>
        {x.phone && <a href={`tel:${x.phone}`} className="ml-2 font-mono text-[10px] text-[#7DD3FC]">{x.phone}</a>}
        <p className="text-[13px] text-[#C9DCEC]">{ws ? <><span className="font-mono text-[10px] text-[#7DD3FC]">{x.kind}</span> · {x.lessons}</> : <>lessons: {x.lessons}</>}</p>
        {(x.price_from != null || x.board_hire) && <p data-testid={`${t}-${i}-prices`} className="mt-0.5 flex flex-wrap gap-1.5 font-mono text-[10px]">
          {x.price_from != null && <span className="rounded-full bg-[#4ADE80]/15 px-2 py-0.5 text-[#86EFAC]">{ws ? "from" : "lessons from"} {money(x.price_from, x.currency)}</span>}
          {x.board_hire && <span className="rounded-full bg-[#22D3EE]/15 px-2 py-0.5 text-[#67E8F9]">{ws ? "equipment hire" : "board hire"}{x.hire_from != null ? ` from ${money(x.hire_from, x.currency)}` : ""}</span>}
        </p>}
      </li>))}</ul>
  );
}

export function ListSchoolForm({ slug, name, ws = false }: { slug: string; name: string; ws?: boolean }) {
  const t = ws ? "list-ws" : "list-school";
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ name: "", email: "", website: "", lessons: "", phone: "", company: "", price_from: "", currency: "GBP", board_hire: false, hire_from: "", kind: ws ? WS_KINDS[0] : "surf school" });
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const num = (v: string) => (v.trim() === "" ? null : Number(v));
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try { await api(`/beach-pages/${slug}/surf-school-listings`, { method: "POST", json: { ...f, price_from: num(f.price_from), hire_from: f.board_hire ? num(f.hire_from) : null } }); setDone(true); }
    catch (err) { toast.error((err as Error).message); }
    setBusy(false);
  };
  if (done) return <p data-testid={`${t}-done`} className="mt-2 text-sm text-[#86EFAC]">check {f.email} and tap the link to put your school live on this page.</p>;
  if (!open) return <button data-testid={`${t}-open`} onClick={() => setOpen(true)} className="mt-2 inline-flex items-center gap-1 font-mono text-[11px] text-[#7DD3FC] hover:underline"><Plus size={12} /> {ws ? `run kayak hire, a dive centre or a sailing club near ${name}? list it here, free` : `run a surf school near ${name}? list it here, free`}</button>;
  return (
    <form data-testid={`${t}-form`} onSubmit={send} className="mt-3 grid gap-2 sm:grid-cols-2">
      {ws && <select data-testid="list-ws-kind" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })} className={`${field} sm:col-span-2`}>{WS_KINDS.map((k) => <option key={k} value={k}>{k}</option>)}</select>}
      <input data-testid={`${t}-name`} required minLength={2} maxLength={80} value={f.name} onChange={set("name")} placeholder={ws ? "business or club name" : "school name"} className={field} />
      <input data-testid={`${t}-website`} required maxLength={200} value={f.website} onChange={set("website")} placeholder="website, e.g. myschool.com" className={field} />
      <input data-testid={`${t}-email`} required type="email" maxLength={120} value={f.email} onChange={set("email")} placeholder={ws ? "business email (to confirm)" : "school email (to confirm)"} className={field} />
      <input data-testid={`${t}-phone`} maxLength={30} value={f.phone} onChange={set("phone")} placeholder="phone (optional)" className={field} />
      <textarea data-testid={`${t}-lessons`} required minLength={5} maxLength={300} rows={2} value={f.lessons} onChange={set("lessons")} placeholder={ws ? "what you offer and when, e.g. kayak and SUP hire daily 9am to 6pm, May to Sept" : "lesson times, e.g. daily 10am and 2pm, Apr to Oct, beginners welcome"} className={`${field} sm:col-span-2`} />
      <div className="flex gap-2">
        <select data-testid={`${t}-currency`} value={f.currency} onChange={set("currency")} aria-label="currency" className={`${field} w-24`}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select>
        <input data-testid={`${t}-price`} type="number" min={0} max={5000} step="any" value={f.price_from} onChange={set("price_from")} placeholder={ws ? "price from" : "lesson price from"} className={field} />
      </div>
      <div className="flex items-center gap-2">
        <label className="flex shrink-0 items-center gap-1.5 text-sm text-[#C9DCEC]"><input data-testid={`${t}-board-hire`} type="checkbox" checked={f.board_hire} onChange={(e) => setF({ ...f, board_hire: e.target.checked })} className="accent-[#4ADE80]" /> {ws ? "equipment hire" : "board hire"}</label>
        {f.board_hire && <input data-testid={`${t}-hire-price`} type="number" min={0} max={5000} step="any" value={f.hire_from} onChange={set("hire_from")} placeholder="hire from (optional)" className={field} />}
      </div>
      <input tabIndex={-1} autoComplete="off" aria-hidden value={f.company} onChange={set("company")} className="hidden" />
      <div className="flex items-center gap-3 sm:col-span-2">
        <button data-testid={`${t}-submit`} disabled={busy} className="rounded-full bg-[#4ADE80] px-4 py-2 font-mono text-[11px] font-semibold text-[#070F18] transition-colors hover:bg-[#86EFAC] disabled:opacity-60">{busy ? "sending…" : ws ? "list my business" : "list my school"}</button>
        <button type="button" data-testid={`${t}-cancel`} onClick={() => setOpen(false)} className="font-mono text-[11px] text-[#8BA2B9] hover:text-white">cancel</button>
        <span className="text-[11px] text-[#577390]">goes live once you confirm the email we send</span>
      </div>
    </form>
  );
}
