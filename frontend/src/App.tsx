import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { Toaster } from "sonner";
import { AuthProvider, useAuth } from "./lib/auth";
import { TideLoader } from "./components/TideLoader";
import AuthCallback from "./pages/AuthCallback";
import Landing from "./pages/Landing";
import Onboarding from "./pages/Onboarding";
import Layout from "./components/Layout";
import Feed from "./pages/Feed";
import Thread from "./pages/Thread";
import ProfilePage from "./pages/Profile";
import SearchPage from "./pages/Search";

function Gate() {
  const location = useLocation();
  const { user } = useAuth();
  if (location.hash.includes("session_id=")) return <AuthCallback />;
  if (user === undefined) return <TideLoader full label="Checking the tides" />;
  if (user === null) return <Landing />;
  if (!user.handle) return <Onboarding />;
  return (
    <Layout>
      <Routes>
        <Route path="/home" element={<Feed />} />
        <Route path="/wave/:id" element={<Thread />} />
        <Route path="/u/:handle" element={<ProfilePage />} />
        <Route path="/search" element={<SearchPage />} />
        <Route path="*" element={<Navigate to="/home" replace />} />
      </Routes>
    </Layout>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Gate />
        <Toaster
          theme="dark"
          position="bottom-center"
          toastOptions={{ style: { background: "#0B1724", border: "1px solid #0EA5E9", color: "#F0F9FF" } }}
        />
      </AuthProvider>
    </BrowserRouter>
  );
}
