import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api, errMsg, User, Wave } from "../lib/api";
import { Currents, SearchBar } from "../components/RightSidebar";
import { CoverOfTheWeek } from "../components/CoverOfTheWeek";
import { UserRow } from "../components/UserRow";
import { WaveCard } from "../components/WaveCard";
import { TideLoader } from "../components/TideLoader";

interface Results {
  people: User[];
  waves: Wave[];
}

export default function SearchPage() {
  const [params] = useSearchParams();
  const q = params.get("q") || "";
  const [tab, setTab] = useState<"waves" | "people">(q.startsWith("@") ? "people" : "waves");
  const [res, setRes] = useState<Results | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    setRes(null);
    setError("");
    if (!q) return;
    api<Results>(`/search?q=${encodeURIComponent(q)}`).then(setRes).catch((e) => setError(errMsg(e)));
  }, [q]);

  const tabCls = (on: boolean) => `relative flex-1 py-3.5 text-sm font-semibold transition-colors hover:bg-[#102235]/30 ${on ? "text-[#F0F9FF]" : "text-[#8BA2B9]"}`;
  return (
    <div data-testid="search-page">
      <div className="sticky top-0 z-30 border-b border-[#1E3A57] bg-[#070F18]/90 backdrop-blur-md max-sm:top-[57px]">
        <div className="p-3"><SearchBar initial={q} testId="search-input" /></div>
        {q && (
          <div className="flex">
            {(["waves", "people"] as const).map((t) => (
              <button key={t} data-testid={`search-tab-${t}`} onClick={() => setTab(t)} className={tabCls(tab === t)}>
                {t === "waves" ? "Waves" : "Sailors"} {res && <span className="font-mono text-xs text-[#577390]">{t === "waves" ? res.waves.length : res.people.length}</span>}
                {tab === t && <span className="absolute bottom-0 left-1/3 right-1/3 h-1 rounded-full bg-[#38BDF8]" />}
              </button>
            ))}
          </div>
        )}
      </div>
      {!q && (
        <div className="px-8 py-16">
          <h2 className="font-display text-2xl font-semibold">Explore the sea</h2>
          <p className="mt-2 text-sm text-[#8BA2B9]">Search for sailors by name or @handle, or find waves by a word or #hashtag.</p>
          <div className="mt-8 space-y-4 lg:hidden" data-testid="search-page-currents"><Currents /><CoverOfTheWeek /></div>
        </div>
      )}
      {error && <p className="p-8 text-center text-sm text-[#FF6B6B]">{error}</p>}
      {q && !res && !error && <TideLoader label="Sounding the depths" />}
      {res && tab === "waves" && (
        <div data-testid="search-wave-results">
          {res.waves.length === 0 && <p className="px-6 py-12 text-center text-sm text-[#577390]">No waves match “{q}”.</p>}
          {res.waves.map((w) => <WaveCard key={w.wave_id} wave={w} onDeleted={(id) => setRes({ ...res, waves: res.waves.filter((x) => x.wave_id !== id) })} />)}
        </div>
      )}
      {res && tab === "people" && (
        <div data-testid="search-people-results" className="p-2">
          {res.people.length === 0 && <p className="px-6 py-12 text-center text-sm text-[#577390]">No sailors match “{q}”.</p>}
          {res.people.map((u) => <UserRow key={u.user_id} person={u} showBio />)}
        </div>
      )}
    </div>
  );
}
