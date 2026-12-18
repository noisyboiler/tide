export const BACKEND = process.env.REACT_APP_BACKEND_URL as string;
export const API = `${BACKEND}/api`;

export const NEW_WAVE_EVENT = "tide:new-wave";
export const NOTIFS_READ_EVENT = "tide:notifs-read";

export interface User {
  user_id: string;
  name: string;
  handle: string | null;
  bio: string;
  avatar: string;
  banner: string;
  created_at: string;
  is_following?: boolean;
  banner_credit?: { artist: string; license: string; page: string } | null;
}
export interface Me extends User {
  email: string;
  email_alerts: boolean;
  weekly_digest: boolean;
  fav_scenes: string[];
  tide_spots: TideSpot[];
}
export interface TideSpot { name: string; area: string; lat: number; lon: number }
export interface Profile extends User {
  waves_count: number;
  followers_count: number;
  following_count: number;
  is_following: boolean;
  is_me: boolean;
  instagram: string | null;
}
export interface Scene {
  url: string;
  title: string;
  artist: string;
  license: string;
  page: string;
  lat?: number;
  lon?: number;
  region?: string;
}
export interface Wave {
  wave_id: string;
  text: string;
  image: string | null;
  created_at: string;
  shell_count: number;
  ripple_count: number;
  echo_count: number;
  parent_id: string | null;
  reply_to_handle: string | null;
  author: User;
  shelled: boolean;
  rippled: boolean;
  saved: boolean;
  scene?: Scene | null;
  tide_card?: TideCard | null;
}
export interface TideCard {
  name: string;
  area: string;
  lat: number;
  lon: number;
  date: string;
  timezone: string;
  levels: { time: string; height: number }[];
  events: { type: "high" | "low"; time: string; height: number }[];
  sunrise: string | null;
  sunset: string | null;
  best: { day: string; time: string; wave_height: number; tide: string; rating: "calm" | "choppy" | "rough" } | null;
}
export interface FeedItem {
  id: string;
  type: "wave" | "ripple";
  ts: string;
  wave: Wave;
  rippled_by: User | null;
}
export interface FeedPage {
  items: FeedItem[];
  next_cursor: string | null;
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

let onUnauthorized: () => void = () => {};
export function setUnauthorizedHandler(fn: () => void) {
  onUnauthorized = fn;
}

interface Opts {
  method?: string;
  json?: unknown;
  body?: BodyInit;
}

export async function api<T>(path: string, opts: Opts = {}): Promise<T> {
  const init: RequestInit = { method: opts.method || "GET", credentials: "include", headers: { "X-Tide-Client": "web" } };
  if (opts.json !== undefined) {
    init.headers = { "X-Tide-Client": "web", "Content-Type": "application/json" };
    init.body = JSON.stringify(opts.json);
  } else if (opts.body) {
    init.body = opts.body;
  }
  const res = await fetch(`${API}${path}`, init);
  if (!res.ok) {
    if (res.status === 401 && !path.startsWith("/auth/")) onUnauthorized();
    let msg = "Something went wrong";
    try {
      const data = await res.json();
      if (typeof data.detail === "string") msg = data.detail;
    } catch {
      /* non-json body */
    }
    throw new ApiError(res.status, msg);
  }
  return (await res.json()) as T;
}

export const errMsg = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");

export const mediaUrl = (u?: string | null) => (!u ? "" : u.startsWith("/api") ? `${BACKEND}${u}` : u);

async function compress(file: File): Promise<File> {
  if (file.type === "image/gif" || file.size < 600 * 1024) return file;
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.85));
  return blob ? new File([blob], "photo.jpg", { type: "image/jpeg" }) : file;
}

export async function uploadImage(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("Please choose a photo");
  const small = await compress(file);
  if (small.size > 8 * 1024 * 1024) throw new Error("Photo is too large (max 8 MB)");
  const form = new FormData();
  form.append("file", small);
  const res = await api<{ storage_path: string }>("/upload", { method: "POST", body: form });
  return res.storage_path;
}
