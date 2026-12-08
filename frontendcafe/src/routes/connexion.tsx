import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/services/api";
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
  const [verifying, setVerifying] = useState(false);
  const [code, setCode] = useState("");
  const [notice, setNotice] = useState("");
  async function sendCode() {
    setSubmitting(true); setError(null); setNotice("");
    try { await api.requestEmailCode(email, password); setNotice("Si votre adresse doit être vérifiée, un code a été demandé. Vérifiez votre boîte e-mail."); }
    catch (e) { setError(e instanceof Error ? e.message : "Envoi impossible"); }
    finally { setSubmitting(false); }
  }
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
      if (verifying) { await api.verifyEmailCode(email,password,code); setVerifying(false); setCode(""); setNotice("Adresse vérifiée. Connectez-vous maintenant."); setPassword(""); return; }
      const user = registering
        ? await registerClient({ name, email, password })
        : await login(email, password);
      if ("verificationRequired" in user) { setRegistering(false); setVerifying(true); setNotice("Compte créé. Un code a été demandé ; vérifiez votre boîte e-mail ou renvoyez-le ci-dessous."); return; }
      navigate({ to: user.role === "barista" ? "/barista" : user.role === "admin" || user.role === "gerant" ? "/gerant" : user.role === "serveur" ? "/serveur" : "/client" });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Opération impossible.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <h1 className="text-center text-5xl font-semibold">Connexion</h1>
      <p className="mt-3 text-center text-muted-foreground">{verifying ? "Vérifiez votre adresse e-mail." : registering ? "Créez votre compte Client." : "Connectez-vous à votre espace SmartCafé."}</p>
      <form className="mt-10 space-y-4 rounded-2xl border bg-card p-6 shadow-soft" onSubmit={submit}>
        {registering && <label className="block text-sm font-medium">Nom<Input required minLength={2} autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} className="mt-1" /></label>}
        <label className="block text-sm font-medium">E-mail<Input required type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} className="mt-1" /></label>
        <label className="block text-sm font-medium">Mot de passe<Input required type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} className="mt-1" /></label>
        {verifying && <><label className="block text-sm font-medium">Code à 6 chiffres<Input required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="one-time-code" value={code} onChange={e=>setCode(e.target.value)} className="mt-1" /></label><Button type="button" variant="outline" className="w-full" disabled={submitting || !email || password.length < 8} onClick={()=>void sendCode()}>Envoyer / renvoyer le code</Button></>}
        {notice && <p role="status" className="text-sm text-muted-foreground">{notice}</p>}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <Button className="w-full" type="submit" disabled={submitting}>{submitting ? "Traitement…" : verifying ? "Vérifier mon adresse" : registering ? "Créer mon compte Client" : "Se connecter"}</Button>
        <button type="button" className="w-full text-sm text-muted-foreground underline" onClick={() => { setVerifying(value=>!value); setRegistering(false); setCode(""); setError(null); setNotice(""); }}>{verifying ? "Retour à la connexion" : "Vérifier mon adresse e-mail"}</button>
        {!verifying && <button type="button" className="w-full text-sm text-muted-foreground underline" onClick={() => { setRegistering((value) => !value); setError(null); setNotice(""); }}>
          {registering ? "J'ai déjà un compte" : "Créer un compte Client"}
        </button>}
      </form>
    </div>
  );
}
