export function photoKey(url: string): string {
  const u = url.split("?")[0];
  const wm = u.match(/(?:upload|thumb)\.wikimedia\.org\/wikipedia\/[^/]+\/(?:thumb\/)?[0-9a-f]\/[0-9a-f]{2}\/([^/]+)/);
  if (wm) return `wm:${decodeURIComponent(wm[1]).toLowerCase()}`;
  const fl = u.match(/staticflickr\.com\/(?:\d+\/)*(\d+)_/);
  if (fl) return `fl:${fl[1]}`;
  return u.replace(/\/\d+px-/, "/").toLowerCase();
}

export function uniquePics<T extends { url: string; title?: string }>(pics: T[], skip: Set<string> = new Set()): T[] {
  const seen = new Set(skip);
  return pics.filter((p) => {
    const k = photoKey(p.url);
    const t = (p.title || "").trim().toLowerCase();
    if (seen.has(k) || (t.length > 12 && seen.has(`t:${t}`))) return false;
    seen.add(k);
    if (t.length > 12) seen.add(`t:${t}`);
    return true;
  });
}
