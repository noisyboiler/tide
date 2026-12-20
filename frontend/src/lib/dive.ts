export interface DiveCentre { name: string; lat: number; lon: number; km: number; website?: string | null; phone?: string | null }

export function depthMetres(depth?: string | null): number | null {
  const nums = (depth || "").replace(",", ".").match(/\d+(\.\d+)?/g);
  if (!nums) return null;
  const m = Math.max(...nums.map(Number));
  return /ft|feet/i.test(depth || "") ? Math.round(m * 0.3048) : m;
}

export function diveLevel(depth?: string | null): { label: string; colour: string } {
  const m = depthMetres(depth);
  if (m == null) return { label: "depth not recorded, ask a local dive centre", colour: "#8BA2B9" };
  if (m <= 5) return { label: "snorkel or beginner dive", colour: "#4ADE80" };
  if (m <= 18) return { label: "beginner dive, open water certificate", colour: "#4ADE80" };
  if (m <= 30) return { label: "advanced dive, advanced certificate", colour: "#FCD34D" };
  if (m <= 40) return { label: "deep dive, deep specialty certificate", colour: "#FB923C" };
  return { label: "technical dive only, beyond recreational limits", colour: "#F87171" };
}
