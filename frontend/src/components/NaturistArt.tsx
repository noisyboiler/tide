const BASE = "https://static.prod-images.emergentagent.com/jobs/859e9764-799f-4021-9262-409e0c358e4d/images/";
const ART = [
  "0515c9daa1f213334de6cb371ac9f0d510a11dba91de6bae72bdb322f61e0c06",
  "7021104d2e90aa50bc53f934e62b2c58d92955b243d868ca77d9334d02efa1e7",
  "9269b0867b709f437daf65dd1bf03e74deadea1a6b9ea36c9fb61dab15833749",
  "1ff703125546e86de7cbf4c2e099471a771eec12c960822398d1228b6fc5c00a",
].map((h) => `${BASE}${h}.jpeg`);

export function NaturistArt({ big = false }: { big?: boolean }) {
  return (
    <figure data-testid="naturist-art" className={big ? "mt-6" : "mt-3"}>
      <div className={`grid grid-cols-4 overflow-hidden ${big ? "gap-2 rounded-3xl" : "gap-1 rounded-xl"}`}>
        {ART.map((src, i) => (
          <div key={src} className={`overflow-hidden ${big ? "aspect-[4/3] rounded-2xl" : "aspect-square rounded-lg"}`}>
            <img src={src} alt="painted naturist beach scene" loading="lazy" data-testid={`naturist-art-${i}`}
              className="h-full w-full object-cover transition-transform duration-500 hover:scale-105" />
          </div>
        ))}
      </div>
      <figcaption className="mt-1 font-mono text-[9px] text-[#577390]">artistic impressions, not this beach</figcaption>
    </figure>
  );
}
