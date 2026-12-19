import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { usePageMeta } from "../lib/seo";
import { Logo } from "../components/Logo";
import { TidalWalkCard } from "../components/TidalWalks";
import { TIDAL_WALKS } from "../lib/tidalWalks";

export default function TidalWalksPage() {
  usePageMeta("Tidal walks and crossing times · Tide", "Walk out at low tide to St Michael's Mount, Elizabeth Castle, Seymour Tower, Burgh Island and Lihou Island, with this week's likely crossing windows.", "/tidal-walks");
  return (
    <div data-testid="tidal-walks-page" className="min-h-screen bg-[#070F18] px-6 py-10 text-[#F0F9FF]">
      <div className="mx-auto max-w-4xl">
        <div className="flex items-center justify-between">
          <Link to="/" aria-label="Back to Tide"><Logo /></Link>
          <nav className="flex items-center gap-4">
            <Link to="/map" data-testid="tidal-walks-coast-map" className="flex items-center gap-1.5 font-mono text-xs text-[#8BA2B9] hover:text-[#F0F9FF]"><ArrowLeft size={13} /> explore coastlines</Link>
            <Link to="/beaches" data-testid="tidal-walks-all-beaches" className="flex items-center gap-1.5 font-mono text-xs text-[#8BA2B9] hover:text-[#F0F9FF]"><ArrowLeft size={13} /> all beaches</Link>
          </nav>
        </div>
        <p className="mt-12 font-mono text-xs tracking-[0.3em] text-[#38BDF8]">walk out at low tide</p>
        <h1 className="mt-2 font-display text-4xl font-bold tracking-tight sm:text-5xl">tidal walks</h1>
        <p className="mt-3 max-w-xl text-sm text-[#8BA2B9]">causeways and sands that only open when the sea goes out. windows are estimates, times are local, and dimmed rows fall in the dark.</p>
        <div className="mt-10 grid gap-5">{TIDAL_WALKS.map((w) => <TidalWalkCard key={w.id} w={w} />)}</div>
      </div>
    </div>
  );
}
