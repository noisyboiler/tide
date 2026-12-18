import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from "react";
import { api, Me, setUnauthorizedHandler } from "./api";

interface AuthCtx {
  user: Me | null | undefined;
  setUser: (u: Me | null) => void;
  logout: () => Promise<void>;
}

const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Me | null | undefined>(undefined);

  useEffect(() => {
    setUnauthorizedHandler(() => setUser(null));
    if (window.location.hash.includes("session_id=")) return;
    api<Me>("/auth/me")
      .then(setUser)
      .catch(() => setUser(null));
  }, []);

  const logout = useCallback(async () => {
    try {
      await api("/auth/logout", { method: "POST" });
    } catch {
      /* already signed out */
    }
    window.history.replaceState(null, "", "/");
    setUser(null);
  }, []);

  return <Ctx.Provider value={{ user, setUser, logout }}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthCtx {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useAuth outside AuthProvider");
  return ctx;
}

export function signInWithFacebook() {
  window.location.href = `${process.env.REACT_APP_BACKEND_URL}/api/auth/facebook/start`;
}

export function signInWithGoogle() {
  // REMINDER: DO NOT HARDCODE THE URL, OR ADD ANY FALLBACKS OR REDIRECT URLS, THIS BREAKS THE AUTH
  const redirectUrl = window.location.origin + "/home";
  window.location.href = `https://auth.emergentagent.com/?redirect=${encodeURIComponent(redirectUrl)}`;
}
