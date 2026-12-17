import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { api, Me } from "../lib/api";
import { useAuth } from "../lib/auth";
import { TideLoader } from "../components/TideLoader";

export default function AuthCallback() {
  const { setUser } = useAuth();
  const navigate = useNavigate();
  const processed = useRef(false);

  useEffect(() => {
    if (processed.current) return;
    processed.current = true;
    const match = window.location.hash.match(/session_id=([^&]+)/);
    if (!match) {
      setUser(null);
      navigate("/", { replace: true });
      return;
    }
    api<{ user: Me }>("/auth/session", { method: "POST", json: { session_id: decodeURIComponent(match[1]) } })
      .then((res) => {
        window.history.replaceState(null, "", window.location.pathname);
        setUser(res.user);
        navigate("/home", { replace: true });
      })
      .catch(() => {
        toast.error("Sign-in didn't go through. Please try again.");
        setUser(null);
        navigate("/", { replace: true });
      });
  }, [navigate, setUser]);

  return <TideLoader full label="Casting off" />;
}
