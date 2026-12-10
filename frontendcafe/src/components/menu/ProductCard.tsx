import { useState } from "react";
import { Eye, Plus, ShoppingBag } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatPrice, useStore } from "@/lib/store";
import { flavorsForProduct, flavorKey, selectedFlavor } from "@/lib/coffee-flavors";
import type { DrinkOption } from "@/services/api";
import { categoryLabels, type Product } from "@/data/mock";

export function ProductCard({ product, locked = false }: { product: Product; locked?: boolean }) {
  const { addToCart, cart, coffeeFlavors = [] } = useStore();
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [option, setOption] = useState<DrinkOption>("standard");
  const flavors = flavorsForProduct(coffeeFlavors, product);
  const choice = selectedFlavor(coffeeFlavors, product, option);
  const optionValid = option === "standard" || !!choice;

  function addProduct() {
    if (!product.available || locked || !optionValid) return;
    const alreadyInCart = cart
      .filter((line) => line.productId === product.id)
      .reduce((sum, line) => sum + line.qty, 0);
    if (
      product.stockQuantity !== null &&
      product.stockQuantity !== undefined &&
      alreadyInCart >= product.stockQuantity
    ) {
      toast.error("Stock disponible insuffisant pour ce produit");
      return;
    }
    addToCart(product.id, product.category === "cafes" ? option : "standard");
    setOption("standard");
    toast.success(`${product.name} ajouté au panier`);
    setDetailsOpen(false);
  }

  return (
    <>
      <article className="group overflow-hidden rounded-[1.65rem] border border-primary/10 bg-card shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-xl">
        <button
          type="button"
          aria-label={`Voir les détails de ${product.name}`}
          onClick={() => setDetailsOpen(true)}
          className="relative block aspect-square w-full cursor-pointer overflow-hidden text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
        >
          {product.image ? (
            <img
              src={product.image}
              alt={product.name}
              loading="lazy"
              width={816}
              height={816}
              onError={(e) => {
                e.currentTarget.onerror = null;
                e.currentTarget.src = "/smartcafe-icon.svg";
              }}
              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
            />
          ) : (
            <div
              aria-hidden="true"
              className="flex h-full w-full items-center justify-center bg-[#f4e9de] text-[#9c6b43]"
            >
              <ShoppingBag className="h-12 w-12" />
            </div>
          )}
          {product.bestseller && (
            <span className="absolute left-3 top-3 rounded-full bg-accent px-3 py-1 text-xs font-semibold text-accent-foreground">
              Best-seller
            </span>
          )}
          <span className="absolute bottom-3 right-3 inline-flex items-center gap-1 rounded-full bg-white/95 px-3 py-1.5 text-xs font-semibold text-[#37251c] opacity-100 shadow sm:opacity-0 sm:transition-opacity sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
            <Eye className="h-3.5 w-3.5" /> Voir détails
          </span>
        </button>
        <div className="p-5">
          <button
            type="button"
            onClick={() => setDetailsOpen(true)}
            className="text-left focus-visible:rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <h3 className="text-xl font-semibold hover:text-primary">{product.name}</h3>
          </button>
          <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{product.description}</p>
          <div className="mt-4 flex items-center justify-between gap-2">
            <span className="font-semibold">{formatPrice(product.price)}</span>
            <Button
              size="sm"
              disabled={!product.available || locked}
              onClick={() => (product.category === "cafes" ? setDetailsOpen(true) : addProduct())}
            >
              <Plus className="h-4 w-4" /> {product.available ? "Ajouter" : "Indisponible"}
            </Button>
          </div>
        </div>
      </article>

      <Dialog open={detailsOpen} onOpenChange={setDetailsOpen}>
        <DialogContent className="max-h-[90dvh] w-[calc(100vw-2rem)] max-w-2xl overflow-y-auto rounded-[1.75rem] border-[#eadbcb] bg-[#fffaf5] p-0 shadow-2xl sm:rounded-[2rem]">
          <div className="grid sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <div className="aspect-[4/3] overflow-hidden bg-[#f4e9de] sm:aspect-auto sm:min-h-[330px]">
              {product.image ? (
                <img
                  src={product.image}
                  alt={product.name}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div
                  aria-hidden="true"
                  className="flex h-full w-full items-center justify-center text-[#9c6b43]"
                >
                  <ShoppingBag className="h-14 w-14" />
                </div>
              )}
            </div>
            <div className="flex flex-col justify-center gap-4 p-6 sm:p-8">
              <DialogHeader className="text-left">
                <p className="mb-2 text-xs font-semibold uppercase tracking-[0.16em] text-[#9c6b43]">
                  {categoryLabels[product.category]}
                </p>
                <DialogTitle className="pr-6 font-serif text-3xl leading-tight text-[#2b1b15]">
                  {product.name}
                </DialogTitle>
                <DialogDescription className="pt-3 text-sm leading-7 text-[#6f5c50]">
                  {product.description || "Une spécialité de notre carte SmartCafé."}
                </DialogDescription>
              </DialogHeader>
              {product.stockQuantity !== null && product.stockQuantity !== undefined && (
                <span className="w-fit rounded-full border border-[#dec8b0] px-3 py-1 text-xs font-medium text-[#72543f]">
                  {product.stockQuantity === 0
                    ? "Rupture de stock"
                    : `${product.stockQuantity} disponible(s)`}
                </span>
              )}
              {product.bestseller && (
                <span className="w-fit rounded-full bg-[#f4e0cb] px-3 py-1 text-xs font-semibold text-[#785032]">
                  ★ Coup de cœur
                </span>
              )}
              <div className="flex items-center justify-between gap-3 border-t border-[#eadbcb] pt-4">
                <span className="text-2xl font-bold text-[#2b1b15]">
                  {formatPrice(product.price + (choice?.price ?? 0))}
                </span>
                <span
                  className={`text-xs font-medium ${product.available ? "text-emerald-700" : "text-rose-700"}`}
                >
                  {product.available ? "Disponible" : "Indisponible"}
                </span>
              </div>
              {product.category === "cafes" && (flavors.length > 0 || !optionValid) && (
                <label className="block text-sm">
                  Arôme / personnalisation
                  <select
                    className="mt-1 w-full rounded-lg border bg-white p-2"
                    value={option}
                    onChange={(e) => setOption(e.target.value as DrinkOption)}
                  >
                    <option value="standard">Sans arôme</option>
                    {!optionValid && (
                      <option value={option} disabled>
                        Arôme indisponible
                      </option>
                    )}
                    {flavors.map((f) => (
                      <option key={f.id} value={flavorKey(f.id)}>
                        {f.name} (+{formatPrice(f.price)})
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <Button
                className="w-full rounded-xl"
                disabled={!product.available || locked || !optionValid}
                onClick={addProduct}
              >
                <ShoppingBag className="mr-2 h-4 w-4" />{" "}
                {product.available ? "Ajouter au panier" : "Produit indisponible"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
