import { useState } from "react";
import { Play } from "lucide-react";
import { PopupVideo, VideoPopup } from "./SurfVideos";

const VIDEOS: [string, string, string, string][] = [
  ["tJoEJ2TmiwU", "The naturist beach and naturist cyclists' parade in Brighton", "Mel's Life in England", "everyone"],
  ["nUwu7sBZUjk", "7 best gay nude beaches in Spain & Portugal", "Two Gay Expats", "gay"],
  ["H532B7HtdC8", "Best gay nude vacation spots around the world", "TwoBadTourists", "gay"],
  ["L0-Kp4T0Dzk", "Balmins Beach, Sitges: Spain's favourite gay nude beach", "Two Gay Expats", "gay"],
  ["bIAN9ojCmTg", "Gay Gran Canaria: Maspalomas and nude beach tips", "Two Gay Expats", "gay"],
  ["HFl0wbajt4Q", "How to find the gay nude beach in Maspalomas, Gran Canaria", "Riko Rick", "gay"],
  ["0lOAUA-OCUE", "Beach Bums: Hanlan's Point, Toronto's clothing-optional beach", "McKenna Hart", "everyone"],
  ["GekxqWX8kb0", "Gay naked camp: a weekend with Gay Naturists International", "Ravi Round The World", "gay"],
  ["ApD5TN-O4Q8", "Jan Gay: the lesbian pioneer who brought nudism to America", "Planet Nude", "lesbian"],
  ["RQ-FvhVlEoU", "Working at a nudist campsite | My Body My Rules", "Channel 4 Documentaries", "women"],
  ["YBWvx7v_g9Q", "Beyond the misconceptions: a married couple on naturism", "Hiking Without A Stitch", "couples"],
  ["u5QwhwMoMEw", "A naked conversation with Nick and Lins of Naked Wanderings", "Hector Martinez", "couples"],
  ["K6FrJP7zFYU", "My grandparents met at a nudist club | Nude to Me", "CBC Docs", "couples"],
  ["WHQKzEuwAqI", "Naturism and psychological wellness, with Dr Ronna Krozy", "Humanist Society of Greater Phoenix", "everyone"],
];

const TAGS = ["all", "gay", "lesbian", "couples", "women"] as const;
const weekNo = () => Math.floor((Date.now() / 86400000 + 3) / 7);

export function VideoOfWeek({ testId = "video-of-week" }: { testId?: string }) {
  const [open, setOpen] = useState<PopupVideo | null>(null);
  const [id, title, author, tag] = VIDEOS[weekNo() % VIDEOS.length];
  return (
    <section data-testid={testId} className="overflow-hidden rounded-3xl border border-[#E879F9]/30 bg-[#0B1724]/80 sm:grid sm:grid-cols-[1.2fr_1fr]">
      <button type="button" data-testid={`${testId}-play`} onClick={() => setOpen({ id, title, author })} className="group relative block aspect-video overflow-hidden">
        <img src={`https://i.ytimg.com/vi/${id}/hqdefault.jpg`} alt="" className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" />
        <span className="absolute inset-0 flex items-center justify-center bg-black/25"><span className="flex h-11 w-16 items-center justify-center rounded-xl bg-[#FF0033] transition-transform group-hover:scale-110"><Play size={20} fill="#fff" stroke="#fff" /></span></span>
      </button>
      <div className="flex flex-col justify-center gap-2 p-5 sm:p-7">
        <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-[#F0ABFC]">video of the week · {tag}</p>
        <h2 data-testid={`${testId}-title`} className="font-display text-xl font-bold text-white sm:text-2xl">{title}</h2>
        <p className="font-mono text-[10px] text-[#8BA2B9]">by {author} · plays from YouTube · new pick every Monday</p>
      </div>
      {open && <VideoPopup v={open} onClose={() => setOpen(null)} />}
    </section>
  );
}

export function NudeVideos({ testId = "nude-videos", title = "bonus videos" }: { testId?: string; title?: string }) {
  const [open, setOpen] = useState<PopupVideo | null>(null);
  const [tag, setTag] = useState<(typeof TAGS)[number]>("all");
  const shown = VIDEOS.filter((v) => tag === "all" || v[3] === tag);
  return (
    <section data-testid={testId} className="mx-auto max-w-6xl rounded-3xl border border-[#E879F9]/30 bg-[#0B1724]/80 p-5">
      <h2 className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.25em] text-[#F0ABFC]"><Play size={12} /> {title}</h2>
      <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto">{TAGS.map((t) => (
        <button key={t} type="button" data-testid={`${testId}-filter-${t}`} aria-pressed={tag === t} onClick={() => setTag(t)}
          className={`shrink-0 rounded-full border px-3 py-1 font-mono text-[10px] transition-colors ${tag === t ? "border-[#E879F9] bg-[#E879F9] text-[#070F18]" : "border-[#E879F9]/40 text-[#F0ABFC] hover:bg-[#E879F9]/10"}`}>{t}</button>))}
      </div>
      <ul className="no-scrollbar mt-4 flex gap-3 overflow-x-auto sm:grid sm:grid-cols-2 lg:grid-cols-4">{shown.map(([id, title, author, vtag], i) => (
        <li key={id} className="w-60 shrink-0 sm:w-auto"><button data-testid={`${testId}-${i}`} onClick={() => setOpen({ id, title, author })}
          className="group block w-full overflow-hidden rounded-2xl border border-[#1E3A57] text-left transition-colors hover:border-[#E879F9]/70">
          <span className="relative block aspect-video overflow-hidden">
            <img src={`https://i.ytimg.com/vi/${id}/mqdefault.jpg`} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-110" />
            <span data-testid={`${testId}-${i}-tag`} className="absolute left-2 top-2 z-10 rounded-full bg-black/70 px-2 py-0.5 font-mono text-[9px] uppercase tracking-wider text-[#F0ABFC]">{vtag}</span>
            <span className="absolute inset-0 flex items-center justify-center bg-black/25"><span className="flex h-7 w-10 items-center justify-center rounded-lg bg-[#FF0033]"><Play size={13} fill="#fff" stroke="#fff" /></span></span>
          </span>
          <span className="block p-2.5"><span className="line-clamp-2 text-sm font-semibold text-white">{title}</span><span className="mt-0.5 block truncate font-mono text-[10px] text-[#8BA2B9]">{author}</span></span>
        </button></li>))}</ul>
      <p className="mt-3 text-[10px] text-[#577390]">travel guides and documentaries about naturism for gay, lesbian and straight visitors · videos play from YouTube and belong to their creators · some may ask you to sign in to YouTube to confirm your age</p>
      {open && <VideoPopup v={open} onClose={() => setOpen(null)} />}
    </section>
  );
}
