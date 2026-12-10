import { Outlet, Navigate, useLocation } from "@tanstack/react-router";
import { staffRedirect, staffDashboard } from "@/lib/role-routing";
import { useStore } from "@/lib/store";
import { DemoBanner, SiteFooter, SiteHeader } from "./SiteHeader";

// Do not mount public routes or the wrong dashboard while restoring the session.
export function SessionLayout() {
  const { role, authLoading } = useStore();
  const pathname = useLocation({ select: (location) => location.pathname });
  if (authLoading) return <div className="px-4 py-24 text-center">Vérification de la session…</div>;
  const redirect = staffRedirect(role, pathname);
  if (redirect) return <Navigate to={redirect} replace />;
  const staff = staffDashboard(role);
  return (
    <>
      {!staff && <DemoBanner />}
      <SiteHeader />
      <main className="min-h-[70vh]">
        <Outlet />
      </main>
      {!staff && <SiteFooter />}
    </>
  );
}
