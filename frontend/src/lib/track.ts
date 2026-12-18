type Params = Record<string, string | number | boolean | undefined>;

declare global {
  interface Window { dataLayer?: unknown[] }
}

export function track(event: string, params: Params = {}) {
  (window.dataLayer = window.dataLayer || []).push({ event, ...params });
}
