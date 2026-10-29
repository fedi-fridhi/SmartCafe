import { Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { formatPrice, useStore } from "@/lib/store";
import type { Product } from "@/data/mock";

export function ProductCard({ product }: { product: Product }) {
  const { addToCart } = useStore();
  return (
    <article className="overflow-hidden rounded-2xl bg-card shadow-soft">
      <div className="relative aspect-square">
        <img src={product.image} alt={product.name} loading="lazy" width={816} height={816} className="h-full w-full object-cover" />
        {product.bestseller && <span className="absolute left-3 top-3 rounded-full bg-accent px-3 py-1 text-xs font-semibold text-accent-foreground">Best-seller</span>}
      </div>
      <div className="p-4">
        <h3 className="text-xl font-semibold">{product.name}</h3>
        <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{product.description}</p>
        <div className="mt-4 flex items-center justify-between">
          <span className="font-semibold">{formatPrice(product.price)}</span>
          <Button size="sm" disabled={!product.available} onClick={() => { addToCart(product.id); toast.success(`${product.name} ajouté au panier`); }}>
            <Plus className="h-4 w-4" /> {product.available ? "Ajouter" : "Indisponible"}
          </Button>
        </div>
      </div>
    </article>
  );
}
