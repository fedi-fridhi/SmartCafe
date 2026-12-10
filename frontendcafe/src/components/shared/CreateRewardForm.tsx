import { useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/services/api";

export function CreateRewardForm({
  onCreated,
  disabled = false,
}: {
  onCreated: () => Promise<void>;
  disabled?: boolean;
}) {
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled || lock.current) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const name = String(data.get("name") ?? "").trim();
    const description = String(data.get("description") ?? "").trim();
    const pointsCost = Number(data.get("pointsCost"));
    setError("");
    setSuccess("");
    if (
      !name ||
      name.length > 100 ||
      description.length > 500 ||
      !Number.isSafeInteger(pointsCost) ||
      pointsCost < 1 ||
      pointsCost > 4294967295
    ) {
      setError("Nom et coût en points valides requis.");
      return;
    }
    lock.current = true;
    setBusy(true);
    try {
      await api.createReward({ name, description, pointsCost });
      form.reset();
      setSuccess("Récompense créée.");
      try {
        await onCreated();
      } catch {
        setError(
          "Récompense créée, mais actualisation indisponible. Actualisez la liste sans recréer la récompense.",
        );
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Création impossible.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <form
      onSubmit={(event) => void submit(event)}
      className="space-y-3 rounded-2xl border border-primary/10 bg-card p-4 shadow-soft"
    >
      <h3 className="font-semibold">Créer une récompense</h3>
      <fieldset disabled={busy || disabled} className="grid gap-3 md:grid-cols-2">
        <label>
          Nom
          <Input name="name" required maxLength={100} />
        </label>
        <label>
          Coût en points
          <Input name="pointsCost" type="number" required min={1} max={4294967295} step={1} />
        </label>
        <label className="md:col-span-2">
          Description
          <Input name="description" maxLength={500} />
        </label>
        <Button type="submit">{busy ? "Création…" : "Créer une récompense"}</Button>
      </fieldset>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {success && (
        <p role="status" className="text-sm">
          {success}
        </p>
      )}
    </form>
  );
}
