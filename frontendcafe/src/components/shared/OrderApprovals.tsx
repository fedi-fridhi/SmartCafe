import { useMyApprovals } from "@/hooks/use-my-approvals";
import { FeedbackAlert } from "@/components/shared/FeedbackAlert";
import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { api, type OrderApproval } from "@/services/api";
import { useLiveUpdates } from "@/hooks/use-live-updates";
import { formatPrice, useStore } from "@/lib/store";
import {
  formatDateTime,
  resourceAttributes,
  useNotificationNavigation,
} from "@/lib/notification-navigation";
import { Button } from "@/components/ui/button";
import { useGuestNotifications } from "@/lib/guest-notifications";
import { Input } from "@/components/ui/input";

const labels = {
  pending: "En attente de validation",
  authorized: "Autorisée — code requis",
  approved: "Autorisée",
  refused: "Refusée",
  expired: "Expirée",
};
export function ApprovalStatusCard({ row }: { row: OrderApproval }) {
  const [code, setCode] = useState(""),
    [busy, setBusy] = useState(false),
    [result, setResult] = useState<OrderApproval | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!["pending", "authorized"].includes(row.status)) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [row.status]);
  const guest = useGuestNotifications();
  const { user } = useStore();
  const shown =
    result &&
    result.id === row.id &&
    ["pending", "authorized"].includes(row.status) &&
    ["approved", "refused", "expired"].includes(result.status)
      ? result
      : row;
  async function act(cancel = false) {
    if (busy) return;
    setBusy(true);
    try {
      const next = cancel
        ? await api.cancelApproval(row.id)
        : await api.confirmApprovalCode(row.id, code);
      setResult(next.approval);
      setCode("");
      if (!user) await guest.refreshApproval();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Action impossible");
    } finally {
      setBusy(false);
    }
  }
  row = shown;
  return (
    <article
      {...resourceAttributes("approval", row.id)}
      className="rounded-xl border bg-card p-4 space-y-2"
      role="status"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong>Demande · Table {row.tableNumber}</strong>
        <span className="font-medium">{labels[row.status]}</span>
      </div>
      <p>
        {row.status === "pending"
          ? "Votre commande nécessite une validation du gérant. Vous serez informé dès qu’une décision sera prise."
          : row.status === "authorized"
            ? "Demandez le code exceptionnel à votre serveur pour les articles indiqués ci-dessous."
            : row.status === "approved"
              ? "Votre commande a été autorisée et transmise à la préparation."
              : row.decisionReason ||
                "Vous pouvez modifier votre panier et effectuer une nouvelle demande."}
      </p>
      <ul className="text-sm">
        {row.items.map((item, i) => (
          <li key={i}>
            {item.quantity} × {item.productName} · {formatPrice(item.lineTotal)}
          </li>
        ))}
      </ul>
      <p className="text-sm">
        Solde : {formatPrice(row.balance)} · Montant : {formatPrice(row.amount)} · Total cumulé
        demandé : {formatPrice(row.balance + row.amount)}
      </p>
      {["pending", "authorized"].includes(row.status) && (
        <p className="text-xs text-muted-foreground">
          Expire le {formatDateTime(row.expiresAt)} ·{" "}
          {Math.max(0, Math.ceil((new Date(row.expiresAt).getTime() - now) / 1000 / 60))} min
          restantes
        </p>
      )}
      {row.status === "authorized" && (
        <label className="block text-sm">
          Code exceptionnel
          <Input
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            inputMode="numeric"
            autoComplete="off"
          />
          <Button
            disabled={
              busy ||
              code.length !== 6 ||
              !row.codeReady ||
              new Date(row.expiresAt).getTime() <= now
            }
            onClick={() => void act()}
          >
            Confirmer
          </Button>
        </label>
      )}
      {["pending", "authorized"].includes(row.status) && (
        <Button variant="outline" disabled={busy} onClick={() => void act(true)}>
          Annuler pour modifier le panier
        </Button>
      )}
      {row.status === "approved" && row.trackingToken && (
        <div className="text-sm space-y-1">
          <p>Référence : {row.reference}</p>
          <p>
            Code privé : <strong className="font-mono">{row.trackingToken}</strong>
          </p>
          <Link to="/suivi" className="underline">
            Suivre ma commande
          </Link>
        </div>
      )}
    </article>
  );
}
export function MyApprovalList() {
  const { rows, error } = useMyApprovals(true);
  return (
    <>
      {error && <FeedbackAlert message={error} />}
      {rows.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-semibold">Demandes de validation</h2>
          {rows.map((row) => (
            <ApprovalStatusCard key={row.id} row={row} />
          ))}
        </section>
      )}
    </>
  );
}
export function ManagerApprovals() {
  const [rows, setRows] = useState<OrderApproval[]>([]),
    [error, setError] = useState(""),
    [busy, setBusy] = useState<number | null>(null),
    [reasons, setReasons] = useState<Record<number, string>>({});
  const lock = useRef(false);
  const { selection } = useNotificationNavigation();
  async function refresh() {
    try {
      setRows(await api.managerApprovals());
      setError("");
    } catch {
      setError("Demandes de validation indisponibles.");
    }
  }
  useEffect(() => {
    void refresh();
  }, []);
  useLiveUpdates(refresh);
  async function decide(row: OrderApproval, accept: boolean) {
    if (lock.current) return;
    lock.current = true;
    setBusy(row.id);
    try {
      const result = await api.decideApproval(row.id, accept, reasons[row.id]?.trim() || undefined);
      setRows((old) => old.map((r) => (r.id === row.id ? { ...r, ...result.approval } : r)));
      toast.info(labels[result.approval.status]);
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Décision impossible");
    } finally {
      lock.current = false;
      setBusy(null);
    }
  }
  return (
    <section className="space-y-3 rounded-xl border bg-card p-4">
      <h2 className="text-xl font-semibold">
        Commandes à valider ({rows.filter((r) => r.status === "pending").length})
      </h2>
      {error && <FeedbackAlert message={error} />}
      {!rows.length && !error && <p>Aucune demande récente.</p>}
      {selection?.resource === "approval" &&
        selection.id &&
        !rows.some((r) => String(r.id) === selection.id) && (
          <p>Cette demande n’est plus disponible.</p>
        )}
      {rows.map((row) => (
        <article
          key={row.id}
          {...resourceAttributes("approval", row.id)}
          className="space-y-2 rounded-lg border p-3"
        >
          <div className="flex flex-wrap justify-between gap-2">
            <strong>
              {row.customerName} · Table {row.tableNumber}
            </strong>
            <span>{labels[row.status]}</span>
          </div>
          <p className="text-sm">
            {formatDateTime(row.createdAt)} · {row.reason}
          </p>
          <ul className="text-sm">
            {row.items.map((item, i) => (
              <li key={i}>
                {item.quantity} × {item.productName} · {formatPrice(item.lineTotal)}
              </li>
            ))}
          </ul>
          <p>
            Solde : {formatPrice(row.balance)} · Commande : {formatPrice(row.amount)} ·{" "}
            <strong>Cumul : {formatPrice(row.amount + row.balance)}</strong>
          </p>
          {row.status === "pending" ? (
            <>
              <label className="block text-sm">
                Motif du refus (facultatif)
                <Input
                  maxLength={200}
                  value={reasons[row.id] ?? ""}
                  onChange={(e) => setReasons((old) => ({ ...old, [row.id]: e.target.value }))}
                />
              </label>
              <div className="flex gap-2">
                <Button disabled={busy !== null} onClick={() => void decide(row, true)}>
                  Autoriser
                </Button>
                <Button
                  disabled={busy !== null}
                  variant="outline"
                  onClick={() => void decide(row, false)}
                >
                  Refuser
                </Button>
              </div>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              {row.decidedAt && formatDateTime(row.decidedAt)}{" "}
              {row.decidedBy && `· Gérant #${row.decidedBy}`} {row.decisionReason}
            </p>
          )}
        </article>
      ))}
      <StaffExceptionForm />
    </section>
  );
}
function StaffExceptionForm() {
  const { tables, products } = useStore();
  const [table, setTable] = useState(""),
    [reason, setReason] = useState(""),
    [items, setItems] = useState([{ productId: "", quantity: 1 }]),
    [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const retry = useRef<{ payload: string; key: string } | null>(null);
  async function submit() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      const payload = { tableId: Number(table), largeOrderReason: reason.trim(), items };
      const serialized = JSON.stringify(payload);
      if (retry.current?.payload !== serialized) {
        const b = crypto.getRandomValues(new Uint8Array(16));
        b[6] = (b[6]! & 15) | 64;
        b[8] = (b[8]! & 63) | 128;
        retry.current = {
          payload: serialized,
          key: Array.from(b, (x) => x.toString(16).padStart(2, "0"))
            .join("")
            .replace(/^(........)(....)(....)(....)(............)$/, "$1-$2-$3-$4-$5"),
        };
      }
      const result = await api.createStaffOrder({ ...payload, requestKey: retry.current.key });
      if ("approval" in result) toast.info("Demande enregistrée.");
      else toast.success("Commande " + result.reference + " enregistrée.");
      retry.current = null;
      setReason("");
      setItems([{ productId: "", quantity: 1 }]);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Commande impossible");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <details className="rounded-lg border p-3">
      <summary className="cursor-pointer font-medium">Commande exceptionnelle du personnel</summary>
      <div className="mt-3 space-y-3">
        <p className="text-sm text-muted-foreground">
          Réservé au gérant. Plafond exceptionnel et stocks toujours contrôlés.
        </p>
        <label className="block">
          Table
          <select
            className="block w-full rounded-md border bg-background p-2"
            value={table}
            onChange={(e) => setTable(e.target.value)}
            disabled={busy}
          >
            <option value="">Sélectionner</option>
            {tables
              .filter((t) => t.status === "occupee")
              .map((t) => (
                <option key={t.id} value={t.id}>
                  Table {t.number}
                </option>
              ))}
          </select>
        </label>
        {items.map((item, i) => (
          <div key={i} className="grid grid-cols-[1fr_80px_auto] gap-2">
            <select
              aria-label="Produit"
              className="rounded-md border bg-background p-2"
              disabled={busy}
              value={item.productId}
              onChange={(e) =>
                setItems((old) =>
                  old.map((r, j) => (j === i ? { ...r, productId: e.target.value } : r)),
                )
              }
            >
              <option value="">Produit</option>
              {products
                .filter((p) => p.available)
                .map((p) => (
                  <option value={p.id} key={p.id}>
                    {p.name}
                  </option>
                ))}
            </select>
            <Input
              aria-label="Quantité"
              type="number"
              min={1}
              max={20}
              disabled={busy}
              value={item.quantity}
              onChange={(e) =>
                setItems((old) =>
                  old.map((r, j) => (j === i ? { ...r, quantity: Number(e.target.value) } : r)),
                )
              }
            />
            <Button
              variant="outline"
              disabled={busy || items.length === 1}
              onClick={() => setItems((old) => old.filter((_, j) => j !== i))}
            >
              Retirer
            </Button>
          </div>
        ))}
        <Button
          variant="outline"
          disabled={busy || items.length >= 15}
          onClick={() => setItems((old) => [...old, { productId: "", quantity: 1 }])}
        >
          Ajouter un produit
        </Button>
        <label className="block">
          Justification
          <Input
            maxLength={200}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            disabled={busy}
          />
        </label>
        <Button
          disabled={
            busy ||
            !table ||
            reason.trim().length < 5 ||
            items.some(
              (i) =>
                !i.productId || !Number.isInteger(i.quantity) || i.quantity < 1 || i.quantity > 20,
            )
          }
          onClick={() => void submit()}
        >
          Enregistrer la commande exceptionnelle
        </Button>
      </div>
    </details>
  );
}

export function ServerApprovals() {
  const [rows, setRows] = useState<OrderApproval[]>([]),
    [code, setCode] = useState<{ id: number; code: string } | null>(null),
    [busy, setBusy] = useState(false);
  async function refresh() {
    try {
      setRows(await api.staffApprovals());
    } catch {
      /* Keep the last known approvals during a transient refresh failure. */
    }
  }
  useEffect(() => {
    void refresh();
  }, []);
  useLiveUpdates(refresh);
  async function issue(id: number) {
    if (busy) return;
    setBusy(true);
    setCode(null);
    try {
      const result = await api.issueApprovalCode(id);
      setCode({ id, code: result.code });
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Code indisponible");
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    if (!code) return;
    const timer = setTimeout(() => setCode(null), 300000);
    return () => clearTimeout(timer);
  }, [code]);
  return (
    <section className="space-y-3 rounded-xl border bg-card p-4">
      <h2 className="font-semibold">Autorisations de commandes</h2>
      {rows
        .filter((r) => ["pending", "authorized"].includes(r.status))
        .map((r) => (
          <article
            key={r.id}
            {...resourceAttributes("approval", r.id)}
            className="rounded border p-3"
          >
            <strong>
              {r.customerName} · Table {r.tableNumber}
            </strong>
            <p>
              {labels[r.status]} · {formatPrice(r.amount)}
            </p>
            {r.items.map((i, n) => (
              <p key={n}>
                {i.quantity} × {i.productName}
              </p>
            ))}
            {r.status === "authorized" && (
              <Button disabled={busy} onClick={() => void issue(r.id)}>
                Générer le code exceptionnel
              </Button>
            )}
            {code?.id === r.id && (
              <div>
                <strong className="font-mono text-xl">{code.code}</strong>
                <Button variant="outline" onClick={() => setCode(null)}>
                  Masquer
                </Button>
              </div>
            )}
          </article>
        ))}
    </section>
  );
}
