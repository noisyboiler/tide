export function TideLoader({ full, label }: { full?: boolean; label?: string }) {
  return (
    <div
      data-testid="tide-loader"
      className={`flex flex-col items-center justify-center gap-3 text-[#8BA2B9] ${full ? "min-h-screen bg-[#070F18]" : "py-14"}`}
    >
      <div className="tide-bars" aria-hidden>
        <span />
        <span />
        <span />
        <span />
        <span />
      </div>
      {label && <p className="font-mono text-xs tracking-widest uppercase">{label}</p>}
    </div>
  );
}
