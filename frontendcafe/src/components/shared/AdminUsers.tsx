import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api } from "@/services/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { roleLabels } from "@/data/mock";
import { useStore } from "@/lib/store";
import { toast } from "sonner";

export function AdminUsers() {
  const { user } = useStore();
  const [rows, setRows] = useState<Awaited<ReturnType<typeof api.adminUsers>>>([]);
  const [after, setAfter] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const refresh = useCallback(async () => {
    try {
      setRows(await api.adminUsers(after));
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Chargement impossible");
    }
  }, [after]);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  async function save(operation: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    try {
      await operation();
      await refresh();
      toast.success("Compte mis à jour");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Mise à jour impossible");
    } finally {
      setBusy(false);
    }
  }
  function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget,
      data = new FormData(form);
    void save(async () => {
      await api.createStaff({
        name: String(data.get("name")),
        email: String(data.get("email")),
        password: String(data.get("password")),
        role: String(data.get("role")),
      });
      form.reset();
    });
  }
  return (
    <main className="mx-auto max-w-4xl space-y-5 px-4 py-10">
      <h1 className="font-serif text-4xl">Administration des comptes</h1>
      <form onSubmit={create} className="grid gap-3 rounded-2xl border p-4">
        <label>
          Nom
          <Input name="name" required minLength={2} />
        </label>
        <label>
          E-mail
          <Input type="email" required name="email" />
        </label>
        <label>
          Mot de passe initial
          <Input
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
            name="password"
          />
        </label>
        <label>
          Rôle{" "}
          <select name="role" defaultValue="barista">
            {Object.entries(roleLabels)
              .filter(([k]) => k !== "client")
              .map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
          </select>
        </label>
        <Button disabled={busy}>Créer le compte</Button>
      </form>
      {error && <p role="alert">{error}</p>}
      {rows.map((r) => (
        <div key={r.id} className="flex flex-wrap items-center gap-2 border-b py-2">
          <span>
            {r.name} · {r.email}
          </span>
          <select
            aria-label={"Rôle de " + r.name}
            disabled={busy || r.id === user?.id}
            value={r.role}
            onChange={(e) => void save(() => api.setAccess(r.id, { role: e.target.value }))}
          >
            {Object.entries(roleLabels).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <Button
            size="sm"
            variant="outline"
            disabled={busy || r.id === user?.id}
            onClick={() => void save(() => api.setAccess(r.id, { active: !r.active }))}
          >
            {r.active ? "Désactiver" : "Réactiver"}
          </Button>
        </div>
      ))}
      {after > 0 && <Button onClick={() => setAfter(0)}>Première page</Button>}
      {rows.length === 100 && <Button onClick={() => setAfter(rows[99]!.id)}>Suite</Button>}
    </main>
  );
}
