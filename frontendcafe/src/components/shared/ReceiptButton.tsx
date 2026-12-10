import { formatDateTime } from "@/lib/notification-navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { api } from "@/services/api";
import { toast } from "sonner";

const esc = (value: string | number) =>
  String(value).replace(
    /[&<>"']/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] ?? char,
  );
const money = (n: number) => `${n.toFixed(2)} DT`;

/** Justificatif caisse généré depuis les reçus MySQL, imprimable en PDF par le navigateur. */
export function ReceiptButton({ orderId }: { orderId: number }) {
  const [busy, setBusy] = useState(false);
  async function openReceipt() {
    if (busy) return;
    // Ouvrir pendant le clic pour ne pas être bloqué comme popup.
    const win = window.open("", "_blank");
    if (!win) {
      toast.error("Autorisez les fenêtres popup pour imprimer le reçu.");
      return;
    }
    setBusy(true);
    try {
      const r = await api.getOrderReceipt(orderId);
      const downloads = r.payments
        .filter((p) => p.kind === "payment")
        .map(
          (p) =>
            '<a href="' +
            esc(new URL(api.receiptPdfUrl(orderId, p.id), window.location.href).href) +
            '">Télécharger le reçu SC-R-' +
            esc(p.id) +
            " (PDF)</a>",
        )
        .join("<br>");
      win.document.open();
      win.document.write(
        `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Reçu ${esc(r.reference)} — SmartCafé</title><style>body{font-family:system-ui,sans-serif;max-width:520px;margin:40px auto;padding:20px;color:#322117}h1{color:#66432e}table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:9px;border-bottom:1px solid #e9e1d9}.total{font-size:22px;font-weight:bold;text-align:right}small{color:#666}button{padding:10px 18px;background:#4a3325;color:white;border:0;border-radius:9px}@media print{button{display:none}body{margin:12px}}</style></head><body><h1>SmartCafé</h1><p><strong>Justificatif ${esc(r.reference)}</strong><br>${esc(formatDateTime(r.createdAt))}</p><h2>Articles</h2><table><thead><tr><th>Produit</th><th>Qté</th><th>Montant</th></tr></thead><tbody>${r.items.map((item) => `<tr><td>${esc(item.name)}</td><td>${esc(item.quantity)}</td><td>${esc(money(item.total))}</td></tr>`).join("")}</tbody></table><p class="total">Total : ${esc(money(r.total))}</p><h2>Encaissements enregistrés</h2><table><tbody>${r.payments.map((payment) => `<tr><td>${esc(payment.kind === "refund" ? "Remboursement" : "Paiement")} (${esc(payment.method)})${payment.recordedByName ? `<br>Encaissement : ${esc(payment.recordedByName)}` : ""}</td><td>${esc(money(payment.amount))} + ${esc(money(payment.tip))} de pourboire${payment.cashReceived == null ? "" : `<br>Espèces remises : ${esc(money(payment.cashReceived))}<br>Monnaie : ${esc(money(payment.cashChange ?? 0))}`}</td><td>${esc(formatDateTime(payment.createdAt))}</td></tr>`).join("") || "<tr><td>Aucun versement enregistré</td></tr>"}</tbody></table><p>Net payé : <strong>${esc(money(r.paidAmount))}</strong> · Solde : <strong>${esc(money(r.remaining))}</strong></p><p>${downloads}</p><small>${esc(r.disclaimer)}</small><p><button onclick="window.print()">Imprimer / enregistrer en PDF</button></p></body></html>`,
      );
      win.document.close();
    } catch (e) {
      win.close();
      toast.error(e instanceof Error ? e.message : "Justificatif indisponible");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Button variant="outline" size="sm" disabled={busy} onClick={() => void openReceipt()}>
      {busy ? "Chargement…" : "Reçu / PDF"}
    </Button>
  );
}
