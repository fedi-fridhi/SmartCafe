import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatPrice } from "@/lib/store";
import { tipCents } from "@/lib/payment-money";
import { toast } from "sonner";
export type PaymentMethod = "CASH" | "CARD_TPE";
export type PaymentRequestSummary = {
  status: string;
  method: string;
  totalAmount: number;
  reference: string;
};
export function PaymentChoice({
  total,
  paid = 0,
  pending,
  onRequest,
}: {
  total: number;
  paid?: number;
  pending?: PaymentRequestSummary | null;
  onRequest: (method: PaymentMethod, tip: number) => Promise<unknown>;
}) {
  const [tip, setTip] = useState("0");
  const [method, setMethod] = useState<PaymentMethod>("CARD_TPE");
  const [busy, setBusy] = useState(false);
  const [editingPending, setEditingPending] = useState(false);
  const lock = useRef(false);
  const balance = Math.max(0, Math.round(total * 100) - Math.round(paid * 100));
  const cents = tipCents(tip, balance);
  async function submit() {
    if (
      lock.current ||
      cents === null ||
      balance <= 0 ||
      (pending?.status === "PENDING" && !editingPending)
    )
      return;
    lock.current = true;
    setBusy(true);
    try {
      await onRequest(method, cents / 100);
      setEditingPending(false);
      toast.success("Demande envoyée au serveur pour encaissement sur place.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Demande de paiement impossible");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <div className="space-y-3 border-t px-5 py-4 sm:px-8">
      <p className="text-sm font-medium">Paiement sur place</p>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant={method === "CARD_TPE" ? "default" : "outline"}
          onClick={() => setMethod("CARD_TPE")}
          disabled={busy}
        >
          Carte — TPE
        </Button>
        <Button
          type="button"
          size="sm"
          variant={method === "CASH" ? "default" : "outline"}
          onClick={() => setMethod("CASH")}
          disabled={busy}
        >
          Espèces
        </Button>
      </div>
      <div className="flex flex-wrap gap-2">
        {["0", "1", "2", "5"].map((t) => (
          <Button
            key={t}
            type="button"
            size="sm"
            variant={tip === t ? "default" : "outline"}
            disabled={
              busy ||
              (pending?.status === "PENDING" && !editingPending) ||
              tipCents(t, balance) === null
            }
            onClick={() => setTip(t)}
          >
            {t === "0" ? "Aucun" : t + " DT"}
          </Button>
        ))}
      </div>
      <label className="block text-sm">
        Pourboire (DT)
        <Input
          type="text"
          inputMode="decimal"
          className="mt-2 h-14 w-full rounded-xl border bg-white px-4 py-3 text-lg md:text-lg"
          value={tip}
          onChange={(e) => setTip(e.target.value)}
          disabled={busy}
        />
      </label>
      {cents === null && (
        <p role="alert" className="text-sm text-destructive">
          Pourboire invalide : deux décimales maximum, sans dépasser le solde hors pourboire.
        </p>
      )}
      <div className="space-y-1 text-sm">
        <p>Commande : {formatPrice(total)}</p>
        <p>Remise : {formatPrice(0)}</p>
        <p>Déjà réglé : {formatPrice(paid)}</p>
        <p>Reste hors pourboire : {formatPrice(balance / 100)}</p>
        <p>Pourboire : {cents === null ? "—" : formatPrice(cents / 100)}</p>
        <p>
          Total à régler :{" "}
          <strong>{cents === null ? "—" : formatPrice((balance + cents) / 100)}</strong>
        </p>
      </div>
      {pending && (
        <p className="rounded-lg bg-amber-50 p-2 text-xs text-amber-900">
          {pending.status === "PENDING"
            ? `Demande ${pending.reference} en attente — ${formatPrice(Number(pending.totalAmount))}.`
            : pending.status === "COMPLETED"
              ? "Paiement accepté."
              : "Paiement refusé ou annulé — vous pouvez réessayer."}
        </p>
      )}
      {pending?.status === "PENDING" && !editingPending && (
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={() => {
            setMethod(pending.method === "CASH" ? "CASH" : "CARD_TPE");
            setTip(
              (Math.max(0, Math.round(Number(pending.totalAmount) * 100) - balance) / 100).toFixed(
                2,
              ),
            );
            setEditingPending(true);
          }}
        >
          Modifier la demande avant encaissement
        </Button>
      )}
      <Button
        type="button"
        disabled={
          busy ||
          cents === null ||
          balance <= 0 ||
          (pending?.status === "PENDING" && !editingPending)
        }
        onClick={() => void submit()}
      >
        {busy ? "Envoi…" : method === "CARD_TPE" ? "Payer par carte (TPE)" : "Payer en espèces"}
      </Button>
    </div>
  );
}
