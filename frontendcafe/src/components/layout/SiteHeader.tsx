import { Link, useNavigate } from "@tanstack/react-router";
import { Coffee, Menu as MenuIcon, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useStore } from "@/lib/store";
import { roleLabels } from "@/data/mock";

export function DemoBanner() {
  const { productsLoading, productsError, reloadProducts } = useStore();
  const status = productsError
    ? "Le menu est temporairement indisponible."
    : productsLoading ? "Nous préparons notre carte…" : "La carte est prête";

  if (!productsError && !productsLoading) return null;
  return (
    <div className="bg-espresso px-4 py-1.5 text-center text-xs text-espresso-foreground">
      {status}
      {productsError && (
        <button type="button" className="ml-2 underline" onClick={reloadProducts}>
          Réessayer
        </button>
      )}
    </div>
  );
}

export function SiteHeader() {
  const { role, logout, cart, authLoading } = useStore();
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const count = cart.reduce((s, l) => s + l.qty, 0);
  const space = role === "client" ? "/client" : role === "serveur" ? "/serveur" : role === "barista" ? "/barista" : role === "admin" || role === "gerant" ? "/gerant" : null;

  const links = (
    <>
      <Link to="/" className="hover:text-accent" activeOptions={{ exact: true }} activeProps={{ className: "text-accent" }} onClick={() => setOpen(false)}>Accueil</Link>
      <Link to="/menu" className="hover:text-accent" activeProps={{ className: "text-accent" }} onClick={() => setOpen(false)}>Menu{count > 0 && ` (${count})`}</Link>
      {!authLoading && !role && <Link to="/suivi" className="hover:text-accent" activeProps={{ className: "text-accent" }} onClick={() => setOpen(false)}>Suivi</Link>}
      {!authLoading && (role === null || role === "client") && <Link to="/reservation" className="hover:text-accent" activeProps={{ className: "text-accent" }} onClick={() => setOpen(false)}>Réserver</Link>}
      {space && <Link to={space} className="hover:text-accent" activeProps={{ className: "text-accent" }} onClick={() => setOpen(false)}>Espace {roleLabels[role!]}</Link>}
    </>
  );

  return (
    <header className="sticky top-0 z-40 border-b border-primary/10 bg-background/90 shadow-sm backdrop-blur-xl">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
        <Link to="/" className="flex items-center gap-2">
          <Coffee className="h-6 w-6 text-accent" />
          <span className="font-display text-2xl font-semibold">SmartCafé</span>
        </Link>
        <nav className="hidden items-center gap-6 text-sm font-medium md:flex">{links}</nav>
        <div className="flex items-center gap-2">
          {role ? (
            <Button variant="outline" size="sm" onClick={async () => { await logout(); navigate({ to: "/" }); }}>Déconnexion</Button>
          ) : (
            <Button size="sm" asChild><Link to="/connexion">Connexion</Link></Button>
          )}
          <button className="md:hidden" aria-label="Menu" onClick={() => setOpen(!open)}>{open ? <X /> : <MenuIcon />}</button>
        </div>
      </div>
      {open && <nav className="flex flex-col gap-3 border-t px-4 py-4 text-sm font-medium md:hidden">{links}</nav>}
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t bg-secondary/50 py-8 text-center text-sm text-muted-foreground">
      © 2026 SmartCafé — Votre pause café, réinventée.
    </footer>
  );
}
