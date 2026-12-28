# Technical Requirements Document (TRD)
## Architecture Technique — Application Web de Gestion de Boutique

---

## 1. Architecture Globale

L'application suit une architecture web **Client-Serveur (Monolithe modulaire ou API REST + SPA)** conçue pour être légère, sécurisée, multi-tenant (multi-boutiques) et facile à déployer sur un hébergement VPS ou PaaS standard.

### 1.1 Stack Technologique Recommandée
* **Frontend :** React (avec Vite) ou Next.js / Laravel Blade + Alpine.js + Tailwind CSS (UI responsive, tableaux dynamiques type DataTables, icônes Lucide).
* **Backend :** Node.js (Express / NestJS) ou PHP (Laravel) ou Python (FastAPI / Django).
* **Base de données :** **PostgreSQL** ou **MySQL 8+** (indispensable pour les transactions ACID sur les stocks et les caisses).
* **Stockage Fichiers (Images produits) :** Stockage local sécurisé (`/storage/products`) ou compatible S3 (ex. Cloudflare R2 / MinIO).
* **Exports / Imports :** Librairies dédiées pour `.xlsx` (ExcelJS / PhpSpreadsheet) et `.csv` (PapaParse / native CSV).

---

## 2. Modèle de Données (Schéma Relationnel)

Toutes les tables métier intègrent une clé étrangère `boutique_id` pour garantir l'isolation multi-boutiques.

### 2.1 Tables Principales

* **`boutiques`**
  * `id` (PK), `nom`, `slug` (pour l'URL publique), `adresse`, `telephone`, `devise` (défaut: `XOF`), `created_at`.
* **`users`**
  * `id` (PK), `boutique_id` (FK), `nom`, `email` (unique), `password_hash`, `role` (`admin`, `caissier`, `gestionnaire`), `actif` (bool).
* **`categories`**
  * `id` (PK), `boutique_id` (FK), `nom`, `description`, `statut` (`actif`, `inactif`).
* **`unites`**
  * `id` (PK), `boutique_id` (FK), `nom`, `description`, `statut` (`actif`, `inactif`).
* **`produits`**
  * `id` (PK), `boutique_id` (FK), `categorie_id` (FK), `unite_id` (FK)
  * `nom`, `reference` (unique par boutique, ex. `PROD-001-1`), `code_barres` (indexé)
  * `description`, `emplacement`
  * `stock_actuel` (int), `stock_min` (int)
  * `prix_achat` (decimal/int), `prix_vente` (decimal/int), `prix_public` (nullable)
  * `visible_public` (bool), `image_1` (url), `image_2` (url), `image_principale` (`1` ou `2`)
* **`mouvements_stock`**
  * `id` (PK), `boutique_id` (FK), `produit_id` (FK), `user_id` (FK)
  * `type` (`entree`, `sortie`, `vente`, `ajustement`), `quantite` (int), `motif`, `created_at`.
* **`clients`**
  * `id` (PK), `boutique_id` (FK), `nom`, `telephone`, `adresse`, `created_at`.
* **`caisses`**
  * `id` (PK), `boutique_id` (FK), `user_id` (FK)
  * `nom` (ex. `Caisse-28/12/2026`), `solde_initial`, `solde_final` (nullable), `description`
  * `statut` (`ouverte`, `cloturee`), `ouverte_at`, `cloturee_at`.
* **`ventes`**
  * `id` (PK), `boutique_id` (FK), `client_id` (FK nullable), `user_id` (FK), `caisse_id` (FK nullable)
  * `reference` (unique), `total_brut`, `total_remise`, `total_net`, `montant_encaisse`
  * `statut` (`non_encaissee`, `partielle`, `encaissee`), `created_at`.
* **`vente_items`**
  * `id` (PK), `vente_id` (FK), `produit_id` (FK)
  * `quantite` (int), `prix_unitaire`, `remise`, `sous_total`.
* **`paiements`**
  * `id` (PK), `vente_id` (FK), `caisse_id` (FK), `user_id` (FK)
  * `montant`, `mode` (`especes`, `mobile_money`, `carte`, `virement`), `created_at`.

---

## 3. Spécifications des API (Endpoints Principaux)

Toutes les routes privées nécessitent un token d'authentification (JWT ou Session Cookie `HttpOnly`) et un contexte `boutique_id`.

| Module | Méthode & Route | Description |
| :--- | :--- | :--- |
| **Auth** | `POST /api/auth/login` | Connexion et récupération du profil/rôle |
| **Produits** | `GET /api/produits` | Liste paginée, recherche, filtres + KPIs stock |
| **Produits** | `POST /api/produits` | Création produit (multipart pour les 2 images) |
| **Produits** | `POST /api/produits/mouvement` | Entrée ou sortie de stock (transaction SQL) |
| **Produits** | `GET /api/produits/export/excel` | Génération et téléchargement du fichier `.xlsx` |
| **Produits** | `POST /api/produits/import/csv` | Import en masse avec validation des colonnes |
| **Catégories** | `GET/POST/PUT /api/categories` | Gestion des catégories |
| **Unités** | `GET/POST/PUT /api/unites` | Gestion des unités de mesure |
| **Ventes** | `GET /api/ventes?du=...&au=...` | Liste des ventes sur période + KPIs financiers |
| **Ventes** | `POST /api/ventes` | Création vente + décrémentation atomique du stock |
| **Caisses** | `GET /api/caisses` | Liste des sessions de caisse |
| **Caisses** | `POST /api/caisses/ouvrir` | Ouverture d'une nouvelle caisse |
| **Caisses** | `POST /api/caisses/:id/cloturer` | Clôture et figeage du solde final |
| **Clients** | `GET/POST/PUT /api/clients` | Gestion CRM + calcul du CA et reste à encaisser |
| **Public** | `GET /api/public/:slug/catalogue` | Catalogue public (sans auth, produits visibles uniquement) |

---

## 4. Règles Métier & Logique Critique

1. **Intégrité du Stock (Transactions ACID) :**
   Lors de la validation d'une vente (`POST /api/ventes`), la création de la vente, l'insertion des `vente_items`, la création des `mouvements_stock` (`type = 'vente'`) et la mise à jour de `produits.stock_actuel` doivent s'exécuter dans **une seule transaction base de données** (rollback en cas d'erreur ou de stock insuffisant).
2. **Calcul des Indicateurs de Stock :**
   * $\text{Valeur d'achat} = \sum (\text{stock\_actuel} \times \text{prix\_achat})$
   * $\text{Valeur de vente} = \sum (\text{stock\_actuel} \times \text{prix\_vente})$
   * $\text{Bénéfice potentiel} = \text{Valeur de vente} - \text{Valeur d'achat}$
3. **Génération Automatique des Références :**
   Format `PROD-{NUMERO_SEQUENTIEL}-{BOUTIQUE_ID}` (ex. `PROD-005-1`) généré côté backend avec verrouillage ou séquence SQL pour éviter les doublons.
4. **Support Lecteur Code-Barres / QR Code (Douchette) :**
   En mode *Lecteur*, un champ de saisie garde le focus automatique. Les douchettes USB/Bluetooth émulent un clavier terminé par la touche `Entrée` (`Enter`) : à la détection, le frontend interroge `GET /api/produits?code_barres=...` et ajoute automatiquement l'article au panier (ou incrémente sa quantité s'il est déjà présent).

---

## 5. Sécurité & Performance
* **Authentification :** Hachage des mots de passe avec `bcrypt` ou `Argon2`.
* **Validation des Fichiers :** Restriction stricte sur les uploads d'images (`jpg`, `png`, `webp`, max 2 Mo par image) et redimensionnement/compression côté serveur pour accélérer l'espace public.
* **Indexation SQL :** Index composites sur `(boutique_id, code_barres)`, `(boutique_id, reference)` et `(boutique_id, created_at)` sur la table `ventes`.
* **Sauvegardes :** Backup quotidien automatisé de la base de données.