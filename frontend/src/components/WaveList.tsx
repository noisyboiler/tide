import { useCallback, useEffect, useState } from "react";
import { api, errMsg, FeedItem, FeedPage, Wave } from "../lib/api";
import { WaveCard } from "./WaveCard";
import { TideLoader } from "./TideLoader";

interface Props {
  path: string;
  empty: React.ReactNode;
  prepend?: FeedItem[];
  dropUnsaved?: boolean;
  live?: boolean;
}

export function WaveList({ path, empty, prepend = [], dropUnsaved, live }: Props) {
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
  const [incoming, setIncoming] = useState<FeedItem[]>([]);

  useEffect(() => {
    if (!live || !items) return;
    const newest = items[0]?.ts || "";
    const known = new Set([...items, ...prepend].map((i) => i.wave.wave_id));
    const poll = setInterval(() => {
      api<FeedPage>(path)
        .then((p) => setIncoming(p.items.filter((i) => i.ts > newest && !known.has(i.wave.wave_id))))
        .catch(() => {});
    }, 12000);
    return () => clearInterval(poll);
  }, [live, items, prepend, path]);

  const idKey = (items || []).slice(0, 100).map((i) => i.wave.wave_id).join(",");
  useEffect(() => {
    if (!idKey) return;
    const tick = setInterval(() => {
      if (document.hidden) return;
      api<Record<string, Pick<Wave, "shell_count" | "ripple_count" | "echo_count">>>("/waves/counts", { method: "POST", json: { ids: idKey.split(",") } })
        .then((c) => setItems((cur) => cur && cur.map((i) => {
          const n = c[i.wave.wave_id];
          if (!n || (n.shell_count === i.wave.shell_count && n.ripple_count === i.wave.ripple_count && n.echo_count === i.wave.echo_count)) return i;
          return { ...i, wave: { ...i.wave, ...n } };
        })))
        .catch(() => {});
    }, 10000);
    return () => clearInterval(tick);
  }, [idKey]);

  const showIncoming = () => {
    setItems((cur) => [...incoming, ...(cur || [])]);
    setIncoming([]);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  if (error && !items) return <p className="p-8 text-center text-sm text-[#FF6B6B]" data-testid="feed-error">{error}</p>;
  if (!items) return <TideLoader label="Reading the currents" />;
  const seen = new Set(items.map((i) => i.wave.wave_id));
  const all = [...prepend.filter((p) => !seen.has(p.wave.wave_id)), ...items].filter((i) => !sunk.has(i.wave.wave_id));
  if (all.length === 0) return <div data-testid="feed-empty">{empty}</div>;
  return (
    <div data-testid="wave-list">
      {incoming.length > 0 && (
        <div className="sticky top-16 z-20 flex justify-center py-2 max-sm:top-28">
          <button data-testid="new-waves-pill" onClick={showIncoming}
            className="tide-rise tide-btn rounded-full bg-[#38BDF8] px-5 py-2 text-sm font-bold text-[#070F18] shadow-[0_0_24px_rgba(56,189,248,0.5)]">
            ↑ {incoming.length} new {incoming.length === 1 ? "wave" : "waves"} rolling in
          </button>
        </div>
      )}
      {all.map((i) => <WaveCard key={i.id} wave={i.wave} rippledBy={i.rippled_by} onDeleted={remove} onUnsaved={dropUnsaved ? remove : undefined} />)}
      {cursor && (
        <button data-testid="load-more-btn" onClick={loadMore} disabled={more} className="w-full py-5 text-sm font-semibold text-[#38BDF8] transition hover:bg-[#102235]/40">
          {more ? "Pulling in more…" : "Load older waves"}
        </button>
      )}
    </div>
  );
}
