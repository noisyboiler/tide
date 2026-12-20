import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { api } from "../lib/api";

interface Data { name: string; km2: number; items: { slug: string; name: string; area: string; unnamed?: boolean }[] }

export default function LakePage() {
  const { slug } = useParams();
  const [d, setD] = useState<Data | null>(null);
  const [err, setErr] = useState(false);
  useEffect(() => { setD(null); api<Data>(`/lakes/${slug}`).then((r) => { setD(r); document.title = `Beaches on ${r.name} · Tide`; }).catch(() => setErr(true)); }, [slug]);
  return (
    <main className="min-h-screen bg-[#070F18] px-5 py-10 text-[#E6F0F8] sm:px-10">
      <div className="mx-auto max-w-3xl">
        <Link to="/" data-testid="lake-page-home" className="inline-flex items-center gap-1 font-mono text-xs text-[#7DD3FC] hover:underline"><ArrowLeft size={13} /> Tide</Link>
        {err ? <p data-testid="lake-page-error" className="mt-8 text-sm text-[#FCA5A5]">we couldn't find that lake</p> : !d ? <p className="mt-8 text-sm text-[#8BA2B9]">loading…</p> : <>
          <h1 data-testid="lake-page-name" className="mt-6 font-display text-4xl font-bold sm:text-5xl">{d.name}</h1>
          <p className="mt-2 text-sm text-[#8BA2B9]">{d.items.length.toLocaleString()} beaches · {d.km2.toLocaleString()} km² of fresh water, no tides</p>
          <ul className="mt-6 divide-y divide-[#1E3A57]">{d.items.map((b, i) => (
            <li key={b.slug}><Link to={`/beach/${b.slug}`} data-testid={`lake-beach-${i}`} className="group block py-2">
              <span className={`block font-semibold group-hover:text-[#86EFAC] ${b.unnamed ? "font-normal text-[#C9DCEC]" : ""}`}>{b.name}</span>
              <span className="block truncate text-xs text-[#8BA2B9]">{b.area}</span>
            </Link></li>
          ))}</ul>
        </>}
      </div>
    </main>
  );
}
