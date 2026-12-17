import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Search } from "lucide-react";
import { api, User } from "../lib/api";
import { UserRow } from "./UserRow";

export function SearchBar({ initial = "", testId = "sidebar-search-input" }: { initial?: string; testId?: string }) {
  const [q, setQ] = useState(initial);
  const navigate = useNavigate();
  useEffect(() => setQ(initial), [initial]);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (q.trim()) navigate(`/search?q=${encodeURIComponent(q.trim())}`);
      }}
      className="flex items-center gap-3 rounded-full border border-[#1E3A57] bg-[#102235] px-4 py-2.5 text-sm transition focus-within:border-[#38BDF8] focus-within:ring-1 focus-within:ring-[#38BDF8]"
    >
      <Search size={17} className="text-[#577390]" />
      <input data-testid={testId} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search sailors, waves, #tags" className="w-full bg-transparent text-[#F0F9FF] outline-none placeholder:text-[#577390]" />
    </form>
  );
}

const CURRENTS = ["#tidereport", "#sailing", "#shells", "#reefs", "#marinelife"];

export function RightSidebar() {
  const [people, setPeople] = useState<User[] | null>(null);
  const navigate = useNavigate();
  useEffect(() => {
    api<User[]>("/users/suggestions").then(setPeople).catch(() => setPeople([]));
  }, []);

  return (
    <aside className="sticky top-0 hidden h-screen w-[320px] shrink-0 space-y-4 overflow-y-auto p-4 lg:block xl:w-[350px]">
      <SearchBar />
      <section data-testid="who-to-follow-card" className="rounded-2xl border border-[#1E3A57]/60 bg-[#0B1724] p-4">
        <h2 className="mb-2 font-display text-lg font-semibold">Sailors to follow</h2>
        {people === null && <p className="text-sm text-[#577390]">Scanning the horizon…</p>}
        {people?.length === 0 && <p className="text-sm text-[#577390]">You're following everyone in these waters.</p>}
        {people?.map((p) => <UserRow key={p.user_id} person={p} />)}
      </section>
      <section className="rounded-2xl border border-[#1E3A57]/60 bg-[#0B1724] p-4" data-testid="currents-card">
        <h2 className="mb-1 font-display text-lg font-semibold">Currents to explore</h2>
        <p className="mb-3 text-xs text-[#577390]">Hashtags sailors use</p>
        <div className="flex flex-wrap gap-2">
          {CURRENTS.map((t) => (
            <button key={t} data-testid={`current-${t.slice(1)}`} onClick={() => navigate(`/search?q=${encodeURIComponent(t)}`)} className="rounded-full border border-[#1E3A57] px-3 py-1 font-mono text-xs text-[#38BDF8] transition hover:border-[#38BDF8] hover:bg-[#38BDF8]/10">
              {t}
            </button>
          ))}
        </div>
      </section>
      <p className="px-2 font-mono text-[11px] text-[#577390]">Tide · a calmer sea of conversation</p>
    </aside>
  );
}
