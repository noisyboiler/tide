import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../lib/api";
import { ownerToken } from "../lib/owner";
import { OwnerApiStatus } from "../components/OwnerApiStatus";
import { OwnerPhotoReview } from "../components/OwnerPhotoReview";

export default function OwnerPage() {
  const [state, setState] = useState<"checking" | "on" | "off" | "sent" | "error">("checking");
  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("token") || ownerToken();
    if (!t) { setState("off"); return; }
    api<{ ok: boolean }>(`/owner/check?token=${encodeURIComponent(t)}`).then((r) => {
      if (r.ok) { localStorage.setItem("tide-owner", t); window.history.replaceState(null, "", "/owner"); setState("on"); }
      else { localStorage.removeItem("tide-owner"); setState("off"); }
    }).catch(() => setState("error"));
  }, []);
  const send = () => api("/owner/send-link", { method: "POST" }).then(() => setState("sent")).catch(() => setState("error"));
  return (
    <div data-testid="owner-page" className="min-h-screen bg-[#070F18] px-6 py-24 text-[#F0F9FF]">
      <div className={`mx-auto ${state === "on" ? "max-w-5xl" : "max-w-xl"}`}>
        <h1 className="font-display text-4xl font-bold">owner controls</h1>
        {state === "checking" && <p className="mt-4 text-[#8BA2B9]">checking…</p>}
        {state === "on" && <div data-testid="owner-on" className="mt-4 space-y-3 text-[#C9DCEC]"><p>owner controls are on for this browser. in nude mode, bonus gallery photos now show a <b>hide</b> button.</p>
          <button data-testid="owner-off" onClick={() => { localStorage.removeItem("tide-owner"); setState("off"); }} className="rounded-full border border-[#1E3A57] px-4 py-2 font-mono text-[11px] hover:border-[#F87171]">switch off on this browser</button>
          <OwnerApiStatus />
          <OwnerPhotoReview /></div>}
        {state === "off" && <div className="mt-4 space-y-3 text-[#C9DCEC]"><p>only the site owner can use these. we'll email the owner a private link.</p>
          <button data-testid="owner-send-link" onClick={send} className="rounded-full bg-[#38BDF8] px-4 py-2 font-mono text-[11px] font-semibold text-[#070F18]">email the owner link</button></div>}
        {state === "sent" && <p data-testid="owner-sent" className="mt-4 text-[#86EFAC]">sent · check the owner inbox and open the link on this device</p>}
        {state === "error" && <p data-testid="owner-error" className="mt-4 text-[#FCA5A5]">something went wrong · try again later</p>}
        <Link to="/" className="mt-8 inline-block text-sm text-[#7DD3FC]">← home</Link>
      </div>
    </div>
  );
}
