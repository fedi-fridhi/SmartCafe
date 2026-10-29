# ☕ SmartCafé — Gestion intelligente d'un café

**SmartCafé** est une application web de gestion de café développée dans le cadre d'un projet universitaire. Elle permet de centraliser le menu, la gestion des tables, les réservations, les commandes et les comptes des utilisateurs.

Le projet sert également de support à l'étude et à la mise en place progressive d'une **architecture AWS à trois tiers** (*frontend, backend, base de données*) avec **Terraform**.

## 🎯 Objectifs

- Permettre aux visiteurs de consulter le menu et de demander une réservation sans créer de compte.
- Permettre aux clients inscrits d'accéder à leur espace personnel et à leurs informations, selon les fonctionnalités mises en service.
- Permettre au **Gérant** de gérer les produits, les comptes Serveur, la configuration des tables et l'acceptation ou le refus des réservations.
- Permettre au **Serveur** de consulter les tables, de mettre à jour leur état opérationnel et de gérer les commandes associées aux tables.
- Enregistrer les données métier dans **MySQL**, afin de les conserver après actualisation de la page ou redémarrage de l'application.
- Préparer une infrastructure cloud sécurisée et reproductible avec Terraform.

## 👥 Rôles

| Rôle | Principales actions |
| --- | --- |
| **Visiteur** | Consulter les produits, demander une réservation sans compte, identifier sa table pour les parcours qui le nécessitent. |
| **Client inscrit** | Se connecter et consulter les informations personnelles et l'historique disponibles dans son espace. |
| **Serveur** | Consulter les tables, mettre à jour leur occupation et suivre les commandes par table. |
| **Gérant** | Gérer les produits, les Serveurs et les tables ; accepter ou refuser les réservations. |

> L'acceptation ou le refus d'une réservation est réservé au **Gérant**. Le projet n'inclut pas de système de points de fidélité ni de tableau de statistiques commerciales.

## 🛠️ Technologies

| Couche | Technologies |
| --- | --- |
| Interface web | React 19, TypeScript, TanStack Start / Router, Tailwind CSS |
| API backend | NestJS 12, TypeScript, API REST |
| Accès aux données | TypeORM |
| Base de données | MySQL 8 |
| Authentification | JWT et cookies HttpOnly ; autorisations par rôle |
| Notifications | Web3Forms pour les notifications de nouvelles demandes au Gérant ; EmailService SMTP pour les confirmations aux visiteurs |
| Infrastructure | AWS Academy Learner Lab, Terraform, AWS CLI |
| Tests | Jest (backend), Vitest (frontend) |

Les prix affichés dans l'application sont exprimés en **dinars tunisiens (TND / DT)**.

## 🏗️ Architecture applicative

```text
Navigateur web
    |
    v
Frontend React (frontendcafe/)
    |
    | Requêtes HTTP / API REST
    v
Backend NestJS (backend/)
    |
    | TypeORM
    v
Base de données MySQL (smartcafe_db)
```

En environnement local, les adresses habituelles sont :

- **Frontend :** http://localhost:8080
- **Backend :** http://localhost:3000
- **API :** http://localhost:3000/api

## 📁 Structure du dépôt

```text
SmartCafe/
├── frontendcafe/               # Application React
├── backend/                    # API NestJS, entités et migrations SQL
├── terraform-l3/              # Infrastructure Terraform du livrable L3
│   ├── infra/                 # Fichiers Terraform (.tf)
│   ├── scripts/               # Vérification, plan, déploiement et destruction
│   ├── docs/                  # Guide de démonstration L3
│   └── README.md              # Guide spécifique à Terraform
├── docs/
│   ├── L1/                    # Présentation du projet
│   ├── L2/                    # Architecture AWS et estimation des coûts
│   └── L3/                    # Preuves et rapport de la démonstration
├── .gitignore
└── README.md                  # Ce fichier
```

> Cette structure est la **structure cible du dépôt**. Créer les dossiers `terraform-l3/` et `docs/` s'ils ne sont pas encore présents. Conserver les noms réels des fichiers Terraform après extraction de l'archive L3.

## 🚀 Exécution locale

### Prérequis

- Node.js et npm ; Bun si le frontend du dépôt utilise les scripts Bun.
- MySQL 8, avec une base `smartcafe_db` et un utilisateur SQL autorisé.
- Fichiers de configuration locaux créés à partir des exemples fournis dans chaque application.

### 1. Backend

Dans PowerShell :

```powershell
cd backend
npm install
npm run build
npm run start:dev
```

Le backend démarre habituellement sur **http://localhost:3000**.

**Base de données :** les tables sont créées via les scripts SQL de migration versionnés présents dans `backend/migrations/`. Ne pas lancer de migrations destructives sur une base contenant des données sans vérification préalable. Consulter les scripts de migration du dépôt pour l'ordre exact d'exécution.

### 2. Frontend

Dans un deuxième terminal :

```powershell
cd frontendcafe
bun install
bun run dev
```

Si le projet a été configuré pour fonctionner avec npm, utiliser les scripts définis dans `frontendcafe/package.json`.

Ouvrir **http://localhost:8080** (ou l'adresse indiquée dans le terminal).

### 3. Configuration locale

Les paramètres de base de données, JWT, CORS, SMTP et Web3Forms doivent être configurés **localement**, sans publier de secrets :

- `backend/.env` : configuration MySQL, JWT et SMTP.
- `frontendcafe/.env.local` : configuration frontend, dont la clé publique Web3Forms si utilisée.

Pour les confirmations e-mail après acceptation par le Gérant, `SMTP_ENABLED=false` désactive volontairement l'envoi. Mettre `SMTP_ENABLED=true` **uniquement** après avoir configuré et testé un fournisseur SMTP valide.

**Web3Forms et SMTP ont deux fonctions différentes :** Web3Forms notifie le Gérant d'une nouvelle demande ; SMTP sert à envoyer la confirmation au visiteur après acceptation.

## 🧪 Vérifications

Backend :

```powershell
cd backend
npm test
npm run build
```

Frontend : exécuter les commandes de test et de build définies dans `frontendcafe/package.json`.

Vérifier également les droits des rôles et la persistance des produits, tables, réservations et commandes dans MySQL.

## ☁️ Livrables AWS — L1, L2 et L3

### L1 — Présentation et cadrage

Présentation de SmartCafé : problématique, utilisateurs, fonctionnalités, technologies et composants applicatifs. Le lien du dépôt GitHub permet d'accéder au code source.

**Emplacement conseillé :** `docs/L1/`

### L2 — Architecture cible AWS

Conception d'une architecture à trois tiers, avec justification selon cinq axes :

1. Disponibilité
2. Performance
3. Sécurité
4. Scalabilité
5. Coût

Inclure le schéma d'architecture et l'estimation AWS Pricing Calculator.

**Emplacement conseillé :** `docs/L2/`

### L3 — Première infrastructure avec Terraform

Le livrable L3 couvre la **mise en place initiale de l'infrastructure AWS**, notamment :

- Un VPC dédié à SmartCafé.
- Des sous-réseaux publics et privés répartis sur **deux zones de disponibilité**.
- Une Internet Gateway, des routes et des Security Groups.
- Une première instance EC2 créée par Terraform.
- Une explication de la stratégie d'accès Internet sortant.
- Des scripts pour vérifier, déployer et **détruire** les ressources après démonstration.

**Emplacement conseillé :** `terraform-l3/` pour le code et `docs/L3/` pour le rapport et les captures.

> **À noter :** L3 est une démonstration d'infrastructure, pas nécessairement le déploiement complet de React, NestJS et MySQL sur AWS. Le déploiement réel dépend des services et permissions autorisés par AWS Academy Learner Lab.

## 🔐 Sécurité et publication GitHub

Ne jamais publier :

- `backend/.env` et `frontendcafe/.env.local` ;
- mots de passe MySQL ou SMTP, secrets JWT et clés API privées ;
- identifiants temporaires AWS Academy ;
- fichiers `terraform.tfstate`, `terraform.tfvars` réels et dossier `.terraform/` ;
- dossiers `node_modules/` et fichiers de build générés.

Conserver dans Git uniquement des fichiers `.env.example` et `terraform.tfvars.example` avec **des valeurs fictives**. Vérifier le `.gitignore` et `git status` avant chaque `git push`.

## 📌 État du projet

Le développement de l'application et les travaux de déploiement AWS sont réalisés **par étapes**. Les fonctionnalités, les tests, la configuration du mailing et la démonstration Terraform doivent être validés dans l'environnement concerné avant de les déclarer opérationnels.

---

**SmartCafé — Votre pause café, réinventée.**
