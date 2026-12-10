import { Link, Navigate } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { accountHome } from "@/lib/role-routing";
import { useStore } from "@/lib/store";
import { roleLabels, type Role } from "@/data/mock";

export function RoleGuard({ role, children }: { role: Role; children: ReactNode }) {
  const { role: current, authLoading } = useStore();
  if (authLoading)
    return (
      <div className="mx-auto max-w-md px-4 py-24 text-center">Vérification de la session…</div>
    );
  if (current === role) return <>{children}</>;
  if (current) return <Navigate to={accountHome(current)} replace />;
  return (
    <div className="mx-auto max-w-md px-4 py-24 text-center">
      <h1 className="text-4xl font-semibold">Espace {roleLabels[role]}</h1>
      <p className="mt-3 text-muted-foreground">
        Cet espace est réservé au rôle {roleLabels[role]}.
      </p>
      <Link
        to="/connexion"
        className="mt-6 inline-flex rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
      >
        Connexion
      </Link>
    </div>
  );
}

export function PageTitle({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div className="mb-8">
      <h1 className="text-4xl font-semibold md:text-5xl">{title}</h1>
      {subtitle && <p className="mt-2 text-muted-foreground">{subtitle}</p>}
    </div>
  );
}

const tone: Record<string, string> = {
  libre: "bg-success/15 text-success",
  occupee: "bg-destructive/15 text-destructive",
  en_nettoyage: "bg-warning/20 text-accent-foreground",
  reservee: "bg-warning/20 text-accent-foreground",
  en_attente: "bg-warning/20 text-accent-foreground",
  en_preparation: "bg-accent/20 text-accent-foreground",
  servie: "bg-success/15 text-success",
  payee: "bg-muted text-muted-foreground",
  confirmee: "bg-success/15 text-success",
  annulee: "bg-destructive/15 text-destructive",
  arrivee: "bg-muted text-muted-foreground",
};
export function StatusPill({ status, label }: { status: string; label: string }) {
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${tone[status] ?? "bg-muted"}`}
    >
      {label}
    </span>
  );
}
