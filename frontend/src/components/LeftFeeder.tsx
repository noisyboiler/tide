import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { formatDistanceToNowStrict } from "date-fns";
import { api, FeedItem, FeedPage } from "../lib/api";

const LIMIT = 4;

export function LeftFeeder({ onOpen }: { onOpen: () => void }) {
  const navigate = useNavigate();
  const [items, setItems] = useState<FeedItem[]>([]);

  useEffect(() => {
    const load = () => !document.hidden && api<FeedPage>("/feed?tab=open").then((p) => setItems(p.items.filter((i) => i.type === "wave").slice(0, LIMIT))).catch(() => {});
    load();
    const t = setInterval(load, 30000);
    return () => clearInterval(t);
  }, []);

  if (!items.length) return null;
  return (
    <aside data-testid="left-feeder" aria-label="Latest waves"
      className="fixed left-6 top-44 z-10 hidden w-64 space-y-3 rounded-2xl bg-[#070F18]/35 p-3.5 opacity-70 backdrop-blur-sm transition-opacity duration-500 hover:opacity-100 lg:block">
      <p className="font-mono text-[9px] uppercase tracking-[0.25em] text-white/60 [text-shadow:0_1px_6px_rgba(0,0,0,0.8)]">latest on the sea</p>
      {items.map(({ id, wave }) => (
        <button key={id} onClick={() => { onOpen(); navigate(`/wave/${wave.wave_id}`); }} data-testid={`left-feeder-wave-${wave.wave_id}`}
          className="tide-rise block w-full text-left [text-shadow:0_1px_8px_rgba(0,0,0,0.85)]">
          <span className="flex items-baseline gap-1.5 text-[11px] text-white/70">
            <span className="truncate font-semibold text-white/90">{wave.author.name}</span>
            <span className="shrink-0 font-mono text-[9px]">{formatDistanceToNowStrict(new Date(wave.created_at))}</span>
          </span>
          <span className="mt-0.5 line-clamp-2 block break-words text-xs leading-snug text-white/80">{wave.text || (wave.scene ? `shared a view of ${wave.scene.title}` : "shared a photo")}</span>
        </button>
      ))}
    </aside>
  );
}
