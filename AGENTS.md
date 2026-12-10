# SmartCafé — règles de maintenance

- Terraform gère l'infrastructure ; ne jamais lancer plan distant, apply, destroy ou test de panne sans autorisation explicite.
- Préserver les migrations backend/migrations, le métier, les tests et les livrables académiques. Les anciens correctifs sont déjà intégrés.
- Ne jamais publier secrets, state, plans, ZIP de déploiement ou données réelles. Les exemples ne contiennent que des placeholders.
- Tests MySQL uniquement sur une base locale dédiée. Ne pas affaiblir les guards, cookies, CSRF, transactions, rate limits ou règles de paiement.
- Lire README.md, docs/HA-DEVSECOPS.md et audit/HA-REPORT.md avant modification. Les rapports historiques sont non revalidés.
- Ne pas fusionner la branche HA avant revue du plan privé et tests multi-instance. Aucun déploiement CI.
- TPE : confirmation manuelle serveur, jamais de paiement bancaire réel ni stockage PAN/CVV. Ne pas réintroduire Konnect.
- E2E : base loopback smartcafe_e2e dédiée, suites en série, fermer les ressources ; ne pas masquer les fuites avec --forceExit.
- Préserver GET /api et /api/healthz, le catalogue API et les mécanismes Socket.IO/SSE/polling. Redis TLS partagé est un prérequis HA, pas une preuve de fonctionnement.
