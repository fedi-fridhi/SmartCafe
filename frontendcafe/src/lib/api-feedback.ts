/** Translate expected validation errors; never surface technical exception strings. */
export function apiFeedback(
  status: number,
  payload: { message?: string | string[]; code?: string } | null,
): string {
  if (payload?.code === "DB_BUSY")
    return "Le service est temporairement occupé. Réessayez dans quelques instants.";
  if (status >= 500) return "Une difficulté technique est survenue. Réessayez plus tard.";
  const raw = Array.isArray(payload?.message) ? payload.message.join(" ") : payload?.message;
  const message = typeof raw === "string" ? raw.trim() : "";
  if (
    /email must be an email|email must be a valid email|email invalide|adresse e-?mail invalide/i.test(
      message,
    )
  )
    return "Veuillez saisir une adresse email valide.";
  if (/(?:e-?mail|adresse e-?mail).*(?:already|déjà|existe)/i.test(message))
    return "Cette adresse email est déjà utilisée.";
  if (message === "Nom ou code incorrect" || message === "Référence ou code incorrect")
    return message;
  if (
    /(?:code|otp).*(?:incorrect|invalide|expiré|invalid|expired)|(?:incorrect|invalide|expiré).*(?:code|otp)/i.test(
      message,
    )
  )
    return "Le code de vérification est incorrect ou a expiré.";
  if (
    /must not be empty|should not be empty|must be a string|must be longer than|must be shorter than|must match|must be an integer|must be one of|should not exist/i.test(
      message,
    )
  )
    return "Veuillez vérifier les champs obligatoires et leur format.";
  if (
    /SQLSTATE|ER_[A-Z_]+|QueryFailedError|\b(?:TypeError|ReferenceError|SyntaxError|ECONNREFUSED|ETIMEDOUT|EACCES)\b|\bSELECT\b.+\bFROM\b|\bINSERT\s+INTO\b|\bUPDATE\b.+\bSET\b|\bDELETE\s+FROM\b|\b(?:password|secret|token|authorization)\s*[:=]|\b(?:mysql|postgres):\/\/|\bat\s+\S+\s*\(|[A-Za-z]:\\|\/node_modules\/|[\r\n]/i.test(
      message,
    )
  )
    return "Cette opération n’a pas pu aboutir. Veuillez réessayer.";
  if (status === 401) return "Identifiants incorrects ou session expirée. Veuillez vous connecter.";
  if (status === 403 && !message) return "Vous n’êtes pas autorisé à effectuer cette action.";
  if (status === 429 && !message) return "Trop de tentatives. Réessayez dans quelques instants.";
  // Only known, reviewed business messages can pass through. Unknown payloads are generic.
  if (publicMessages.has(message)) return message;
  return "Cette opération n’a pas pu aboutir. Vérifiez vos informations et réessayez.";
}

const publicMessages = new Set<string>([
  "Action non autorisée",
  "Action réservée au service en salle",
  "Action réservée aux comptes serveur et barista",
  "Action réservée à la préparation",
  "Adresse e-mail invalide.",
  "Annulation impossible : un paiement est déjà enregistré",
  "Article ou quantité invalide",
  "Arôme indisponible pour ce café. Actualisez votre panier.",
  "Arôme introuvable",
  "Attendez 60 secondes avant un nouvel envoi.",
  "Aucun reçu traçable : une ancienne commande nécessite un rapprochement manuel",
  "Aucune somme en espèces pour un paiement TPE.",
  "Autorisation de table invalide ou expirée. Vérifiez votre e-mail.",
  "Autorisation indisponible",
  "Ce créneau est expiré",
  "Ce numéro de table est déjà utilisé",
  "Ce numéro de table est déjà utilisé (y compris par une table archivée)",
  "Ce serveur est lié à des commandes : suppression interdite pour préserver leur historique.",
  "Cet e-mail est déjà utilisé",
  "Cette action est réservée aux clients.",
  "Cette adresse appartient à un compte client. Connectez-vous à votre compte.",
  "Cette adresse est réservée au personnel. Utilisez une adresse personnelle.",
  "Cette clé de paiement a été utilisée pour une autre opération",
  "Cette demande de paiement ne peut plus être confirmée",
  "Cette demande de paiement n’est plus en attente",
  "Cette réservation est déjà associée à un autre compte",
  "Cette réservation ne peut plus être annulée",
  "Cette réservation ne peut plus être modifiée",
  "Cette réservation ne peut plus être traitée",
  "Cette table est déjà réservée sur ce créneau",
  "Cette table est désactivée",
  "Cette table est indisponible",
  "Cette table est réservée sur ce créneau",
  "Cette table est réservée. Choisissez une autre table.",
  "Cette table n’est pas disponible.",
  "Cette table possède une réservation future active",
  "Cette tentative correspond à une autre commande.",
  "Choisissez une période de 367 jours maximum",
  "Code incorrect, expiré ou déjà utilisé.",
  "Code invalide, expiré ou bloqué.",
  "Commande annulée ou remboursée",
  "Commande déjà réglée",
  "Commande encore active ou non réglée.",
  "Commande introuvable",
  "Commande précédente indisponible",
  "Commande requise",
  "Compte client indisponible",
  "Compte désactivé ou introuvable",
  "Compte indisponible",
  "Confirmez ou annulez d’abord la demande de paiement en attente.",
  "Créneau passé",
  "Date invalide",
  "Date invalide (AAAA-MM-JJ)",
  "Demande de paiement introuvable",
  "Demande expirée ou déjà traitée",
  "Demande expirée.",
  "Demande indisponible",
  "Demande introuvable",
  "Demande introuvable.",
  "Demande invalide.",
  "Demandez au serveur d’autoriser votre présence à cette table.",
  "Déjà réglée",
  "Employé invalide",
  "Envoi impossible. Réessayez après le délai de sécurité.",
  "Exception réservée au personnel",
  "Historique de notifications saturé.",
  "Identifiant de tentative invalide",
  "Identifiants incorrects ou compte désactivé",
  "Impossible de créer ce compte avec ces informations",
  "Indiquez votre nom complet",
  "Indiquez votre nom et votre adresse e-mail.",
  "Installez le client à la table avant de demander une validation.",
  "Installez le client à la table avant la commande exceptionnelle.",
  "Justificatif introuvable",
  "La capacité de cette table est insuffisante",
  "La commande doit être servie et présenter un solde à régler",
  "La date de réservation doit être future et valide",
  "La date doit inclure son fuseau horaire",
  "La réservation ne peut plus être annulée",
  "La table a changé depuis la demande. Refusez cette demande.",
  "La table est encore occupée",
  "Le statut du compte a changé. Refusez cette demande.",
  "Limite de cinq codes par heure atteinte.",
  "Limite de délivrance atteinte",
  "Limite de réclamations atteinte. Réessayez plus tard.",
  "Limite de réponses atteinte",
  "Modification des permissions impossible",
  "Montant reçu en espèces invalide",
  "Montant supérieur au reste à payer ou invalide",
  "Motif du rejet obligatoire",
  "Moyen de paiement invalide",
  "Nettoyez la table avant d’accueillir un client",
  "Nom de l’arôme obligatoire",
  "Nom du produit trop long avec son option",
  "Nom et prénom requis",
  "Nom ou code incorrect",
  "Nombre de lignes de commande invalide",
  "Non authentifié",
  "Notification inaccessible",
  "Numéro de téléphone invalide",
  "Occupation de table invalide.",
  "Occupation ou demande expirée",
  "Origine non autorisée",
  "Personnalisation réservée aux cafés",
  "Pour une commande de ce montant, veuillez contacter notre personnel.",
  "Pourboire invalide : deux décimales maximum, sans dépasser le montant hors pourboire",
  "Prix du café avec personnalisation invalide",
  "Prix ou solde modifié : nouvelle demande nécessaire.",
  "Produit indisponible",
  "Période invalide (366 jours maximum)",
  "Quantité maximale de commande dépassée. Contactez le personnel pour une commande importante.",
  "Remboursement déjà enregistré",
  "Reçu introuvable",
  "Réclamation clôturée",
  "Réclamation introuvable",
  "Référence TPE non applicable aux espèces.",
  "Référence indisponible",
  "Référence ou code incorrect",
  "Réservation introuvable",
  "Saisissez les espèces réellement remises.",
  "Service e-mail indisponible",
  "Service indisponible",
  "Session expirée ou invalide",
  "Session visiteur uniquement",
  "Seule une commande entièrement payée peut être remboursée ici",
  "Seule une réservation confirmée peut être terminée",
  "Seuls les comptes du personnel opérationnel peuvent être supprimés",
  "Shift invalide",
  "Sélectionnez uniquement des cafés actifs.",
  "Table hors service",
  "Table indisponible ou capacité insuffisante",
  "Table indisponible pour une commande",
  "Table introuvable",
  "Table non nettoyée",
  "Table occupée, réservée ou avec commandes en cours : terminez ces opérations avant suppression.",
  "Tentative de commande déjà utilisée.",
  "Transition de commande invalide",
  "Transition de nettoyage invalide",
  "Trop de demandes. Réessayez plus tard.",
  "Un numéro de téléphone valide est obligatoire pour les visiteurs",
  "Une commande est encore en cours ou non réglée pour cette table",
  "Une demande est déjà en attente pour cette adresse et cette table.",
  "Une demande est déjà en attente pour cette table.",
  "Une réponse est requise pour résoudre la réclamation",
  "Une table doit être occupée avant le départ",
  "Utilisez la procédure de départ pour marquer la table à nettoyer",
  "Utilisez votre compte client.",
  "Utilisez votre espace connecté",
  "Utilisez votre espace de commande.",
  "Veuillez saisir une réponse.",
  "Vous avez envoyé plusieurs commandes récemment. Veuillez patienter avant de réessayer.",
  "Vérification e-mail expirée ou déjà utilisée.",
  "Vérification e-mail non activée",
  "Vérifiez votre adresse e-mail avant de réserver.",
  "Vérifiez votre e-mail et votre autorisation de table.",
  "État opérationnel invalide",
]);
