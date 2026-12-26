const M = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function SpillMonths({ months, year, km }: { months: number[]; year: number; km: number }) {
  const top = Math.max(1, ...months);
  const worst = months.indexOf(Math.max(...months));
  return (
    <div data-testid="beach-spill-history" className="mt-5 rounded-2xl bg-[#070F18]/60 p-4">
      <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-[#FCA5A5]">sewage spills within {km} km, {year}</p>
      <div className="mt-3 flex h-28 items-end gap-1.5">
        {months.map((n, i) => (
          <div key={i} data-testid={`spill-month-${i + 1}`} title={`${M[i]}: ${n} spill${n === 1 ? "" : "s"}`} className="flex flex-1 flex-col items-center justify-end gap-1">
            {n > 0 && <span className="font-mono text-[10px] text-[#FCA5A5]">{n}</span>}
            <div className="w-full rounded-t-md transition-[height] duration-700" style={{ height: `${n ? Math.max(6, (n / top) * 80) : 2}px`, background: n ? (i === worst ? "#F87171" : "#F87171aa") : "#1E3A57" }} />
            <span className="font-mono text-[9px] text-[#8BA2B9]">{M[i].slice(0, 1)}<span className="hidden sm:inline">{M[i].slice(1)}</span></span>
          </div>
        ))}
      </div>
      <p className="mt-2 text-xs text-[#C9DCEC]">{months.some(Boolean) ? <>most spills in <b>{M[worst]}</b> ({months[worst]})</> : "no spills recorded nearby this year"}</p>
      <p className="mt-1 text-[10px] text-[#577390]">spill starts seen by Tide in the water companies' live feeds. older months may be missing spills that ended before Tide saw them</p>
    </div>
  );
}
