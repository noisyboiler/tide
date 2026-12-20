import { useEffect } from "react";
import { useNavigate } from "react-router-dom";

const WORDS = ["nude", "naughty"];
export const nudeMode = () => sessionStorage.getItem("tide-nude") === "1";
export const setNudeMode = (on: boolean) => (on ? sessionStorage.setItem("tide-nude", "1") : sessionStorage.removeItem("tide-nude"));

export function useSecretWords() {
  const navigate = useNavigate();
  useEffect(() => {
    let typed = "";
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.ctrlKey || e.metaKey || e.altKey || (t && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName)))) return;
      if (e.key.length !== 1) return;
      typed = (typed + e.key.toLowerCase()).slice(-12);
      if (!WORDS.some((w) => typed.endsWith(w))) return;
      typed = "";
      if (nudeMode()) { setNudeMode(false); window.location.assign("/"); return; }
      setNudeMode(true);
      navigate("/map?nude=1&lat=30&lon=10&z=2");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navigate]);
}

export function SecretWords() {
  useSecretWords();
  return null;
}
