import { useRef, useState } from "react";
import { Camera, Check, Loader2 } from "lucide-react";
import { API } from "../lib/api";

export function VisitorPhotoUpload({ slug, name }: { slug: string; name: string }) {
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [credit, setCredit] = useState(() => localStorage.getItem("tide-credit") || "");
  const [caption, setCaption] = useState("");
  const [consent, setConsent] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const send = () => {
    if (!file) return;
    const fd = new FormData();
    fd.append("file", file); fd.append("credit", credit.trim()); fd.append("caption", caption.trim()); fd.append("consent", String(consent));
    const x = new XMLHttpRequest();
    x.open("POST", `${API}/beach-pages/${slug}/visitor-photos`);
    x.setRequestHeader("X-Tide-Client", "web");
    x.upload.onprogress = (e) => e.lengthComputable && setProgress(Math.round((e.loaded / e.total) * 100));
    x.onload = () => {
      setProgress(null);
      if (x.status < 300) { localStorage.setItem("tide-credit", credit.trim()); setFile(null); setCaption(""); setConsent(false);
        setMsg({ ok: true, text: "thank you! your photo is being checked and will appear here once it's approved" }); return; }
      let d = "something went wrong, please try again";
      try { d = JSON.parse(x.responseText).detail || d; } catch { /* not json */ }
      setMsg({ ok: false, text: typeof d === "string" ? d : "please check the form and try again" });
    };
    x.onerror = () => { setProgress(null); setMsg({ ok: false, text: "the upload didn't go through, please try again" }); };
    setMsg(null); setProgress(0); x.send(fd);
  };
  const ready = !!file && credit.trim().length >= 2 && consent && progress === null;
  if (!open) return (
    <button data-testid="visitor-photo-open" onClick={() => setOpen(true)} className="mt-3 inline-flex min-h-10 items-center gap-2 rounded-full border border-[#1E3A57] px-4 py-2 font-mono text-[11px] text-[#7DD3FC] transition-colors hover:border-[#38BDF8] hover:text-white">
      <Camera size={13} /> share your photo of {name}
    </button>
  );
  return (
    <section data-testid="visitor-photo-form" className="mt-4 rounded-3xl border border-[#1E3A57] bg-[#0B1724]/80 p-5">
      <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-[#7DD3FC]">share your photo</p>
      <p className="mt-1 text-sm text-[#C9DCEC]">a photo you took at {name}. we check every photo first: no nudity, no children and no close-up faces</p>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" data-testid="visitor-photo-file" className="hidden" onChange={(e) => setFile(e.target.files?.[0] || null)} />
      <button data-testid="visitor-photo-pick" onClick={() => input.current?.click()} className="mt-3 min-h-10 rounded-full bg-[#102235] px-4 py-2 text-sm text-[#E6F0F8] hover:bg-[#16304A]">{file ? file.name : "choose a photo"}</button>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <input data-testid="visitor-photo-credit" value={credit} maxLength={40} onChange={(e) => setCredit(e.target.value)} placeholder="your name for the credit" className="min-h-10 rounded-xl border border-[#1E3A57] bg-[#070F18] px-3 text-sm outline-none focus:border-[#38BDF8]" />
        <input data-testid="visitor-photo-caption" value={caption} maxLength={120} onChange={(e) => setCaption(e.target.value)} placeholder="caption (optional)" className="min-h-10 rounded-xl border border-[#1E3A57] bg-[#070F18] px-3 text-sm outline-none focus:border-[#38BDF8]" />
      </div>
      <label className="mt-3 flex items-start gap-2 text-xs text-[#C9DCEC]">
        <input type="checkbox" data-testid="visitor-photo-consent" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5" />
        I took this photo and I'm happy for Tide to show it on this beach page with my name
      </label>
      <div className="mt-4 flex items-center gap-3">
        <button data-testid="visitor-photo-submit" disabled={!ready} onClick={send} className="inline-flex min-h-10 items-center gap-2 rounded-full bg-[#38BDF8] px-5 py-2 text-sm font-semibold text-[#070F18] transition-opacity disabled:opacity-40">
          {progress !== null ? <><Loader2 size={14} className="animate-spin" /> {progress}%</> : "send photo"}
        </button>
        <button data-testid="visitor-photo-cancel" onClick={() => setOpen(false)} className="text-xs text-[#8BA2B9] hover:text-white">close</button>
      </div>
      {msg && <p data-testid="visitor-photo-message" className={`mt-3 flex items-center gap-1.5 text-sm ${msg.ok ? "text-[#86EFAC]" : "text-[#FCA5A5]"}`}>{msg.ok && <Check size={14} />}{msg.text}</p>}
    </section>
  );
}
