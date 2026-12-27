import { Play } from "lucide-react";

const VIDEOS: [string, string, string][] = [
  ["Nazaré big waves", "Praia do Norte, Portugal", "Nazare big wave surfing"],
  ["Pipeline barrels", "Oahu, Hawaii", "Banzai Pipeline surfing"],
  ["Teahupo'o", "Tahiti, French Polynesia", "Teahupoo surfing"],
  ["Jaws (Pe'ahi)", "Maui, Hawaii", "Jaws Peahi big wave surfing"],
  ["Mavericks", "California, USA", "Mavericks big wave surfing"],
  ["Jeffreys Bay", "South Africa", "Jeffreys Bay surfing"],
  ["Uluwatu", "Bali, Indonesia", "Uluwatu surfing"],
  ["Hossegor", "France", "Hossegor surfing La Graviere"],
  ["Cloudbreak", "Fiji", "Cloudbreak Fiji surfing"],
  ["Snapper Rocks", "Gold Coast, Australia", "Snapper Rocks Superbank surfing"],
  ["Learn to surf", "beginner tips", "learn to surf beginner tips"],
  ["Spot a rip current", "beach safety", "how to spot a rip current"],
];

export function SurfVideos({ className = "" }: { className?: string }) {
  return (
    <section data-testid="surf-videos" className={`${className} rounded-3xl border border-[#FF4E45]/30 bg-[#070F18]/60 p-4 backdrop-blur-md`}>
      <h2 className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.25em] text-[#FF8A80]"><Play size={12} /> surfing videos on YouTube</h2>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">{VIDEOS.map(([title, where, q], i) => (
        <li key={title}><a data-testid={`surf-video-${i}`} href={`https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`} target="_blank" rel="noopener noreferrer"
          className="group flex items-center gap-3 rounded-2xl border border-[#1E3A57] px-3 py-2 transition-colors hover:border-[#FF4E45]/70 hover:bg-[#FF4E45]/10">
          <span className="flex h-8 w-11 shrink-0 items-center justify-center rounded-lg bg-[#FF0033] transition-transform group-hover:scale-105"><Play size={14} fill="#fff" stroke="#fff" /></span>
          <span className="min-w-0"><span className="block truncate text-sm font-semibold text-white">{title}</span><span className="block truncate font-mono text-[10px] text-[#8BA2B9]">{where}</span></span>
        </a></li>))}</ul>
      <p className="mt-3 text-[10px] text-[#577390]">opens YouTube search results in a new tab. videos belong to their creators</p>
    </section>
  );
}
