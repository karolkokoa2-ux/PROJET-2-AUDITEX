# Product Requirements Document (PRD)
## Application Web de Gestion de Boutique (Matériel Informatique & Divers)

---

## 1. Vision & Objectifs du Produit

### 1.1 Vision
Offrir aux commerçants de matériel informatique, téléphonie et articles divers une plateforme web intuitive, centralisée et multi-boutiques permettant de piloter l'ensemble de leur activité commerciale : gestion fine des stocks, suivi des ventes et des encaissements, relation client, trésorerie de caisse et vitrine en ligne publique.

### 1.2 Objectifs Clés
* **Centralisation :** Regrouper l'inventaire, la facturation, la caisse et le CRM dans une interface unique.
* **Fiabilité des Stocks :** Éviter les ruptures grâce aux alertes de stock faible et tracer chaque entrée/sortie.
* **Rapidité de Vente :** Accélérer le passage en caisse grâce au support du lecteur code-barres/QR code et à la création rapide de clients.
* **Transparence Financière :** Suivre en temps réel la valeur d'achat, la valeur de vente, le bénéfice potentiel, les remises et les créances clients (ventes non ou partiellement encaissées).
* **Visibilité Externe :** Permettre la publication sélective d'articles sur un catalogue public partageable.

---

## 2. Utilisateurs Cibles & Rôles

| Rôle | Description | Accès Principaux |
| :--- | :--- | :--- |
| **Administrateur** | Propriétaire ou gérant principal | Accès complet : toutes les boutiques, utilisateurs, rapports financiers, paramètres, suppression/modification globale. |
| **Responsable / Caissier** | Vendeur ou gestionnaire de point de vente | Gestion des ventes, ouverture/clôture de sa caisse, consultation du stock, ajout de clients. |
| **Client Final** | Acheteur (via l'espace public) | Consultation du catalogue public et des prix publics uniquement. |

---

## 3. Périmètre Fonctionnel (Modules)

### 3.1 Tableau de Bord (Dashboard)
* Vue synthétique de la santé de la boutique : nombre de produits, quantité totale en stock, alertes (stock faible / ruptures), ventes de la période, état des caisses et chiffre d'affaires.

### 3.2 Gestion du Stock & Produits
* **Indicateurs (KPIs) :** Nombre total de références, quantité totale d'unités, nombre de produits en *Stock faible*, nombre de *Ruptures*, *Valeur d'achat*, *Valeur de vente*, *Bénéfice potentiel* (en XOF / F CFA).
* **Création / Édition de Produit :**
  * Nom du produit (obligatoire).
  * Référence (générée automatiquement, ex. `PROD-001-1`).
  * Code-barres (manuel ou scanné).
  * Catégorie & Unité de mesure (obligatoires).
  * Description libre.
  * Option **Visible sur le catalogue public** + **Prix public (F CFA)** facultatif.
  * Images du produit (2 images maximum avec sélection de l'image principale).
  * **Stock initial :** Quantité, Prix d'achat, Prix de vente, Stock minimum (seuil d'alerte), Emplacement (rayon, étagère...).
* **Mouvements de Stock :** Boutons dédiés pour enregistrer une *Entrée de stock* (réapprovisionnement) ou une *Sortie de stock* (perte, casse, ajustement).
* **Statuts Automatiques :** `Disponible`, `Stock faible` (si $\text{Stock} \le \text{Stock minimum}$), `Rupture` (si $\text{Stock} = 0$).
* **Actions & Exports :** Recherche/filtrage, pagination, export **Excel**, import en masse via **CSV**, impression d'étiquette/fiche produit.

### 3.3 Catégories & Unités de Mesure
* **Catégories :** CRUD complet (Nom, Description, Statut Actif/Inactif) avec compteurs (Total, Actives, Inactives).
* **Unités de mesure :** CRUD complet (ex. *Pièce*, *Boîte*, *Mètre*, *Lot*) avec Statut Actif/Inactif.

### 3.4 Gestion des Ventes (Point de Vente)
* **Filtrage par période :** Sélection de dates (*Du* / *Au*) et raccourci *Semaine en cours*.
* **Indicateurs (KPIs) :** Commandes totales, Déjà encaissées, Non encaissées, Partiellement encaissées, Total non encaissé (créances), Total remise.
* **Enregistrement d'une Vente (Panier) :**
  * Association à un client existant, création rapide d'un nouveau client (Nom, Téléphone, Adresse), ou vente anonyme.
  * **Mode de saisie :** *Manuel* ou *Lecteur (douchette / QR code)*.
  * Ajout de lignes au panier : Produit, Quantité, Prix de vente unitaire, Remise.
  * Calcul automatique du total.
  * Validation avec statut initial (ex. *Non encaissée* avant passage en caisse, ou encaissement direct selon le flux).

### 3.5 Gestion des Caisses (Trésorerie)
* **Indicateurs (KPIs) :** Total caisses, Caisses ouvertes, Caisses clôturées.
* **Ouverture de Caisse :** Nom généré automatiquement (`Caisse-JJ/MM/AAAA`), Solde initial, Description, Responsable associé.
* **Suivi & Clôture :** Suivi des encaissements liés à la session de caisse, calcul du Solde final, changement de statut (*Ouverte* $\rightarrow$ *Clôturée*) et consultation de l'historique.

### 3.6 Gestion des Clients (CRM)
* **Indicateurs (KPIs) :** Nombre de clients, Nombre de commandes, Chiffre d'affaires généré, Reste à encaisser.
* **Annuaire Client :** Nom, Contact (téléphone), Adresse, historique des commandes, solde restant dû.

### 3.7 Multi-Boutiques, Utilisateurs & Rapports
* **Boutiques :** Sélecteur de boutique active dans l'en-tête (ex. *CHmobile*) permettant de gérer plusieurs points de vente sur la même instance.
* **Utilisateurs :** Gestion des comptes et des permissions (Admin, Vendeur/Caissier).
* **Rapports :** Synthèses des ventes, marges, mouvements de stock et clôtures de caisse.

### 3.8 Espace Public & Partage
* Vitrine web publique affichant uniquement les produits cochés *Visible sur le catalogue public* avec leur image principale et leur prix public.
* Lien rapide *Partager mon site* pour diffuser le catalogue sur WhatsApp / réseaux sociaux.

---

## 4. Parcours Utilisateurs Principaux (User Flows)

1. **Vente au comptoir :**
   Le caissier ouvre une caisse (`Caisse-JJ/MM/AAAA`) avec son fond de caisse $\rightarrow$ Va dans *Ventes* $\rightarrow$ Scanne un article via la douchette $\rightarrow$ Sélectionne ou crée le client $\rightarrow$ Valide la vente $\rightarrow$ Le stock est décrémenté et la transaction est enregistrée.
2. **Réapprovisionnement :**
   Le gérant crée un nouveau produit (ou utilise *Entrée stock* sur un produit existant) $\rightarrow$ Renseigne la quantité, le prix d'achat et de vente $\rightarrow$ Le statut passe automatiquement de `Stock faible` à `Disponible`.
3. **Publication catalogue :**
   Le gérant coche *Visible sur le catalogue public* sur les articles phares $\rightarrow$ Partage le lien via *Partager mon site*.

---

## 5. Exigences Non-Fonctionnelles
* **Ergonomie & Responsive :** Interface fluide sur ordinateur (desktop pour la caisse) et consultable sur mobile/tablette.
* **Devise :** Support natif du **F CFA / XOF** (formatage sans décimales superflues, séparateur de milliers).
* **Performance :** Recherche instantanée dans les tableaux et réactivité immédiate lors du scan code-barres.
* **Sécurité :** Isolation stricte des données par boutique et contrôle d'accès par rôle (RBAC).