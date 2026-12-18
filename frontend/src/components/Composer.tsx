import { useEffect, useRef, useState } from "react";
import { ImagePlus, X } from "lucide-react";
import { toast } from "sonner";
import { api, errMsg, uploadImage, Wave } from "../lib/api";
import { useAuth } from "../lib/auth";
import { Avatar } from "./Avatar";

const LIMIT = 280;

interface Props {
  parentId?: string;
  placeholder?: string;
  autoFocus?: boolean;
  onPosted?: (w: Wave) => void;
  testPrefix?: string;
  pickPhoto?: boolean;
}

function Ring({ used }: { used: number }) {
  const pct = Math.min(used / LIMIT, 1);
  const color = used > 270 ? "#FF6B6B" : used > 250 ? "#F59E0B" : "#38BDF8";
  const c = 2 * Math.PI * 9;
  return (
    <span className="flex items-center gap-1.5" data-testid="char-counter">
      <svg width="24" height="24" viewBox="0 0 24 24" className="-rotate-90">
        <circle cx="12" cy="12" r="9" stroke="#1E3A57" strokeWidth="2.5" fill="none" />
        <circle cx="12" cy="12" r="9" stroke={color} strokeWidth="2.5" fill="none" strokeDasharray={c} strokeDashoffset={c * (1 - pct)} strokeLinecap="round" className="transition-[stroke-dashoffset] duration-200" />
      </svg>
      {used > 250 && <span className="font-mono text-xs" style={{ color }}>{LIMIT - used}</span>}
    </span>
  );
}

export function Composer({ parentId, placeholder = "What's stirring at sea?", autoFocus, onPosted, testPrefix = "compose", pickPhoto }: Props) {
  const { user } = useAuth();
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const used = text.length;
  const canPost = !busy && used <= LIMIT && (text.trim().length > 0 || !!file);

  useEffect(() => {
    if (pickPhoto) input.current?.click();
  }, [pickPhoto]);

  const pick = (f?: File) => {
    if (!f) return;
    if (!f.type.startsWith("image/")) return toast.error("Please choose a photo");
    if (preview) URL.revokeObjectURL(preview);
    setFile(f);
    setPreview(URL.createObjectURL(f));
  };
  const clearFile = () => {
    if (preview) URL.revokeObjectURL(preview);
    setFile(null);
    setPreview("");
    if (input.current) input.current.value = "";
  };

  const submit = async () => {
    if (!canPost) return;
    setBusy(true);
    try {
      const image_path = file ? await uploadImage(file) : undefined;
      const w = await api<Wave>("/waves", { method: "POST", json: { text, image_path, parent_id: parentId } });
      setText("");
      clearFile();
      toast.success(parentId ? "Echo sent" : "Wave cast");
      onPosted?.(w);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  if (!user) return null;
  return (
    <div className="flex gap-3 border-b border-[#1E3A57]/60 bg-[#0B1724]/60 p-4" data-testid={`${testPrefix}-box`}>
      <Avatar user={user} />
      <div className="min-w-0 flex-1">
        <textarea
          data-testid={`${testPrefix}-wave-textarea`}
          value={text}
          autoFocus={autoFocus}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => (e.metaKey || e.ctrlKey) && e.key === "Enter" && submit()}
          placeholder={placeholder}
          rows={parentId ? 2 : 3}
          className="w-full resize-none border-0 bg-transparent pt-2 text-lg text-[#F0F9FF] outline-none placeholder:text-[#577390]"
        />
        {preview && (
          <div className="relative mt-2 overflow-hidden rounded-2xl border border-[#1E3A57]">
            <img src={preview} alt="Attachment preview" className="max-h-80 w-full object-cover" data-testid={`${testPrefix}-image-preview`} />
            <button data-testid={`${testPrefix}-remove-image-btn`} onClick={clearFile} aria-label="Remove photo" className="absolute right-2 top-2 rounded-full bg-[#070F18]/70 p-1.5 backdrop-blur-md hover:bg-[#070F18]">
              <X size={16} />
            </button>
          </div>
        )}
        <div className="mt-3 flex items-center justify-between border-t border-[#1E3A57]/50 pt-3">
          <button data-testid={`${testPrefix}-add-image-btn`} onClick={() => input.current?.click()} aria-label="Add photo" className="rounded-full p-2 text-[#38BDF8] transition hover:bg-[#38BDF8]/10">
            <ImagePlus size={20} />
          </button>
          <input ref={input} type="file" accept="image/png,image/jpeg,image/gif,image/webp" hidden data-testid={`${testPrefix}-file-input`} onChange={(e) => pick(e.target.files?.[0])} />
          <div className="flex items-center gap-3">
            {used > 0 && <Ring used={used} />}
            <button data-testid={`${testPrefix}-submit-btn`} disabled={!canPost} onClick={submit} className="tide-btn rounded-full bg-[#FF6B6B] px-5 py-2 text-sm font-semibold text-white shadow-md shadow-[#FF6B6B]/20 hover:bg-[#FA5252] disabled:opacity-40">
              {busy ? "Casting…" : parentId ? "Echo" : "Cast Wave"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
