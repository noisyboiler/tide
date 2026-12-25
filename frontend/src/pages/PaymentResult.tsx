import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Heart, Loader2 } from "lucide-react";
import { api } from "../lib/api";

export default function PaymentResult({ cancelled = false }: { cancelled?: boolean }) {
  const [params] = useSearchParams();
  const [state, setState] = useState(cancelled ? "cancelled" : "checking");
  const [amount, setAmount] = useState(0);
  useEffect(() => {
    if (cancelled) return;
    const id = params.get("session_id");
    let tries = 0; let timer = 0;
    const poll = () => api<{ payment_status: string; amount_cents: number }>(`/payments/status/${id}`).then((d) => {
      setAmount(d.amount_cents || 0);
      if (d.payment_status === "paid") return setState("paid");
      if (["failed", "expired"].includes(d.payment_status)) return setState("failed");
      if (++tries < 10) timer = window.setTimeout(poll, 2000); else setState("pending");
    }).catch(() => setState("failed"));
    if (id) poll(); else setState("failed");
    return () => clearTimeout(timer);
  }, [params, cancelled]);
  const text: Record<string, string> = {
    checking: "checking your donation…", paid: `thank you! your £${amount / 100} keeps the sewage tracker free for every swimmer`,
    pending: "your payment is still processing. refresh in a moment", failed: "the payment didn't go through, nothing was charged", cancelled: "no problem, nothing was charged",
  };
  return (
    <main data-testid="payment-result" className="flex min-h-screen flex-col items-center justify-center gap-5 bg-[#070F18] px-6 text-center text-[#E6F0F8]">
      {state === "checking" ? <Loader2 className="animate-spin text-[#F472B6]" size={32} /> : <Heart className="text-[#F472B6]" size={32} fill={state === "paid" ? "currentColor" : "none"} />}
      <h1 data-testid="payment-result-text" className="max-w-lg font-display text-3xl font-bold sm:text-4xl">{text[state]}</h1>
      <Link to="/" data-testid="payment-result-home" className="rounded-full bg-[#38BDF8] px-6 py-3 font-semibold text-[#070F18]">back to Tide</Link>
    </main>
  );
}
