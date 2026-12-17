import { Link } from "react-router-dom";

export function WaveText({ text, className = "" }: { text: string; className?: string }) {
  const parts = text.split(/([#@][A-Za-z0-9_]+)/g);
  return (
    <p data-testid="wave-content" className={`whitespace-pre-wrap break-words ${className}`}>
      {parts.map((p, i) => {
        if (/^#[A-Za-z0-9_]+$/.test(p))
          return (
            <Link key={i} to={`/search?q=${encodeURIComponent(p)}`} onClick={(e) => e.stopPropagation()} className="text-[#38BDF8] hover:underline">
              {p}
            </Link>
          );
        if (/^@[A-Za-z0-9_]+$/.test(p))
          return (
            <Link key={i} to={`/u/${p.slice(1).toLowerCase()}`} onClick={(e) => e.stopPropagation()} className="text-[#38BDF8] hover:underline">
              {p}
            </Link>
          );
        return <span key={i}>{p}</span>;
      })}
    </p>
  );
}
