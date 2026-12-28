import { Link } from "react-router-dom";

const IMG = "https://upload.wikimedia.org/wikipedia/commons/4/4d/Nudist_Beach_Warning%2C_Studland_-_geograph.org.uk_-_415106.jpg";
const SRC = "https://commons.wikimedia.org/wiki/File:Nudist_Beach_Warning,_Studland_-_geograph.org.uk_-_415106.jpg";

export function StudlandTreat() {
  return (
    <section data-testid="studland-treat" className="mx-auto mt-10 max-w-6xl overflow-hidden rounded-3xl border border-[#FDBA74]/25 bg-[#0B1724] md:grid md:grid-cols-[1.3fr_1fr]">
      <Link to="/beach/knoll-beach-studland" data-testid="studland-treat-photo" className="group block overflow-hidden">
        <img src={IMG} alt="Sign on Studland beach: naturists area starts 900 metres from this point" loading="lazy"
          className="aspect-[4/3] h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" />
      </Link>
      <div className="flex flex-col justify-center gap-3 p-6 sm:p-8">
        <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-[#FDBA74]">you scrolled all the way down · here's a treat</p>
        <h2 className="font-display text-2xl font-bold text-[#F0F9FF] sm:text-3xl">Studland Naturist Beach</h2>
        <p className="text-sm leading-relaxed text-[#C9DCEC]">a long clothing-optional stretch of soft sand on the National Trust's Studland Bay in Dorset, one of Britain's best-known naturist beaches. dunes behind, shallow water in front, and views to Old Harry Rocks</p>
        <Link to="/beach/knoll-beach-studland" data-testid="studland-treat-link" className="w-fit rounded-full bg-[#FDBA74] px-4 py-2 font-mono text-[11px] font-semibold text-[#070F18] transition-transform hover:scale-105">tides and weather at Studland →</Link>
        <a href={SRC} target="_blank" rel="noreferrer" data-testid="studland-treat-credit" className="font-mono text-[9px] text-[#577390] hover:text-[#8BA2B9]">© Robin Lucas, CC BY-SA 2.0 · via Wikimedia Commons</a>
      </div>
    </section>
  );
}
