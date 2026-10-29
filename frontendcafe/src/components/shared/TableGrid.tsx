import { Users } from "lucide-react";
import type { CafeTable } from "@/data/mock";
import { tableStatusLabels } from "@/data/mock";

const styles = {
  libre: "border-success/50 bg-success/10 hover:bg-success/20",
  occupee: "border-destructive/40 bg-destructive/10 opacity-70",
  reservee: "border-warning/60 bg-warning/15 opacity-80",
  indisponible: "border-muted bg-muted opacity-60",
};

export function TableGrid({ tables, selected, onSelect, selectableOnlyFree = true }: { tables: CafeTable[]; selected?: string; onSelect?: (id: string) => void; selectableOnlyFree?: boolean }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
      {tables.map((t) => {
        const disabled = selectableOnlyFree && t.status !== "libre";
        return (
          <button key={t.id} type="button" disabled={disabled || !onSelect} onClick={() => onSelect?.(t.id)}
            className={`rounded-2xl border-2 p-3 text-left transition ${styles[t.status]} ${selected === t.id ? "ring-2 ring-accent ring-offset-2 ring-offset-background" : ""}`}>
            <div className="font-display text-2xl font-semibold">T{t.number}</div>
            <div className="flex items-center gap-1 text-xs text-muted-foreground"><Users className="h-3 w-3" /> {t.seats} · {t.zone}</div>
            <div className="mt-1 text-xs font-semibold">{tableStatusLabels[t.status]}</div>
          </button>
        );
      })}
    </div>
  );
}
