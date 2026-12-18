import { useCallback, useEffect, useState } from "react";
import { api, errMsg, FeedItem, FeedPage } from "../lib/api";
import { WaveCard } from "./WaveCard";
import { TideLoader } from "./TideLoader";

interface Props {
  path: string;
  empty: React.ReactNode;
  prepend?: FeedItem[];
  dropUnsaved?: boolean;
}

export function WaveList({ path, empty, prepend = [], dropUnsaved }: Props) {
  const [items, setItems] = useState<FeedItem[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [more, setMore] = useState(false);

  const load = useCallback(async (before?: string) => {
    const sep = path.includes("?") ? "&" : "?";
    const page = await api<FeedPage>(`${path}${before ? `${sep}before=${encodeURIComponent(before)}` : ""}`);
    setCursor(page.next_cursor);
    return page.items;
  }, [path]);

  useEffect(() => {
    setItems(null);
    setError("");
    load().then(setItems).catch((e) => setError(errMsg(e)));
  }, [load]);

  const loadMore = async () => {
    if (!cursor) return;
    setMore(true);
    try {
      const next = await load(cursor);
      setItems((cur) => [...(cur || []), ...next]);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setMore(false);
    }
  };

  const [sunk, setSunk] = useState<Set<string>>(new Set());
  const remove = (id: string) => setSunk((cur) => new Set(cur).add(id));

  if (error && !items) return <p className="p-8 text-center text-sm text-[#FF6B6B]" data-testid="feed-error">{error}</p>;
  if (!items) return <TideLoader label="Reading the currents" />;
  const seen = new Set(items.map((i) => i.wave.wave_id));
  const all = [...prepend.filter((p) => !seen.has(p.wave.wave_id)), ...items].filter((i) => !sunk.has(i.wave.wave_id));
  if (all.length === 0) return <div data-testid="feed-empty">{empty}</div>;
  return (
    <div data-testid="wave-list">
      {all.map((i) => <WaveCard key={i.id} wave={i.wave} rippledBy={i.rippled_by} onDeleted={remove} onUnsaved={dropUnsaved ? remove : undefined} />)}
      {cursor && (
        <button data-testid="load-more-btn" onClick={loadMore} disabled={more} className="w-full py-5 text-sm font-semibold text-[#38BDF8] transition hover:bg-[#102235]/40">
          {more ? "Pulling in more…" : "Load older waves"}
        </button>
      )}
    </div>
  );
}
