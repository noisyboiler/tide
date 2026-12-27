import { useEffect, useState } from "react";
import { Play } from "lucide-react";
import { api } from "../lib/api";
import { PopupVideo, VideoPopup } from "./SurfVideos";

export function BeachSurfVideos({ slug, name }: { slug: string; name: string }) {
  const [items, setItems] = useState<PopupVideo[]>([]);
  const [open, setOpen] = useState<PopupVideo | null>(null);
  useEffect(() => { api<{ items: PopupVideo[] }>(`/beach-pages/${slug}/surf-videos`).then((r) => setItems(r.items)).catch(() => {}); }, [slug]);
  if (!items.length) return null;
  return (
    <div data-testid="beach-surf-videos" className="mt-3 flex flex-wrap gap-2">
      {items.map((v, i) => (
        <button key={v.id} data-testid={`beach-surf-video-${i}`} onClick={() => setOpen(v)}
          className="group flex max-w-md items-center gap-3 rounded-2xl border border-[#FF4E45]/40 bg-[#0B1724]/80 p-1.5 pr-4 text-left backdrop-blur-md transition-colors hover:border-[#FF4E45] hover:bg-[#FF4E45]/10">
          <span className="relative h-11 w-[4.5rem] shrink-0 overflow-hidden rounded-xl">
            <img src={`https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-110" />
            <span className="absolute inset-0 flex items-center justify-center bg-black/25"><Play size={14} fill="#fff" stroke="#fff" /></span>
          </span>
          <span className="min-w-0"><span className="block font-mono text-[10px] uppercase tracking-[0.2em] text-[#FF8A80]">surfing here</span>
            <span className="block truncate text-sm font-semibold text-white">{v.title}</span></span>
        </button>))}
      {open && <VideoPopup v={{ ...open, label: `surfing at ${name}` }} onClose={() => setOpen(null)} />}
    </div>
  );
}
