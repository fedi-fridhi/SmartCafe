export function normalizeVisitorName(value: string): string {
  return value.trim().replace(/\s+/gu, " ");
}

export function reservationBlockReason(input: {
  authLoading: boolean;
  submitting: boolean;
  loading: boolean;
  availabilityError: string | null;
  startsAt: string;
  partySize?: number;
  selectedId: number | null;
  availableIds: ReadonlySet<number>;
  name: string;
  email: string;
  phone: string;
  guest: boolean;
  emailRequired: boolean | null;
  emailProof: string;
  emailBusy: boolean;
}): string | null {
  if (input.submitting) return "Enregistrement en cours…";
  if (input.authLoading) return "Vérification de votre session…";
  if (
    !input.startsAt ||
    !Number.isFinite(Date.parse(input.startsAt)) ||
    Date.parse(input.startsAt) <= Date.now()
  )
    return "Choisissez un créneau dans le futur.";
  if (
    input.partySize !== undefined &&
    (!Number.isInteger(input.partySize) || input.partySize < 1 || input.partySize > 30)
  )
    return "Indiquez un nombre entier de personnes.";
  if (input.loading) return "Vérification des disponibilités…";
  if (input.availabilityError) return input.availabilityError;
  if (input.selectedId === null || !input.availableIds.has(input.selectedId))
    return "Sélectionnez une table disponible sur le plan.";
  const name = normalizeVisitorName(input.name);
  if (name.length < 2 || name.length > 100 || (input.guest && !/^\S+ .+$/u.test(name)))
    return input.guest ? "Indiquez votre nom et votre prénom." : "Indiquez votre nom complet.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim()) || input.email.length > 255)
    return "Indiquez une adresse e-mail valide.";
  if (input.guest) {
    if (
      !/^(?:\+[1-9]\d{7,14}|[2-9]\d{7})$/.test(input.phone.trim().replace(/[ .()-]/g, "")) ||
      input.phone.length > 30
    )
      return "Indiquez un numéro de téléphone valide.";
    if (input.emailRequired === null)
      return "Configuration de sécurité indisponible ou en cours de chargement.";
    if (input.emailBusy) return "Vérification e-mail en cours…";
    if (input.emailRequired && !/^[a-f0-9]{64}$/.test(input.emailProof))
      return "Vérifiez votre adresse e-mail.";
  }
  return null;
}
