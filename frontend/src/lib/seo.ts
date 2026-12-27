import { useEffect } from "react";

const SITE = "https://tide.cool";

const setMeta = (selector: string, attr: string, value: string) => document.querySelector(selector)?.setAttribute(attr, value);

export function usePageMeta(title: string, description?: string, path = window.location.pathname) {
  useEffect(() => {
    document.title = title;
    let link = document.querySelector('link[rel="canonical"]');
    if (!link) { link = document.createElement("link"); link.setAttribute("rel", "canonical"); document.head.appendChild(link); }
    link.setAttribute("href", `${SITE}${path}`);
    setMeta('meta[property="og:url"]', "content", `${SITE}${path}`);
    setMeta('meta[property="og:title"]', "content", title);
    if (description) {
      setMeta('meta[name="description"]', "content", description);
      setMeta('meta[property="og:description"]', "content", description);
    }
  }, [title, description, path]);
}
