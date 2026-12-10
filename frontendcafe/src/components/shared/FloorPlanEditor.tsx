import { useRef, useState, type PointerEvent } from "react";
import { toast } from "sonner";
import { api } from "@/services/api";
import { useStore } from "@/lib/store";

const zones = ["Terrasse", "Salle", "Salon"] as const;
type Point = { x: number; y: number };
const clamp = (n: number) => Math.max(8, Math.min(92, Math.round(n)));
export function FloorPlanEditor() {
  const { tables, setTables } = useStore();
  const [zone, setZone] = useState<string>("Salle");
  const [preview, setPreview] = useState<Record<string, Point>>({});
  const [saving, setSaving] = useState<string | null>(null);
  const area = useRef<HTMLDivElement>(null);
  const dragging = useRef<string | null>(null);
  const previewRef = useRef<Record<string, Point>>({});
  const visible = tables.filter((t) => t.zone.toLowerCase() === zone.toLowerCase());
  function at(e: PointerEvent) {
    const rect = area.current?.getBoundingClientRect();
    if (!rect) return null;
    return {
      x: clamp(((e.clientX - rect.left) * 100) / rect.width),
      y: clamp(((e.clientY - rect.top) * 100) / rect.height),
    };
  }
  function move(e: PointerEvent<HTMLButtonElement>) {
    const id = dragging.current;
    if (!id || id !== e.currentTarget.dataset["tableId"]) return;
    const point = at(e);
    if (point) {
      previewRef.current = { ...previewRef.current, [id]: point };
      setPreview(previewRef.current);
    }
  }
  async function drop(e: PointerEvent<HTMLButtonElement>) {
    const id = dragging.current;
    if (!id) return;
    dragging.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId))
      e.currentTarget.releasePointerCapture(e.pointerId);
    const point = previewRef.current[id];
    if (!point) return;
    setSaving(id);
    try {
      const updated = await api.updateTable(Number(id), { layoutX: point.x, layoutY: point.y });
      setTables((all) =>
        all.map((t) =>
          t.id === id ? { ...t, layoutX: updated.layoutX, layoutY: updated.layoutY } : t,
        ),
      );
      toast.success(`Position enregistrée : X ${point.x} %, Y ${point.y} %`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Impossible de sauvegarder la position");
    } finally {
      setSaving(null);
      setPreview((old) => {
        const next = { ...old };
        delete next[id];
        previewRef.current = next;
        return next;
      });
    }
  }
  return (
    <section className="rounded-[1.75rem] border border-[#dfd1c0] bg-[#fcf9f4] p-5 text-[#433022] shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-serif text-2xl">Éditeur du plan de salle</h3>
          <p className="mt-1 text-sm text-[#876f5c]">Glissez les tables pour les repositionner. </p>
        </div>
        <div className="flex gap-2">
          {zones.map((z) => (
            <button
              key={z}
              type="button"
              onClick={() => setZone(z)}
              className={`rounded-full px-3 py-2 text-sm ${zone === z ? "bg-[#4b3124] text-white" : "border border-[#e4d7c9] bg-white"}`}
            >
              {z}
            </button>
          ))}
        </div>
      </div>
      <div
        ref={area}
        className="relative mt-5 h-[380px] overflow-hidden rounded-2xl border-2 border-dashed border-[#c9b39a] bg-[radial-gradient(#d4c6b5_1px,transparent_1px)] [background-size:20px_20px] sm:h-[430px]"
        aria-label={`Plan modifiable de la zone ${zone}`}
      >
        <div className="absolute left-3 top-3 rounded-full bg-white/90 px-3 py-1 text-xs">
          {zone} · {visible.length} tables
        </div>
        {visible.map((t, i) => {
          const pos = preview[t.id] ?? {
            x: t.layoutX ?? 17 + (i % 4) * 21,
            y: t.layoutY ?? 30 + Math.floor(i / 4) * 28,
          };
          return (
            <button
              key={t.id}
              data-table-id={t.id}
              type="button"
              title={`Déplacer la table ${t.number}`}
              aria-label={`Déplacer table ${t.number}, ${t.seats} places`}
              disabled={saving !== null}
              onPointerDown={(e) => {
                if (saving !== null) return;
                dragging.current = t.id;
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerMove={move}
              onPointerUp={(e) => void drop(e)}
              onPointerCancel={() => {
                dragging.current = null;
                setPreview({});
              }}
              style={{
                left: `${pos.x}%`,
                top: `${pos.y}%`,
                touchAction: "none",
                transform: "translate(-50%,-50%)",
              }}
              className={`absolute z-10 flex h-16 w-[78px] select-none flex-col items-center justify-center border-2 border-[#ad8c67] bg-[#f0d9b8] text-xs font-bold shadow-lg outline-offset-4 focus-visible:outline-2 focus-visible:outline-[#8b693e] ${t.tableShape === "ronde" ? "rounded-full" : "rounded-2xl"}`}
            >
              <span>T{t.number}</span>
              <small className="text-[10px] font-medium">{t.seats} places</small>
            </button>
          );
        })}
      </div>
      <p className="mt-3 text-xs text-[#86715f]">
        Sur tablette, déplacez avec le doigt. Vous pouvez aussi saisir X et Y dans les fiches de
        tables ci-dessous.
      </p>
    </section>
  );
}
