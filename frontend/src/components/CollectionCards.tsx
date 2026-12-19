import { Link } from "react-router-dom";
import { ArrowRight, Sunrise, Sunset } from "lucide-react";
import { COLLECTION_STYLE } from "../pages/CollectionPage";

const LISTS = [
  { key: "surf", title: "surf today", line: "rideable waves right now" },
  { key: "family", title: "calm for families", line: "flat, warm water today" },
  { key: "coves", title: "hidden coves", line: "small coves and calas" },
  { key: "baltic", title: "Baltic summer", line: "sandy, warm Baltic shores" },
  { key: "accessible", title: "accessible beaches", line: "step-free, beach wheelchairs" },
  { key: "dogs", title: "dog-friendly beaches", line: "where dogs are welcome" },
  { key: "polar", title: "ice and penguins", line: "wild polar shores and station cams" },
  { key: "sunset", title: "sunset cams", line: "live cams where the sun sets now" },
  { key: "sunrise", title: "sunrise cams", line: "live cams where the sun rises now" },
];
const STYLE = { ...COLLECTION_STYLE, sunset: { icon: Sunset, colour: "#FB923C" }, sunrise: { icon: Sunrise, colour: "#FCD34D" } };

export function CollectionCards() {
  return (
    <section data-testid="collection-cards" className="mt-10">
      <h2 className="font-mono text-xs uppercase tracking-[0.25em] text-[#C9DCEC]">collections</h2>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {LISTS.map(({ key, title, line }) => {
          const { icon: Icon, colour } = STYLE[key as keyof typeof STYLE];
          return (
            <Link key={key} to={key === "sunset" || key === "sunrise" ? `/${key}-cams` : `/collections/${key}`} data-testid={`collection-card-${key}`}
              className="group flex items-center gap-3 rounded-2xl border border-[#1E3A57] bg-[#0B1724] p-4 transition-colors hover:border-[#38BDF8]">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full" style={{ background: `${colour}22` }}><Icon size={18} style={{ color: colour }} /></span>
              <span className="min-w-0 flex-1">
                <span className="block font-display font-semibold group-hover:text-[#7DD3FC]">{title}</span>
                <span className="block text-[11px] text-[#8BA2B9]">{line}</span>
              </span>
              <ArrowRight size={15} className="text-[#577390] transition-transform group-hover:translate-x-0.5 group-hover:text-[#7DD3FC]" />
            </Link>
          );
        })}
      </div>
    </section>
  );
}
