import { useState } from "react";
import { Activity, RefreshCw } from "lucide-react";
import { api } from "../lib/api";
import { ownerToken } from "../lib/owner";

interface Row { name: string; group: string; used: string; status: string; note?: string; http?: number | null; ms?: number | null; limits?: Record<string, string> | null; policy?: string | null }
interface Report { checked_at: string; counts: Record<string, number>; items: Row[] }

const COLOURS: Record<string, string> = { ok: "#86EFAC", limited: "#FDBA74", blocked: "#F87171", down: "#F87171", error: "#FCA5A5", "not set up": "#8BA2B9" };

function StatusRow({ r, i }: { r: Row; i: number }) {
  const lim = Object.entries(r.limits || {});
  return (
    <tr data-testid={`owner-api-row-${i}`} className="border-t border-[#1E3A57] align-top">
      <td className="py-2 pr-3">
        <div className="font-semibold text-[#F0F9FF]">{r.name}</div>
        <div className="text-[11px] text-[#8BA2B9]">{r.used}</div>
      </td>
      <td className="py-2 pr-3">
        <span data-testid={`owner-api-status-${i}`} className="rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold text-[#070F18]" style={{ background: COLOURS[r.status] || "#C9DCEC" }}>{r.status}</span>
        {r.http ? <div className="mt-1 font-mono text-[10px] text-[#8BA2B9]">HTTP {r.http}{r.ms != null ? ` · ${r.ms} ms` : ""}</div> : null}
      </td>
      <td className="py-2 font-mono text-[10px] text-[#C9DCEC]">
        {lim.map(([k, v]) => <div key={k}>{k}: {v}</div>)}
        {r.policy && <div className="text-[#8BA2B9]">policy: {r.policy}</div>}
        {r.note && <div className="text-[#FDE68A]">{r.note}</div>}
      </td>
    </tr>
  );
}

export function OwnerApiStatus() {
  const [rep, setRep] = useState<Report | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const run = () => {
    setBusy(true); setErr("");
    api<Report>(`/owner/api-status?token=${encodeURIComponent(ownerToken() || "")}&fresh=true`)
      .then(setRep).catch(() => setErr("couldn't run the report · try again")).finally(() => setBusy(false));
  };
  return (
    <section data-testid="owner-api" className="mt-10">
      <h2 className="font-display text-2xl font-bold">data sources</h2>
      <p className="mt-1 text-sm text-[#8BA2B9]">checks every outside service Tide uses right now, with any rate limits they report.</p>
      <button type="button" data-testid="owner-api-report" onClick={run} disabled={busy}
        className="mt-4 flex items-center gap-2 rounded-full bg-[#38BDF8] px-4 py-2 font-mono text-[11px] font-semibold text-[#070F18] transition-transform hover:scale-105 disabled:opacity-60">
        {busy ? <RefreshCw className="h-3 w-3 animate-spin" /> : <Activity className="h-3 w-3" />} {busy ? "checking…" : rep ? "run again" : "run report"}
      </button>
      {err && <p data-testid="owner-api-error" className="mt-3 text-sm text-[#FCA5A5]">{err}</p>}
      {rep && (
        <div className="mt-4">
          <p data-testid="owner-api-summary" className="font-mono text-[11px] text-[#C9DCEC]">
            {new Date(rep.checked_at).toLocaleString()} · {Object.entries(rep.counts).map(([k, v]) => `${v} ${k}`).join(" · ")}
          </p>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <tbody>{rep.items.map((r, i) => <StatusRow key={r.name} r={r} i={i} />)}</tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
