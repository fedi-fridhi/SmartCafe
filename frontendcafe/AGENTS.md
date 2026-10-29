## Architecture SmartCafé

- Le frontend utilise React, TypeScript, TanStack Start et Tailwind CSS.
- Les accès backend passent par `src/services/api.ts`.
- La session Gérant/Serveur est portée par un cookie HttpOnly géré par l'API NestJS.
- Le catalogue produit est chargé depuis l'API NestJS.
- Les rôles métier sont Client, Serveur et Gérant.
