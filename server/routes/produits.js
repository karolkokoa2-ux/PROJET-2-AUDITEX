import { Router } from 'express';
import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs';
import * as XLSX from 'xlsx';
import Papa from 'papaparse';
import { db, UPLOAD_DIR, generateProductRef, withTransaction } from '../db.js';
import { requireAuth, requireRoles, formatProductRow } from '../middleware.js';

const router = Router();

const storage = process.env.VERCEL
  ? multer.memoryStorage()
  : multer.diskStorage({
      destination: (_req, _file, cb) => {
        fs.mkdirSync(UPLOAD_DIR, { recursive: true });
        cb(null, UPLOAD_DIR);
      },
      filename: (_req, file, cb) => {
        const ext = path.extname(file.originalname || '').toLowerCase() || '.jpg';
        const safeExt = ['.jpg', '.jpeg', '.png', '.webp'].includes(ext) ? ext : '.jpg';
        cb(null, `prod-${Date.now()}-${Math.round(Math.random() * 1e6)}${safeExt}`);
      },
    });

function fileToImageUrl(file) {
  if (!file) return null;
  if (file.buffer) {
    return `data:${file.mimetype};base64,${file.buffer.toString('base64')}`;
  }
  return `/uploads/products/${file.filename}`;
}

const uploadImages = multer({
  storage,
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.mimetype)) {
      return cb(new Error('Format image non supporté (JPG, PNG ou WebP uniquement).'));
    }
    cb(null, true);
  },
});

const uploadCsv = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

// GET /api/produits
router.get('/produits', requireAuth, async (req, res, next) => {
  try {
    const search = String(req.query.search || '').trim().toLowerCase();
    const codeBarres = String(req.query.code_barres || '').trim();
    const includeInactive = req.query.include_inactive === '1';

    const baseRows = await db.all(
      `SELECT p.*, c.nom AS categorie_nom, u.nom AS unite_nom
       FROM produits p
       LEFT JOIN categories c ON c.id = p.categorie_id
       LEFT JOIN unites u ON u.id = p.unite_id
       WHERE p.boutique_id = ? ${includeInactive ? '' : 'AND p.actif = 1'}
       ORDER BY p.id DESC`,
      req.boutiqueId
    );

    const activeRows = includeInactive ? baseRows.filter((r) => r.actif) : baseRows;
    let quantiteTotale = 0;
    let stockFaible = 0;
    let ruptures = 0;
    let valeurAchat = 0;
    let valeurVente = 0;

    for (const r of activeRows) {
      quantiteTotale += Number(r.stock_actuel || 0);
      if (r.stock_actuel <= 0) ruptures++;
      else if (r.stock_actuel <= r.stock_min) stockFaible++;
      valeurAchat += Number(r.stock_actuel || 0) * Number(r.prix_achat || 0);
      valeurVente += Number(r.stock_actuel || 0) * Number(r.prix_vente || 0);
    }

    let filtered = baseRows;
    if (codeBarres) {
      filtered = filtered.filter(
        (r) =>
          (r.code_barres && r.code_barres.toLowerCase() === codeBarres.toLowerCase()) ||
          (r.reference && r.reference.toLowerCase() === codeBarres.toLowerCase())
      );
    } else if (search) {
      filtered = filtered.filter((r) =>
        [r.nom, r.reference, r.code_barres, r.categorie_nom, r.emplacement]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(search))
      );
    }

    const kpis = {
      total_produits: activeRows.length,
      quantite_totale: quantiteTotale,
      stock_faible: stockFaible,
      ruptures,
    };
    if (req.user.role === 'admin') {
      kpis.valeur_achat = Math.round(valeurAchat);
      kpis.valeur_vente = Math.round(valeurVente);
      kpis.benefice_potentiel = Math.round(valeurVente - valeurAchat);
    }

    res.json({
      items: filtered.map((r) => formatProductRow(r, req.user.role)),
      kpis,
      next_reference: await generateProductRef(req.boutiqueId),
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/produits/export/excel
router.get('/produits/export/excel', requireAuth, requireRoles('admin'), async (req, res, next) => {
  try {
    const rows = await db.all(
      `SELECT p.reference, p.nom, c.nom AS categorie, u.nom AS unite, p.code_barres,
              p.stock_actuel, p.stock_min, p.prix_achat, p.prix_vente, p.prix_public,
              p.visible_public, p.emplacement
       FROM produits p
       LEFT JOIN categories c ON c.id = p.categorie_id
       LEFT JOIN unites u ON u.id = p.unite_id
       WHERE p.boutique_id = ? AND p.actif = 1
       ORDER BY p.reference ASC`,
      req.boutiqueId
    );

    const data = rows.map((r) => ({
      Référence: r.reference,
      Produit: r.nom,
      Catégorie: r.categorie || '',
      Unité: r.unite || '',
      'Code-barres': r.code_barres || '',
      'Stock actuel': r.stock_actuel,
      'Stock min': r.stock_min,
      'Prix Achat (XOF)': r.prix_achat,
      'Prix Vente (XOF)': r.prix_vente,
      'Prix Public (XOF)': r.prix_public ?? '',
      'Visible public': r.visible_public ? 'Oui' : 'Non',
      Emplacement: r.emplacement || '',
      Statut: r.stock_actuel <= 0 ? 'Rupture' : r.stock_actuel <= r.stock_min ? 'Stock faible' : 'Disponible',
    }));

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(data);
    XLSX.utils.book_append_sheet(wb, ws, 'Stock & Produits');
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="stock-produits.xlsx"');
    res.send(buf);
  } catch (err) {
    next(err);
  }
});

// POST /api/produits
router.post(
  '/produits',
  requireAuth,
  requireRoles('admin'),
  uploadImages.fields([
    { name: 'image_1', maxCount: 1 },
    { name: 'image_2', maxCount: 1 },
  ]),
  async (req, res, next) => {
    try {
      const nom = String(req.body?.nom || '').trim();
      const categorieId = Number(req.body?.categorie_id);
      const uniteId = Number(req.body?.unite_id);
      const codeBarres = String(req.body?.code_barres || '').trim();
      const description = String(req.body?.description || '').trim();
      const emplacement = String(req.body?.emplacement || '').trim();
      const visiblePublic = req.body?.visible_public === 'true' || req.body?.visible_public === '1' || req.body?.visible_public === true ? 1 : 0;
      const prixPublicRaw = req.body?.prix_public;
      const prixPublic = prixPublicRaw !== undefined && prixPublicRaw !== '' && prixPublicRaw !== null ? Number(prixPublicRaw) : null;
      const stockActuel = Math.max(0, Number.parseInt(req.body?.stock_actuel ?? 0, 10) || 0);
      const stockMin = Math.max(0, Number.parseInt(req.body?.stock_min ?? 0, 10) || 0);
      const prixAchat = Math.max(0, Number(req.body?.prix_achat ?? 0) || 0);
      const prixVente = Math.max(0, Number(req.body?.prix_vente ?? 0) || 0);
      const imagePrincipale = Number(req.body?.image_principale) === 2 ? 2 : 1;

      if (!nom || !categorieId || !uniteId) {
        return res.status(400).json({ error: 'Nom, catégorie et unité sont obligatoires.' });
      }

      const image1 = fileToImageUrl(req.files?.image_1?.[0]);
      const image2 = fileToImageUrl(req.files?.image_2?.[0]);

      const created = await withTransaction(async (tx) => {
        const reference = String(req.body?.reference || '').trim() || (await generateProductRef(req.boutiqueId, tx));
        const info = await tx.run(
          `INSERT INTO produits (
            boutique_id, categorie_id, unite_id, nom, reference, code_barres,
            description, emplacement, stock_actuel, stock_min,
            prix_achat, prix_vente, prix_public, visible_public,
            image_1, image_2, image_principale, actif
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
          req.boutiqueId,
          categorieId,
          uniteId,
          nom,
          reference,
          codeBarres,
          description,
          emplacement,
          stockActuel,
          stockMin,
          prixAchat,
          prixVente,
          prixPublic,
          visiblePublic,
          image1,
          image2,
          imagePrincipale
        );

        const productId = info.lastInsertRowid;
        if (stockActuel > 0) {
          await tx.run(
            `INSERT INTO mouvements_stock (boutique_id, produit_id, user_id, type, quantite, motif)
             VALUES (?, ?, ?, 'entree', ?, 'Stock initial à la création')`,
            req.boutiqueId,
            productId,
            req.user.id,
            stockActuel
          );
        }

        return tx.get(
          `SELECT p.*, c.nom AS categorie_nom, u.nom AS unite_nom
           FROM produits p
           LEFT JOIN categories c ON c.id = p.categorie_id
           LEFT JOIN unites u ON u.id = p.unite_id
           WHERE p.id = ?`,
          productId
        );
      });

      res.status(201).json(formatProductRow(created, req.user.role));
    } catch (err) {
      next(err);
    }
  }
);

// PUT /api/produits/:id
router.put(
  '/produits/:id',
  requireAuth,
  requireRoles('admin'),
  uploadImages.fields([
    { name: 'image_1', maxCount: 1 },
    { name: 'image_2', maxCount: 1 },
  ]),
  async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      const existing = await db.get('SELECT * FROM produits WHERE id = ? AND boutique_id = ?', id, req.boutiqueId);
      if (!existing) return res.status(404).json({ error: 'Produit introuvable.' });

      const nom = String(req.body?.nom ?? existing.nom).trim();
      const categorieId = req.body?.categorie_id ? Number(req.body.categorie_id) : existing.categorie_id;
      const uniteId = req.body?.unite_id ? Number(req.body.unite_id) : existing.unite_id;
      const codeBarres = String(req.body?.code_barres ?? existing.code_barres).trim();
      const description = String(req.body?.description ?? existing.description).trim();
      const emplacement = String(req.body?.emplacement ?? existing.emplacement).trim();
      const visiblePublic =
        req.body?.visible_public !== undefined
          ? req.body.visible_public === 'true' || req.body.visible_public === '1' || req.body.visible_public === true
            ? 1
            : 0
          : existing.visible_public;
      const prixPublic =
        req.body?.prix_public !== undefined
          ? req.body.prix_public === '' || req.body.prix_public === null
            ? null
            : Number(req.body.prix_public)
          : existing.prix_public;
      const stockMin = req.body?.stock_min !== undefined ? Math.max(0, Number.parseInt(req.body.stock_min, 10) || 0) : existing.stock_min;
      const prixAchat = req.body?.prix_achat !== undefined ? Math.max(0, Number(req.body.prix_achat) || 0) : existing.prix_achat;
      const prixVente = req.body?.prix_vente !== undefined ? Math.max(0, Number(req.body.prix_vente) || 0) : existing.prix_vente;
      const actif = req.body?.actif !== undefined ? (req.body.actif === true || req.body.actif === 'true' || req.body.actif === '1' || req.body.actif === 1 ? 1 : 0) : existing.actif;
      const imagePrincipale = req.body?.image_principale !== undefined ? (Number(req.body.image_principale) === 2 ? 2 : 1) : existing.image_principale;

      const image1 = req.files?.image_1?.[0]
        ? fileToImageUrl(req.files.image_1[0])
        : req.body?.remove_image_1 === '1'
          ? null
          : existing.image_1;
      const image2 = req.files?.image_2?.[0]
        ? fileToImageUrl(req.files.image_2[0])
        : req.body?.remove_image_2 === '1'
          ? null
          : existing.image_2;

      await db.run(
        `UPDATE produits
         SET categorie_id = ?, unite_id = ?, nom = ?, code_barres = ?, description = ?,
             emplacement = ?, stock_min = ?, prix_achat = ?, prix_vente = ?, prix_public = ?,
             visible_public = ?, image_1 = ?, image_2 = ?, image_principale = ?, actif = ?
         WHERE id = ? AND boutique_id = ?`,
        categorieId,
        uniteId,
        nom,
        codeBarres,
        description,
        emplacement,
        stockMin,
        prixAchat,
        prixVente,
        prixPublic,
        visiblePublic,
        image1,
        image2,
        imagePrincipale,
        actif,
        id,
        req.boutiqueId
      );

      const updated = await db.get(
        `SELECT p.*, c.nom AS categorie_nom, u.nom AS unite_nom
         FROM produits p
         LEFT JOIN categories c ON c.id = p.categorie_id
         LEFT JOIN unites u ON u.id = p.unite_id
         WHERE p.id = ?`,
        id
      );

      res.json(formatProductRow(updated, req.user.role));
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/produits/mouvement (ACID stock entry/exit)
router.post('/produits/mouvement', requireAuth, requireRoles('admin'), async (req, res) => {
  const produitId = Number(req.body?.produit_id);
  const type = String(req.body?.type || '').trim();
  const quantite = Number.parseInt(req.body?.quantite, 10);
  const motif = String(req.body?.motif || '').trim();
  const nouveauPrixAchat = req.body?.prix_achat !== undefined && req.body.prix_achat !== '' ? Number(req.body.prix_achat) : null;
  const nouveauPrixVente = req.body?.prix_vente !== undefined && req.body.prix_vente !== '' ? Number(req.body.prix_vente) : null;

  if (!produitId || !['entree', 'sortie', 'ajustement'].includes(type) || !Number.isFinite(quantite) || quantite <= 0) {
    return res.status(400).json({ error: 'Produit, type valide et quantité positive requis.' });
  }

  try {
    const result = await withTransaction(async (tx) => {
      const p = await tx.get('SELECT * FROM produits WHERE id = ? AND boutique_id = ?', produitId, req.boutiqueId);
      if (!p) throw Object.assign(new Error('Produit introuvable.'), { status: 404 });

      let newStock = p.stock_actuel;
      if (type === 'entree') newStock += quantite;
      else if (type === 'sortie') {
        if (p.stock_actuel < quantite) {
          throw Object.assign(new Error(`Stock insuffisant (disponible : ${p.stock_actuel}).`), { status: 400 });
        }
        newStock -= quantite;
      } else {
        newStock = quantite;
      }

      await tx.run(
        `UPDATE produits
         SET stock_actuel = ?,
             prix_achat = COALESCE(?, prix_achat),
             prix_vente = COALESCE(?, prix_vente)
         WHERE id = ? AND boutique_id = ?`,
        newStock,
        nouveauPrixAchat,
        nouveauPrixVente,
        produitId,
        req.boutiqueId
      );

      await tx.run(
        `INSERT INTO mouvements_stock (boutique_id, produit_id, user_id, type, quantite, motif)
         VALUES (?, ?, ?, ?, ?, ?)`,
        req.boutiqueId,
        produitId,
        req.user.id,
        type,
        quantite,
        motif || (type === 'entree' ? 'Réapprovisionnement' : 'Sortie / ajustement')
      );

      return tx.get(
        `SELECT p.*, c.nom AS categorie_nom, u.nom AS unite_nom
         FROM produits p
         LEFT JOIN categories c ON c.id = p.categorie_id
         LEFT JOIN unites u ON u.id = p.unite_id
         WHERE p.id = ?`,
        produitId
      );
    });

    res.json(formatProductRow(result, req.user.role));
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

// GET /api/produits/:id/mouvements
router.get('/produits/:id/mouvements', requireAuth, async (req, res, next) => {
  try {
    const rows = await db.all(
      `SELECT m.*, u.nom AS user_nom
       FROM mouvements_stock m
       LEFT JOIN users u ON u.id = m.user_id
       WHERE m.produit_id = ? AND m.boutique_id = ?
       ORDER BY m.id DESC
       LIMIT 50`,
      Number(req.params.id),
      req.boutiqueId
    );
    res.json({ items: rows });
  } catch (err) {
    next(err);
  }
});

// CSV Templates Download
router.get('/produits/import/template/:type', requireAuth, requireRoles('admin'), (req, res) => {
  const type = req.params.type;
  let csv = '';
  let filename = 'modele-produits.csv';

  if (type === 'complet') {
    filename = 'modele-complet.csv';
    csv = [
      'type;id_commande;nom_client;contact;reference;nom;categorie;quantite;prix_achat;prix_vente;code_barres;description;stock_minimum;emplacement;prix_public;visible_public;date;client;reference_produit;remise;remise_globale;date_ouverture;solde_initial;reference_vente;caisse;montant;mode_encaissement',
      'produit;;;;PROD-010-1;Samsung A15;Android;10;85000;105000;8901000000100;Smartphone 128Go;3;Vitrine B;108000;1;;;;;;;;;;;',
    ].join('\n');
  } else {
    csv = [
      'reference;nom;categorie;quantite;prix_achat;prix_vente;code_barres;description;stock_minimum;emplacement;prix_public;visible_public',
      'PROD-010-1;Samsung A15;Android;10;85000;105000;8901000000100;Smartphone 128Go;3;Vitrine B;108000;1',
    ].join('\n');
  }

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send('\uFEFF' + csv);
});

// POST /api/produits/import/csv
router.post('/produits/import/csv', requireAuth, requireRoles('admin'), uploadCsv.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Veuillez sélectionner un fichier CSV.' });

  const mode = String(req.body?.mode || 'standard'); // 'standard' | 'complet'
  const text = req.file.buffer.toString('utf8').replace(/^\uFEFF/, '');
  const parsed = Papa.parse(text, {
    header: true,
    delimiter: ';',
    skipEmptyLines: true,
    transformHeader: (h) => h.trim().toLowerCase(),
  });

  if (parsed.errors.length && parsed.data.length === 0) {
    return res.status(400).json({ error: 'Fichier CSV invalide (séparateur point-virgule attendu).' });
  }

  if (parsed.data.length > 5000) {
    return res.status(400).json({ error: 'Le fichier dépasse la limite de 5 000 lignes.' });
  }

  try {
    const summary = await withTransaction(async (tx) => {
      let defaultUnit = await tx.get(
        "SELECT id FROM unites WHERE boutique_id = ? AND statut = 'actif' ORDER BY id ASC LIMIT 1",
        req.boutiqueId
      );
      if (!defaultUnit) {
        const info = await tx.run(
          "INSERT INTO unites (boutique_id, nom, description, statut) VALUES (?, 'Pièce', 'Unité', 'actif')",
          req.boutiqueId
        );
        defaultUnit = { id: info.lastInsertRowid };
      }

      let imported = 0;
      let ignored = 0;
      const createdCategories = new Set();

      for (let i = 0; i < parsed.data.length; i++) {
        const row = parsed.data[i];
        const lineNum = i + 2;

        if (mode === 'complet') {
          const rowType = String(row.type || '').trim().toLowerCase();
          if (rowType !== 'produit' && rowType !== 'produits') {
            ignored++;
            continue;
          }
        }

        const nom = String(row.nom || '').trim();
        const catName = String(row.categorie || '').trim();
        const quantite = Number(String(row.quantite ?? '').replace(',', '.'));
        const prixAchat = Number(String(row.prix_achat ?? '').replace(',', '.'));
        const prixVente = Number(String(row.prix_vente ?? '').replace(',', '.'));

        if (!nom || !catName || !Number.isFinite(quantite) || quantite < 0 || !Number.isFinite(prixAchat) || prixAchat < 0 || !Number.isFinite(prixVente) || prixVente < 0) {
          throw Object.assign(new Error(`Ligne ${lineNum} invalide : vérifiez nom, categorie, quantite, prix_achat et prix_vente.`), { status: 400 });
        }

        let reference = String(row.reference || '').trim();
        if (!reference) {
          if (mode === 'complet') {
            reference = `IMP-${Date.now().toString(36).toUpperCase()}-${lineNum}`;
          } else {
            throw Object.assign(new Error(`Ligne ${lineNum} : la colonne reference est obligatoire.`), { status: 400 });
          }
        }

        const dup = await tx.get('SELECT id FROM produits WHERE boutique_id = ? AND reference = ?', req.boutiqueId, reference);
        if (dup) {
          throw Object.assign(new Error(`Ligne ${lineNum} : la référence "${reference}" existe déjà dans la boutique. Import annulé.`), { status: 409 });
        }

        let cat = await tx.get('SELECT id FROM categories WHERE boutique_id = ? AND LOWER(nom) = LOWER(?)', req.boutiqueId, catName);
        if (!cat) {
          const ci = await tx.run(
            "INSERT INTO categories (boutique_id, nom, description, statut) VALUES (?, ?, 'Créée via import CSV', 'actif')",
            req.boutiqueId,
            catName
          );
          cat = { id: ci.lastInsertRowid };
          createdCategories.add(catName);
        }

        const codeBarres = String(row.code_barres || row.code_barre || '').trim();
        const description = String(row.description || '').trim();
        const stockMin = Math.max(0, Math.round(Number(row.stock_minimum || 0) || 0));
        const emplacement = String(row.emplacement || '').trim();
        const prixPublicRaw = String(row.prix_public ?? '').trim();
        const prixPublic = prixPublicRaw !== '' ? Number(prixPublicRaw) : null;
        const visibleRaw = String(row.visible_public ?? '').trim();
        const visiblePublic = visibleRaw === '1' || visibleRaw.toLowerCase() === 'true' ? 1 : 0;

        const info = await tx.run(
          `INSERT INTO produits (
            boutique_id, categorie_id, unite_id, nom, reference, code_barres,
            description, emplacement, stock_actuel, stock_min,
            prix_achat, prix_vente, prix_public, visible_public, actif
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
          req.boutiqueId,
          cat.id,
          defaultUnit.id,
          nom,
          reference,
          codeBarres,
          description,
          emplacement,
          Math.round(quantite),
          stockMin,
          prixAchat,
          prixVente,
          prixPublic,
          visiblePublic
        );

        if (quantite > 0) {
          await tx.run(
            `INSERT INTO mouvements_stock (boutique_id, produit_id, user_id, type, quantite, motif)
             VALUES (?, ?, ?, 'entree', ?, 'Import CSV')`,
            req.boutiqueId,
            info.lastInsertRowid,
            req.user.id,
            Math.round(quantite)
          );
        }

        imported++;
      }

      return { imported, ignored, categories_creees: Array.from(createdCategories) };
    });

    res.json({ ok: true, ...summary });
  } catch (err) {
    res.status(err.status || 400).json({ error: err.message });
  }
});

// Categories CRUD
router.get('/categories', requireAuth, async (req, res, next) => {
  try {
    const rows = await db.all('SELECT * FROM categories WHERE boutique_id = ? ORDER BY id DESC', req.boutiqueId);
    res.json({
      items: rows,
      kpis: {
        total: rows.length,
        actives: rows.filter((r) => r.statut === 'actif').length,
        inactives: rows.filter((r) => r.statut === 'inactif').length,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post('/categories', requireAuth, requireRoles('admin', 'gerant'), async (req, res, next) => {
  try {
    const nom = String(req.body?.nom || '').trim();
    const description = String(req.body?.description || '').trim();
    if (!nom) return res.status(400).json({ error: 'Le nom de la catégorie est obligatoire.' });

    const info = await db.run(
      "INSERT INTO categories (boutique_id, nom, description, statut) VALUES (?, ?, ?, 'actif')",
      req.boutiqueId,
      nom,
      description
    );
    res.status(201).json(await db.get('SELECT * FROM categories WHERE id = ?', info.lastInsertRowid));
  } catch (err) {
    next(err);
  }
});

router.put('/categories/:id', requireAuth, requireRoles('admin', 'gerant'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const existing = await db.get('SELECT * FROM categories WHERE id = ? AND boutique_id = ?', id, req.boutiqueId);
    if (!existing) return res.status(404).json({ error: 'Catégorie introuvable.' });

    const nom = String(req.body?.nom ?? existing.nom).trim();
    const description = String(req.body?.description ?? existing.description).trim();
    const statut = req.body?.statut === 'inactif' ? 'inactif' : 'actif';

    await db.run(
      'UPDATE categories SET nom = ?, description = ?, statut = ? WHERE id = ? AND boutique_id = ?',
      nom,
      description,
      statut,
      id,
      req.boutiqueId
    );
    res.json(await db.get('SELECT * FROM categories WHERE id = ?', id));
  } catch (err) {
    next(err);
  }
});

// Unites CRUD
router.get('/unites', requireAuth, async (req, res, next) => {
  try {
    const rows = await db.all('SELECT * FROM unites WHERE boutique_id = ? ORDER BY id DESC', req.boutiqueId);
    res.json({ items: rows });
  } catch (err) {
    next(err);
  }
});

router.post('/unites', requireAuth, requireRoles('admin', 'gerant'), async (req, res, next) => {
  try {
    const nom = String(req.body?.nom || '').trim();
    const description = String(req.body?.description || '').trim();
    if (!nom) return res.status(400).json({ error: "Le nom de l'unité est obligatoire." });

    const info = await db.run(
      "INSERT INTO unites (boutique_id, nom, description, statut) VALUES (?, ?, ?, 'actif')",
      req.boutiqueId,
      nom,
      description
    );
    res.status(201).json(await db.get('SELECT * FROM unites WHERE id = ?', info.lastInsertRowid));
  } catch (err) {
    next(err);
  }
});

router.put('/unites/:id', requireAuth, requireRoles('admin', 'gerant'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const existing = await db.get('SELECT * FROM unites WHERE id = ? AND boutique_id = ?', id, req.boutiqueId);
    if (!existing) return res.status(404).json({ error: 'Unité introuvable.' });

    const nom = String(req.body?.nom ?? existing.nom).trim();
    const description = String(req.body?.description ?? existing.description).trim();
    const statut = req.body?.statut === 'inactif' ? 'inactif' : 'actif';

    await db.run(
      'UPDATE unites SET nom = ?, description = ?, statut = ? WHERE id = ? AND boutique_id = ?',
      nom,
      description,
      statut,
      id,
      req.boutiqueId
    );
    res.json(await db.get('SELECT * FROM unites WHERE id = ?', id));
  } catch (err) {
    next(err);
  }
});

export default router;
