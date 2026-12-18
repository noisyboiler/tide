import { useRef, useState } from "react";
import { Crosshair, Upload } from "lucide-react";
import { toast } from "sonner";
import { api, errMsg, uploadImage } from "../lib/api";
import { Bg } from "./RotatingBackground";

export const REGION_LABELS: Record<string, string> = { dorset: "Dorset", jersey: "Jersey", cornwall: "Cornwall", elsewhere: "Elsewhere" };

export function CoastalUploadForm({ onDone }: { onDone: (b: Bg) => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [region, setRegion] = useState("");
  const [place, setPlace] = useState("");
  const [coords, setCoords] = useState<{ lat: number; lon: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const ready = !!file && !!region && place.trim().length >= 2 && !busy;

  const locate = () =>
    navigator.geolocation.getCurrentPosition(
      (p) => setCoords({ lat: +p.coords.latitude.toFixed(4), lon: +p.coords.longitude.toFixed(4) }),
      () => toast.error("Couldn't get your location"),
    );

  const submit = async () => {
    if (!ready || !file) return;
    setBusy(true);
    try {
      const storage_path = await uploadImage(file);
      const b = await api<Bg>("/coastal-photos", { method: "POST", json: { storage_path, region, place, ...(coords || {}) } });
      toast.success("Coastal photo shared");
      onDone(b);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const field = "w-full rounded-lg border border-[#1E3A57] bg-[#102235] px-3 py-2 text-sm outline-none focus:border-[#38BDF8]";
  return (
    <div className="mb-3 space-y-2 rounded-xl border border-[#1E3A57] bg-[#070F18]/60 p-3" data-testid="coastal-upload-form">
      <button type="button" data-testid="coastal-upload-file-btn" onClick={() => input.current?.click()} className={`${field} flex items-center gap-2 text-left text-[#8BA2B9]`}>
        <Upload size={14} /> {file ? file.name : "Choose a coastal photo"}
      </button>
      <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" hidden data-testid="coastal-upload-file-input" onChange={(e) => setFile(e.target.files?.[0] || null)} />
      <div className="flex gap-2">
        <select data-testid="coastal-upload-region-select" value={region} onChange={(e) => setRegion(e.target.value)} className={field} required>
          <option value="">Region (required)</option>
          {Object.entries(REGION_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <input data-testid="coastal-upload-place-input" value={place} maxLength={80} onChange={(e) => setPlace(e.target.value)} placeholder="Place, e.g. Durdle Door (required)" className={field} />
      </div>
      <div className="flex items-center justify-between gap-2">
        <button type="button" data-testid="coastal-upload-locate-btn" onClick={locate} className="flex items-center gap-1.5 text-xs text-[#38BDF8] hover:underline">
          <Crosshair size={13} /> {coords ? `Pinned ${coords.lat}, ${coords.lon}` : "Add my exact location (optional)"}
        </button>
        <button type="button" data-testid="coastal-upload-submit-btn" disabled={!ready} onClick={submit}
          className="tide-btn rounded-full bg-[#FF6B6B] px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-40">
          {busy ? "Sharing…" : "Share photo"}
        </button>
      </div>
      <p className="text-[11px] text-[#577390]">Every shared photo must be tagged with its region and place. Other sailors can use it as their cover.</p>
    </div>
  );
}
