import React from "react";
import { BrowserRouter, HashRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { Layout } from "./components/Layout";
import { AuthPage } from "./pages/AuthPage";
import { TeamsPage } from "./pages/TeamsPage";
import { JoinPage } from "./pages/JoinPage";
import { TeamDashboardPage } from "./pages/TeamDashboardPage";
import { EventDetailPage } from "./pages/EventDetailPage";
import { EventFormPage } from "./pages/EventFormPage";
import { SeriesEditPage } from "./pages/SeriesEditPage";
import { TeamManagePage } from "./pages/TeamManagePage";
import { ProfilePage } from "./pages/ProfilePage";
import { LanguageProvider } from "./i18n/translations";

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="mx-auto max-w-md pt-12">
        <div className="h-32 animate-pulse rounded-2xl bg-slate-200/70" />
      </div>
    );
  }

  if (!user) {
    const redirect = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?redirect=${redirect}`} replace />;
  }

  return <>{children}</>;
}

function PublicOnly({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (user) return <Navigate to="/teams" replace />;
  return <>{children}</>;
}

function AppRoutes() {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Navigate to="/teams" replace />} />
        <Route
          path="/login"
          element={
            <PublicOnly>
              <AuthPage mode="login" />
            </PublicOnly>
          }
        />
        <Route
          path="/register"
          element={
            <PublicOnly>
              <AuthPage mode="register" />
            </PublicOnly>
          }
        />
        <Route path="/join/:token" element={<JoinPage />} />

        <Route
          path="/teams"
          element={
            <RequireAuth>
              <TeamsPage />
            </RequireAuth>
          }
        />
        <Route
          path="/teams/:teamId"
          element={
            <RequireAuth>
              <TeamDashboardPage />
            </RequireAuth>
          }
        />
        <Route
          path="/teams/:teamId/manage"
          element={
            <RequireAuth>
              <TeamManagePage />
            </RequireAuth>
          }
        />
        <Route
          path="/teams/:teamId/events/new"
          element={
            <RequireAuth>
              <EventFormPage mode="create" />
            </RequireAuth>
          }
        />
        <Route
          path="/events/:eventId"
          element={
            <RequireAuth>
              <EventDetailPage />
            </RequireAuth>
          }
        />
        <Route
          path="/events/:eventId/edit"
          element={
            <RequireAuth>
              <EventFormPage mode="edit" />
            </RequireAuth>
          }
        />
        <Route
          path="/events/:eventId/series/edit"
          element={
            <RequireAuth>
              <SeriesEditPage />
            </RequireAuth>
          }
        />
        <Route
          path="/profile"
          element={
            <RequireAuth>
              <ProfilePage />
            </RequireAuth>
          }
        />
        <Route path="*" element={<Navigate to="/teams" replace />} />
      </Routes>
    </Layout>
  );
}

export function App() {
  const useHash = import.meta.env.VITE_USE_HASH_ROUTER === "true";
  const Router = useHash ? HashRouter : BrowserRouter;
  const basename = useHash ? undefined : import.meta.env.BASE_URL;

  return (
    <LanguageProvider>
      <AuthProvider>
        <Router basename={basename}>
          <AppRoutes />
        </Router>
      </AuthProvider>
    </LanguageProvider>
  );
}

export default App;
