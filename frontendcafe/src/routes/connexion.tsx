import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useStore } from "@/lib/store";

export const Route = createFileRoute("/connexion")({
  head: () => ({
    meta: [
      { title: "Connexion — SmartCafé" },
      { name: "description", content: "Connexion sécurisée des équipes SmartCafé." },
      { property: "og:title", content: "Connexion — SmartCafé" },
      { property: "og:description", content: "Aperçu des espaces par rôle." },
    ],
  }),
  component: LoginPage,
});

function LoginPage() {
  const { login, registerClient } = useStore();
  const navigate = useNavigate();
  const [registering, setRegistering] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const user = registering
        ? await registerClient({ name, email, password })
        : await login(email, password);
      navigate({ to: user.role === "gerant" ? "/gerant" : user.role === "serveur" ? "/serveur" : "/client" });
    } catch {
      setError(registering ? "Impossible de créer ce compte. Vérifiez les informations et l'e-mail." : "E-mail ou mot de passe incorrect, ou compte désactivé.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <h1 className="text-center text-5xl font-semibold">Connexion</h1>
      <p className="mt-3 text-center text-muted-foreground">{registering ? "Créez votre compte Client." : "Connectez-vous à votre espace SmartCafé."}</p>
      <form className="mt-10 space-y-4 rounded-2xl border bg-card p-6 shadow-soft" onSubmit={submit}>
        {registering && <label className="block text-sm font-medium">Nom<Input required minLength={2} autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} className="mt-1" /></label>}
        <label className="block text-sm font-medium">E-mail<Input required type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} className="mt-1" /></label>
        <label className="block text-sm font-medium">Mot de passe<Input required type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} className="mt-1" /></label>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <Button className="w-full" type="submit" disabled={submitting}>{submitting ? "Traitement…" : registering ? "Créer mon compte Client" : "Se connecter"}</Button>
        <button type="button" className="w-full text-sm text-muted-foreground underline" onClick={() => { setRegistering((value) => !value); setError(null); }}>
          {registering ? "J'ai déjà un compte" : "Créer un compte Client"}
        </button>
      </form>
    </div>
  );
}
