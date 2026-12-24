import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { api, API } from "../lib/api";

interface Review { id: string; slug: string; beach: string; area: string; credit: string; caption: string; status: string; ai?: { reason?: string }; ai_flags?: string[] }

export default function ReviewPhoto() {
  const { id } = useParams();
  const token = useSearchParams()[0].get("token") || "";
  const [r, setR] = useState<Review | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  useEffect(() => { api<Review>(`/visitor-photos/${id}?token=${encodeURIComponent(token)}`).then(setR).catch(() => setR(null)); }, [id, token]);
  const decide = (approve: boolean) => {
    setBusy(true);
    api<{ status: string }>(`/visitor-photos/${id}/decision`, { method: "POST", json: { token, approve } }).then((d) => r && setR({ ...r, status: d.status })).finally(() => setBusy(false));
  };
  return (
    <main className="min-h-screen bg-[#070F18] px-5 py-10 text-[#E6F0F8]">
      <div className="mx-auto max-w-2xl">
        <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-[#7DD3FC]">visitor photo review</p>
        {r === undefined ? <p className="mt-6 text-sm text-[#8BA2B9]">loading…</p> : r === null ? <p data-testid="review-missing" className="mt-6 text-sm text-[#FCA5A5]">this review link isn't valid</p> : <>
          <h1 className="mt-2 font-display text-3xl font-bold sm:text-4xl">{r.beach}</h1>
          <p className="text-sm text-[#8BA2B9]">{r.area}</p>
          <img src={`${API}/visitor-photos/${r.id}/image?token=${encodeURIComponent(token)}`} alt={`visitor photo of ${r.beach}`} data-testid="review-image" className="mt-5 max-h-[60vh] w-full rounded-2xl object-contain bg-black" />
          <p className="mt-3 text-sm">by <b data-testid="review-credit">{r.credit}</b>{r.caption ? ` · ${r.caption}` : ""}</p>
          <p data-testid="review-ai" className="mt-1 text-xs text-[#8BA2B9]">AI check: {r.ai_flags?.length ? `flagged (${r.ai_flags.join(", ")})` : "passed"}{r.ai?.reason ? ` · ${r.ai.reason}` : ""}</p>
          <p data-testid="review-status" className="mt-4 font-mono text-xs text-[#FCD34D]">status: {r.status.replace("_", " ")}</p>
          <div className="mt-4 flex gap-3">
            <button data-testid="review-approve" disabled={busy || r.status === "approved"} onClick={() => decide(true)} className="min-h-11 rounded-full bg-[#4ADE80] px-6 font-semibold text-[#070F18] disabled:opacity-40">approve</button>
            <button data-testid="review-reject" disabled={busy || r.status === "rejected"} onClick={() => decide(false)} className="min-h-11 rounded-full border border-[#FCA5A5]/60 px-6 text-[#FCA5A5] disabled:opacity-40">reject</button>
          </div>
          <Link to={`/beach/${r.slug}`} data-testid="review-beach-link" className="mt-6 inline-block font-mono text-xs text-[#7DD3FC] hover:underline">open the beach page →</Link>
        </>}
      </div>
    </main>
  );
}
