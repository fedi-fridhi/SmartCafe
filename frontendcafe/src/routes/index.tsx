import { createFileRoute, Link } from "@tanstack/react-router";
import { CalendarCheck, Award, Coffee } from "lucide-react";
import hero from "@/assets/hero.jpg";
import { Button } from "@/components/ui/button";
import { ProductCard } from "@/components/menu/ProductCard";
import { useStore } from "@/lib/store";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "SmartCafé — Café premium & réservation de tables" },
      {
        name: "description",
        content:
          "Découvrez nos cafés de spécialité, réservez votre table avant d'arriver et cumulez des points fidélité.",
      },
      { property: "og:title", content: "SmartCafé — Smart Coffee Experience" },
      {
        property: "og:description",
        content: "Cafés de spécialité, réservation de tables et fidélité.",
      },
    ],
  }),
  component: Index,
});

function Index() {
  const { products, productsLoading, productsError } = useStore();
  const featured = products.filter((product) => product.bestseller && product.available);
  const showcased = (
    featured.length ? featured : products.filter((product) => product.available)
  ).slice(0, 4);
  return (
    <>
      <section className="relative isolate overflow-hidden">
        <img
          src={hero}
          alt="Latte art dans une tasse en céramique"
          width={1600}
          height={1008}
          className="absolute inset-0 -z-10 h-full w-full object-cover"
        />
        <div className="absolute inset-0 -z-10 bg-hero-overlay" />
        <div className="mx-auto flex min-h-[78vh] max-w-6xl flex-col justify-end px-4 pb-16 text-espresso-foreground">
          <h1 className="mt-3 max-w-2xl text-5xl font-semibold leading-tight md:text-7xl">
            Votre café, sur place ou sur réservation.
          </h1>
          <p className="mt-4 max-w-lg text-espresso-foreground/85">
            Consultez le menu, commandez et réservez une table.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button size="lg" variant="secondary" asChild>
              <Link to="/reservation">Réserver une table</Link>
            </Button>
            <Button
              size="lg"
              variant="outline"
              className="border-espresso-foreground/60 bg-transparent text-espresso-foreground hover:bg-espresso-foreground/10 hover:text-espresso-foreground"
              asChild
            >
              <Link to="/menu">Voir le menu</Link>
            </Button>
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-4 px-4 py-14 md:grid-cols-3">
        {[
          {
            icon: Coffee,
            t: "Cafés de spécialité",
            d: "Grains sélectionnés et torréfiés chaque semaine.",
          },
          {
            icon: CalendarCheck,
            t: "Réservation à l'avance",
            d: "Choisissez date, heure et table avant d'arriver.",
          },
          {
            icon: Award,
            t: "Fidélité récompensée",
            d: "Chaque visite vous rapproche d'une douceur offerte.",
          },
        ].map(({ icon: I, t, d }) => (
          <div key={t} className="rounded-2xl bg-card p-6 shadow-soft">
            <I className="h-7 w-7 text-accent" />
            <h3 className="mt-3 text-2xl font-semibold">{t}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{d}</p>
          </div>
        ))}
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-8">
        <div className="mb-6 flex items-end justify-between">
          <h2 className="text-4xl font-semibold">Nos incontournables</h2>
          <Link to="/menu" className="text-sm font-semibold text-accent">
            Tout le menu →
          </Link>
        </div>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {productsLoading && (
            <p className="text-sm text-muted-foreground sm:col-span-2 lg:col-span-4">
              Chargement du menu…
            </p>
          )}
          {productsError && (
            <p className="text-sm text-destructive sm:col-span-2 lg:col-span-4">
              Catalogue indisponible ({productsError}).
            </p>
          )}
          {!productsLoading &&
            !productsError &&
            showcased.map((p) => <ProductCard key={p.id} product={p} />)}
          {!productsLoading && !productsError && showcased.length === 0 && (
            <div className="col-span-full rounded-[1.7rem] border border-dashed border-[#d8c2ab] bg-card p-10 text-center shadow-soft">
              <Coffee className="mx-auto mb-3 h-10 w-10 text-accent" />
              <h3 className="font-serif text-2xl font-semibold">Le menu arrive bientôt</h3>
              <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
                Les spécialités seront affichées ici dès que le gérant aura publié des produits
                disponibles.
              </p>
              <Button asChild className="mt-5">
                <Link to="/menu">Explorer le menu</Link>
              </Button>
            </div>
          )}
        </div>
      </section>

      <section className="mx-auto mt-16 max-w-6xl px-4">
        <div className="rounded-3xl bg-espresso px-6 py-12 text-center text-espresso-foreground md:px-12">
          <h2 className="text-4xl font-semibold">Une table pour ce week-end ?</h2>
          <p className="mx-auto mt-2 max-w-md text-espresso-foreground/80">
            Consultez les disponibilités et réservez en trois étapes.
          </p>
          <Button size="lg" variant="secondary" className="mt-6" asChild>
            <Link to="/reservation">Réserver maintenant</Link>
          </Button>
        </div>
      </section>
    </>
  );
}
