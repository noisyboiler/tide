import { Repeat2, Shell } from "lucide-react";
import { WaveList } from "../components/WaveList";

const COPY = {
  shells: { icon: Shell, title: "Shells", sub: "The waves you've collected", empty: "Tap the shell on any wave you love to collect it here." },
  ripples: { icon: Repeat2, title: "Ripples", sub: "The waves you've passed along to your crew", empty: "Ripple a good wave and it will show up here." },
};

export default function CollectedPage({ kind }: { kind: "shells" | "ripples" }) {
  const { icon: Icon, title, sub, empty } = COPY[kind];
  return (
    <div data-testid={`${kind}-page`}>
      <div className="sticky top-0 z-30 border-b border-[#1E3A57] bg-[#070F18]/85 px-4 py-3 backdrop-blur-md max-sm:top-[57px]">
        <h1 className="flex items-center gap-2 font-display text-xl font-semibold"><Icon size={20} className="text-[#38BDF8]" /> {title}</h1>
        <p className="text-xs text-[#8BA2B9]">{sub} · only you can see this list</p>
      </div>
      <WaveList key={kind} path={`/me/collected?kind=${kind}`}
        empty={<p data-testid={`${kind}-empty`} className="px-8 py-16 text-sm text-[#8BA2B9]">{empty}</p>} />
    </div>
  );
}
