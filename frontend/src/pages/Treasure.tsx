import { Gem } from "lucide-react";
import { WaveList } from "../components/WaveList";

export default function TreasurePage() {
  return (
    <div data-testid="treasure-page">
      <div className="sticky top-0 z-30 border-b border-[#1E3A57] bg-[#070F18]/85 px-4 py-3 backdrop-blur-md max-sm:top-[57px]">
        <h1 className="flex items-center gap-2 font-display text-xl font-semibold"><Gem size={20} className="text-[#F59E0B]" /> Treasure Chest</h1>
        <p className="text-xs text-[#8BA2B9]">Only you can see the waves you save here</p>
      </div>
      <WaveList
        path="/bookmarks"
        dropUnsaved
        empty={
          <div className="px-8 py-16" data-testid="treasure-empty">
            <h2 className="font-display text-2xl font-semibold">Your chest is empty</h2>
            <p className="mt-2 text-sm text-[#8BA2B9]">Tap the gem on any wave to keep it here for later.</p>
          </div>
        }
      />
    </div>
  );
}
