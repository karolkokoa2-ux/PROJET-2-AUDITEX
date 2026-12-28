import bcrypt from 'bcryptjs';
import { db, initSchema } from './db.js';

function pad(n) {
  return String(n).padStart(2, '0');
}

function daysAgoIso(days, hour = 11, minute = 30) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setHours(hour, minute, 0, 0);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:00`;
}

function formatCaisseForDaysAgo(days) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return `Caisse-${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}

export async function seedIfEmpty({ force = false } = {}) {
  await initSchema();

  const existing = await db.get('SELECT COUNT(*) AS count FROM boutiques');
  if (Number(existing.count) > 0 && !force) {
    return false;
  }

  if (force) {
    await db.exec(`
      DELETE FROM paiements;
      DELETE FROM vente_items;
      DELETE FROM ventes;
      DELETE FROM caisses;
      DELETE FROM mouvements_stock;
      DELETE FROM produits;
      DELETE FROM clients;
      DELETE FROM categories;
      DELETE FROM unites;
      DELETE FROM users;
      DELETE FROM boutiques;
    `);
  }

  const insertBoutiqueSql = `
    INSERT INTO boutiques (nom, slug, description, adresse, telephone, devise, statut)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `;

  const primaryBoutiqueId = (
    await db.run(
      insertBoutiqueSql,
      'KAPITA',
      'kapita',
      "Boutique de vente de téléphone et d'appareils électroménagers",
      'Lomé Togo',
      '91028284',
      'XOF',
      'active'
    )
  ).lastInsertRowid;

  const auditexTechId = (
    await db.run(
      insertBoutiqueSql,
      'AUDITEX Tech',
      'auditex-tech',
      'Matériel informatique, réseaux et accessoires professionnels',
      'Boulevard du 13 Janvier, Lomé',
      '90112233',
      'XOF',
      'active'
    )
  ).lastInsertRowid;

  const insertUserSql = `
    INSERT INTO users (boutique_id, nom, email, telephone, password_hash, role, actif)
    VALUES (?, ?, ?, ?, ?, ?, 1)
  `;

  const adminId = (await db.run(insertUserSql, primaryBoutiqueId, 'TOURE Ayatoula', 'admin@auditex.tg', '91028284', bcrypt.hashSync('admin2026', 10), 'admin')).lastInsertRowid;
  const borisId = (await db.run(insertUserSql, primaryBoutiqueId, 'BORIS DJIMBARE', 'boris@auditex.tg', '90727288', bcrypt.hashSync('1234', 10), 'gerant')).lastInsertRowid;
  const fridosId = (await db.run(insertUserSql, primaryBoutiqueId, 'fridos', 'fridos@auditex.tg', '90727244', bcrypt.hashSync('1234', 10), 'caissier')).lastInsertRowid;

  const insertCatSql = `INSERT INTO categories (boutique_id, nom, description, statut) VALUES (?, ?, ?, 'actif')`;
  const catAndroid = (await db.run(insertCatSql, primaryBoutiqueId, 'Android', 'Téléphone android')).lastInsertRowid;
  const catOrd = (await db.run(insertCatSql, auditexTechId, 'Ordinateurs', 'PC portables et bureaux')).lastInsertRowid;
  const catAcc = (await db.run(insertCatSql, auditexTechId, 'Accessoires', 'Câbles, souris, claviers et hubs')).lastInsertRowid;

  const insertUnitSql = `INSERT INTO unites (boutique_id, nom, description, statut) VALUES (?, ?, ?, 'actif')`;
  const unitPiece = (await db.run(insertUnitSql, primaryBoutiqueId, 'Pièce', 'Unité')).lastInsertRowid;
  await db.run(insertUnitSql, primaryBoutiqueId, 'Boîte', 'Lot conditionné en boîte');
  const unitPiece2 = (await db.run(insertUnitSql, auditexTechId, 'Pièce', 'Unité')).lastInsertRowid;
  await db.run(insertUnitSql, auditexTechId, 'Mètre', 'Longueur en mètre');

  const insertProductSql = `
    INSERT INTO produits (
      boutique_id, categorie_id, unite_id, nom, reference, code_barres,
      description, emplacement, stock_actuel, stock_min,
      prix_achat, prix_vente, prix_public, visible_public,
      image_1, image_2, image_principale, actif
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1)
  `;

  const pMotorola = (await db.run(insertProductSql, primaryBoutiqueId, catAndroid, unitPiece, 'Motorola 2019', 'PROD-003-1', '8901000000031', 'Smartphone Motorola édition 2019, excellent rapport qualité/prix, batterie longue durée.', 'Vitrine A - Étagère 2', 9, 5, 52000, 72000, 75000, 1, null, null)).lastInsertRowid;
  const pUtp = (await db.run(insertProductSql, primaryBoutiqueId, catAndroid, unitPiece, 'UTP IND', 'PROD-005-1', '8901000000051', 'Équipement mobile & réseau haute fiabilité pour usage quotidien.', 'Rayon B - Casier 1', 11, 2, 23000, 26000, null, 0, null, null)).lastInsertRowid;
  const pPixel4 = (await db.run(insertProductSql, primaryBoutiqueId, catAndroid, unitPiece, 'Pixel 4', 'PROD-002-1', '8901000000021', 'Google Pixel 4 - 64 Go, appareil photo studio, écran OLED 90Hz.', 'Vitrine A - Étagère 1', 4, 5, 50000, 65000, 68000, 1, null, null)).lastInsertRowid;
  const pPixel4a = (await db.run(insertProductSql, primaryBoutiqueId, catAndroid, unitPiece, 'Pixel 4a 5g', 'PROD-001-1', '8901000000011', 'Google Pixel 4a 5G - 128 Go, grand écran OLED, double capteur performant.', 'Vitrine A - Étagère 1', 22, 5, 60000, 75000, 78000, 1, null, null)).lastInsertRowid;

  await db.run(insertProductSql, auditexTechId, catOrd, unitPiece2, 'HP EliteBook 840 G7', 'PROD-001-2', '8902000000012', 'Core i5 10e gén, 16 Go RAM, 512 Go SSD NVMe, écran 14" FHD.', 'Armoire 1', 6, 2, 245000, 310000, 320000, 1, null, null);
  await db.run(insertProductSql, auditexTechId, catAcc, unitPiece2, 'Routeur TP-Link Archer AX1500', 'PROD-002-2', '8902000000022', 'Wi-Fi 6 double bande Gigabit idéal pour bureau et boutique.', 'Rayon Réseau', 12, 3, 28000, 38000, 40000, 1, null, null);

  const insertMvtSql = `INSERT INTO mouvements_stock (boutique_id, produit_id, user_id, type, quantite, motif, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`;
  await db.run(insertMvtSql, primaryBoutiqueId, pPixel4a, adminId, 'entree', 23, 'Stock initial inventaire', daysAgoIso(20, 9, 0));
  await db.run(insertMvtSql, primaryBoutiqueId, pPixel4, adminId, 'entree', 4, 'Stock initial inventaire', daysAgoIso(20, 9, 10));
  await db.run(insertMvtSql, primaryBoutiqueId, pMotorola, adminId, 'entree', 10, 'Stock initial inventaire', daysAgoIso(18, 10, 0));
  await db.run(insertMvtSql, primaryBoutiqueId, pUtp, adminId, 'entree', 12, 'Réapprovisionnement fournisseur', daysAgoIso(10, 14, 0));

  const insertClientSql = `INSERT INTO clients (boutique_id, nom, telephone, adresse, created_at) VALUES (?, ?, ?, ?, ?)`;
  const cNoureini = (await db.run(insertClientSql, primaryBoutiqueId, 'NOUREINI', '98564521', 'Lomé', daysAgoIso(30))).lastInsertRowid;
  const cKadi = (await db.run(insertClientSql, primaryBoutiqueId, 'KADI', '93027120', '', daysAgoIso(25))).lastInsertRowid;
  const cFousseni = (await db.run(insertClientSql, primaryBoutiqueId, 'Fousséni ADHIRIKAH', '92148121', 'Lomé Togo', daysAgoIso(35))).lastInsertRowid;
  await db.run(insertClientSql, primaryBoutiqueId, 'BORIS DJIMBARE', '90727288', 'totsi', daysAgoIso(15));

  const insertCaisseSql = `INSERT INTO caisses (boutique_id, user_id, nom, solde_initial, solde_final, description, statut, ouverte_at, cloturee_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`;
  const cs1 = (await db.run(insertCaisseSql, primaryBoutiqueId, fridosId, formatCaisseForDaysAgo(1), 15000, 36000, '', 'cloturee', daysAgoIso(1, 8, 30), daysAgoIso(1, 19, 0))).lastInsertRowid;
  const cs2 = (await db.run(insertCaisseSql, primaryBoutiqueId, adminId, formatCaisseForDaysAgo(9), 15000, 109000, '', 'cloturee', daysAgoIso(9, 8, 45), daysAgoIso(9, 18, 30))).lastInsertRowid;
  await db.run(insertCaisseSql, primaryBoutiqueId, adminId, formatCaisseForDaysAgo(9), 15000, 20000, '', 'cloturee', daysAgoIso(9, 18, 35), daysAgoIso(9, 20, 0));
  const cs4 = (await db.run(insertCaisseSql, primaryBoutiqueId, adminId, 'Caisse-26/08/2026', 0, 601994, '', 'cloturee', '2026-08-26 08:00:00', '2026-08-26 19:00:00')).lastInsertRowid;
  await db.run(insertCaisseSql, primaryBoutiqueId, adminId, 'Caisse-26/08/2026', 0, 23000, '', 'cloturee', '2026-08-26 19:05:00', '2026-08-26 20:00:00');
  await db.run(insertCaisseSql, primaryBoutiqueId, adminId, 'Caisse-25/08/2026', 0, 50000, '', 'cloturee', '2026-08-25 08:00:00', '2026-08-25 18:00:00');

  const insertVenteSql = `INSERT INTO ventes (boutique_id, client_id, user_id, caisse_id, reference, total_brut, total_remise, total_net, montant_encaisse, statut, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;
  const insertVenteItemSql = `INSERT INTO vente_items (vente_id, produit_id, quantite, prix_unitaire, prix_achat_snapshot, remise, sous_total) VALUES (?, ?, ?, ?, ?, ?, ?)`;
  const insertPaiementSql = `INSERT INTO paiements (vente_id, caisse_id, user_id, montant, mode, created_at) VALUES (?, ?, ?, ?, ?, ?)`;

  const v1 = (await db.run(insertVenteSql, primaryBoutiqueId, cFousseni, adminId, cs4, 'VTE-20260826025015-499', 214994, 0, 214994, 114994, 'partielle', '2026-08-26 10:15:00')).lastInsertRowid;
  await db.run(insertVenteItemSql, v1, pPixel4a, 2, 75000, 60000, 0, 150000);
  await db.run(insertVenteItemSql, v1, pPixel4, 1, 64994, 50000, 0, 64994);
  await db.run(insertPaiementSql, v1, cs4, adminId, 114994, 'especes', '2026-08-26 10:18:00');

  const v2 = (await db.run(insertVenteSql, primaryBoutiqueId, cNoureini, adminId, cs4, 'VTE-20260826111357-479', 148000, 0, 148000, 102000, 'partielle', '2026-08-26 11:30:00')).lastInsertRowid;
  await db.run(insertVenteItemSql, v2, pMotorola, 2, 74000, 52000, 0, 148000);
  await db.run(insertPaiementSql, v2, cs4, adminId, 102000, 'mobile_money', '2026-08-26 11:35:00');

  const v3 = (await db.run(insertVenteSql, primaryBoutiqueId, cNoureini, adminId, cs4, 'VTE-20260826133946-240', 384000, 0, 384000, 70000, 'partielle', '2026-08-26 13:45:00')).lastInsertRowid;
  await db.run(insertVenteItemSql, v3, pPixel4a, 4, 75000, 60000, 0, 300000);
  await db.run(insertVenteItemSql, v3, pMotorola, 1, 72000, 52000, 0, 72000);
  await db.run(insertVenteItemSql, v3, pUtp, 1, 12000, 23000, 0, 12000);
  await db.run(insertPaiementSql, v3, cs4, adminId, 70000, 'especes', '2026-08-26 13:50:00');

  const v4 = (await db.run(insertVenteSql, primaryBoutiqueId, cFousseni, borisId, cs2, 'VTE-20261219191822-715', 72000, 2000, 70000, 55000, 'partielle', daysAgoIso(9, 15, 20))).lastInsertRowid;
  await db.run(insertVenteItemSql, v4, pMotorola, 1, 72000, 52000, 2000, 70000);
  await db.run(insertPaiementSql, v4, cs2, adminId, 55000, 'especes', daysAgoIso(9, 15, 25));

  const v5 = (await db.run(insertVenteSql, primaryBoutiqueId, cFousseni, borisId, cs2, 'VTE-20261219101500-512', 75000, 0, 75000, 75000, 'encaissee', daysAgoIso(12, 11, 10))).lastInsertRowid;
  await db.run(insertVenteItemSql, v5, pPixel4a, 1, 75000, 60000, 0, 75000);
  await db.run(insertPaiementSql, v5, cs2, adminId, 75000, 'mobile_money', daysAgoIso(12, 11, 15));

  const v6 = (await db.run(insertVenteSql, primaryBoutiqueId, cKadi, fridosId, cs1, 'V-20261227195014-90CCF', 26000, 0, 26000, 21000, 'partielle', daysAgoIso(1, 16, 40))).lastInsertRowid;
  await db.run(insertVenteItemSql, v6, pUtp, 1, 26000, 23000, 0, 26000);
  await db.run(insertPaiementSql, v6, cs1, fridosId, 21000, 'especes', daysAgoIso(1, 16, 45));

  await db.run(insertMvtSql, primaryBoutiqueId, pPixel4a, borisId, 'vente', 1, 'Vente VTE-20261219101500-512', daysAgoIso(12, 11, 10));
  await db.run(insertMvtSql, primaryBoutiqueId, pMotorola, borisId, 'vente', 1, 'Vente VTE-20261219191822-715', daysAgoIso(9, 15, 20));
  await db.run(insertMvtSql, primaryBoutiqueId, pUtp, fridosId, 'vente', 1, 'Vente V-20261227195014-90CCF', daysAgoIso(1, 16, 40));

  return true;
}

const isDirectRun = process.argv[1] && process.argv[1].endsWith('seed.js');
if (isDirectRun) {
  const force = process.argv.includes('--force');
  const seeded = await seedIfEmpty({ force });
  console.log(seeded ? 'Base de données initialisée avec succès.' : 'Base de données déjà peuplée (utilisez --force pour réinitialiser).');
  process.exit(0);
}
