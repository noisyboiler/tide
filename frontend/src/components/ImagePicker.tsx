import { useRef, useState } from "react";
import { Camera } from "lucide-react";
import { toast } from "sonner";
import { errMsg, uploadImage } from "../lib/api";

interface Props {
  onUploaded: (path: string, previewUrl: string) => void;
  testId: string;
  className?: string;
  label?: string;
}

export function ImagePicker({ onUploaded, testId, className = "", label = "Change photo" }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const pick = async (f?: File) => {
    if (!f) return;
    setBusy(true);
    try {
      const path = await uploadImage(f);
      onUploaded(path, URL.createObjectURL(f));
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };

  return (
    <>
      <button type="button" data-testid={testId} disabled={busy} aria-label={label} onClick={() => input.current?.click()} className={`flex items-center justify-center rounded-full bg-[#070F18]/65 text-[#F0F9FF] backdrop-blur-md transition hover:bg-[#070F18]/85 disabled:opacity-60 ${className}`}>
        {busy ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#38BDF8] border-t-transparent" /> : <Camera size={18} />}
      </button>
      <input ref={input} type="file" accept="image/png,image/jpeg,image/gif,image/webp" hidden data-testid={`${testId}-input`} onChange={(e) => pick(e.target.files?.[0])} />
    </>
  );
}
