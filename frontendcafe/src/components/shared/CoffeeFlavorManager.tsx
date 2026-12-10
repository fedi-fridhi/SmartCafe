import { useCallback, useEffect, useState } from "react";
import { api, type CoffeeFlavor, type CoffeeFlavorInput } from "@/services/api";
import { useLiveUpdates } from "@/hooks/use-live-updates";
import type { Product } from "@/data/mock";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatPrice } from "@/lib/store";
const blank = (): CoffeeFlavorInput => ({ name: "", price: 0, active: true, productIds: [] });
export function CoffeeFlavorManager({ products }: { products: Product[] }) {
  const [rows, setRows] = useState<CoffeeFlavor[]>([]),
    [draft, setDraft] = useState<CoffeeFlavorInput>(blank),
    [id, setId] = useState<number | undefined>(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [price, setPrice] = useState("0");
  const refresh = useCallback(async () => {
    try {
      setRows(await api.getManagedCoffeeFlavors());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Arômes indisponibles.");
    }
  }, []);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  useLiveUpdates(refresh);
  function edit(row?: CoffeeFlavor) {
    setId(row?.id);
    setDraft(
      row
        ? { name: row.name, price: row.price, active: row.active, productIds: row.productIds }
        : blank(),
    );
    setPrice(String(row?.price ?? 0));
    setError("");
  }
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    const value = price.trim().replace(",", ".");
    if (!/^\d+(?:\.\d{1,2})?$/.test(value) || Number(value) > 9999.99 || !draft.name.trim()) {
      setError("Nom et prix valides requis (2 décimales maximum).");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await api.saveCoffeeFlavor({ ...draft, price: Number(value) }, id);
      edit();
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Enregistrement impossible.");
    } finally {
      setBusy(false);
    }
  }
  const coffees = products.filter((p) => p.category === "cafes");
  return (
    <section className="rounded-2xl border bg-card p-4 space-y-4">
      <h3 className="text-lg font-semibold">Arômes de café et personnalisations</h3>
      <p className="text-sm text-muted-foreground">
        Les anciens prix sont conservés dans les commandes. Aucun supplément n'est obligatoire.
      </p>
      <div className="space-y-2">
        {rows.map((r) => (
          <div
            key={r.id}
            className="flex flex-wrap items-center justify-between gap-2 border-b pb-2"
          >
            <span>
              {r.name} · {formatPrice(r.price)} · {r.active ? "Actif" : "Désactivé"} ·{" "}
              {r.productIds.length} café(s)
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => edit(r)}
            >
              Modifier
            </Button>
          </div>
        ))}
      </div>
      <form onSubmit={save} className="space-y-3">
        <h4 className="font-medium">{id === undefined ? "Ajouter" : "Modifier"} un arôme</h4>
        <label className="block text-sm">
          Nom
          <Input
            required
            maxLength={40}
            value={draft.name}
            disabled={busy}
            onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
          />
        </label>
        <label className="block text-sm">
          Supplément (DT)
          <Input
            required
            inputMode="decimal"
            value={price}
            disabled={busy}
            onChange={(e) => setPrice(e.target.value)}
          />
        </label>
        <label className="flex gap-2 text-sm">
          <input
            type="checkbox"
            checked={draft.active}
            disabled={busy}
            onChange={(e) => setDraft((d) => ({ ...d, active: e.target.checked }))}
          />
          Disponible pour les nouvelles commandes
        </label>
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Cafés compatibles</legend>
          {coffees.map((p) => (
            <label key={p.id} className="flex gap-2 text-sm">
              <input
                type="checkbox"
                checked={draft.productIds.includes(p.id)}
                disabled={busy}
                onChange={(e) =>
                  setDraft((d) => ({
                    ...d,
                    productIds: e.target.checked
                      ? [...d.productIds, p.id]
                      : d.productIds.filter((x) => x !== p.id),
                  }))
                }
              />
              {p.name}
            </label>
          ))}
        </fieldset>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="flex gap-2">
          <Button type="submit" disabled={busy}>
            Enregistrer
          </Button>
          {id !== undefined && (
            <Button type="button" variant="outline" disabled={busy} onClick={() => edit()}>
              Annuler
            </Button>
          )}
        </div>
      </form>
    </section>
  );
}
