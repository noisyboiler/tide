import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { FeedItem, NEW_WAVE_EVENT, Wave } from "../lib/api";
import { Composer } from "../components/Composer";
import { WaveList } from "../components/WaveList";
import { MySpace } from "../components/MySpace";

const toItem = (w: Wave): FeedItem => ({ id: `wave_${w.wave_id}`, type: "wave", ts: w.created_at, wave: w, rippled_by: null });

export default function Feed() {
  const [params] = useSearchParams();
  const raw = params.get("tab");
  const tab = raw === "harbor" || raw === "space" ? raw : "open";
  const [fresh, setFresh] = useState<FeedItem[]>([]);

  useEffect(() => setFresh([]), [tab]);
  useEffect(() => {
    const handler = (e: Event) => setFresh((cur) => [toItem((e as CustomEvent<Wave>).detail), ...cur]);
    window.addEventListener(NEW_WAVE_EVENT, handler);
    return () => window.removeEventListener(NEW_WAVE_EVENT, handler);
  }, []);

  const tabCls = (active: boolean) =>
    `relative flex-1 py-4 text-center text-sm font-semibold transition-colors hover:bg-[#102235]/30 ${active ? "text-[#38BDF8]" : "text-[#8BA2B9] hover:text-[#F0F9FF]"}`;

  return (
    <div data-testid="feed-page">
      <div className="sticky top-0 z-30 flex border-b border-[#1E3A57] bg-[#070F18]/85 backdrop-blur-md max-sm:top-[57px]">
        <Link to="/home" data-testid="tab-open-sea" className={tabCls(tab === "open")}>
          Open Sea
          {tab === "open" && <span className="absolute bottom-0 left-1/3 right-1/3 h-1 rounded-full bg-[#38BDF8] shadow-[0_0_10px_#38BDF8]" />}
        </Link>
        <Link to="/home?tab=harbor" data-testid="tab-my-harbor" className={tabCls(tab === "harbor")}>
          My Harbor
          {tab === "harbor" && <span className="absolute bottom-0 left-1/3 right-1/3 h-1 rounded-full bg-[#38BDF8] shadow-[0_0_10px_#38BDF8]" />}
        </Link>
        <Link to="/home?tab=space" data-testid="tab-my-space" className={tabCls(tab === "space")}>
          My Space
          {tab === "space" && <span className="absolute bottom-0 left-1/3 right-1/3 h-1 rounded-full bg-[#38BDF8] shadow-[0_0_10px_#38BDF8]" />}
        </Link>
      </div>
      {tab === "space" ? <MySpace /> : (
        <>
      <Composer onPosted={(w) => setFresh((cur) => [toItem(w), ...cur])} />
      <WaveList
        key={tab}
        path={`/feed?tab=${tab}`}
        live={tab === "open"}
        prepend={fresh}
        empty={
          <div className="px-8 py-16">
            <h2 className="font-display text-2xl font-semibold">{tab === "harbor" ? "Your harbor is quiet" : "Calm waters"}</h2>
            <p className="mt-2 text-sm text-[#8BA2B9]">
              {tab === "harbor" ? "Follow a few sailors and their waves will drift in here." : "No waves yet. Be the first to cast one."}
            </p>
          </div>
        }
      />
        </>
      )}
    </div>
  );
}
