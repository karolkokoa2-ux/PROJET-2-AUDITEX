import { Router } from 'express';
import bcrypt from 'bcryptjs';
import fs from 'node:fs';
import path from 'node:path';
import { db, UPLOAD_DIR, withTransaction } from '../db.js';
import { requireAuth, requireRoles, signToken } from '../middleware.js';

const router = Router();

router.post('/login', async (req, res, next) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (!email || !password) {
      return res.status(400).json({ error: 'Email et mot de passe requis.' });
    }

    const user = await db.get(
      `SELECT u.*, b.nom AS boutique_nom, b.slug AS boutique_slug, b.devise AS boutique_devise
       FROM users u
       LEFT JOIN boutiques b ON b.id = u.boutique_id
       WHERE LOWER(u.email) = ?`,
      email
    );

    if (!user || !bcrypt.compareSync(password, user.password_hash)) {
      return res.status(401).json({ error: 'Identifiants invalides.' });
    }

    if (!user.actif) {
      return res.status(403).json({ error: 'Ce compte est suspendu. Contactez un administrateur.' });
    }

    const token = signToken(user);
    const boutiques =
      user.role === 'admin'
        ? await db.all('SELECT id, nom, slug, description, adresse, telephone, devise, statut FROM boutiques ORDER BY id ASC')
        : await db.all(
            'SELECT id, nom, slug, description, adresse, telephone, devise, statut FROM boutiques WHERE id = ?',
            user.boutique_id
          );

    return res.json({
      token,
      user: {
        id: user.id,
        boutique_id: user.boutique_id,
        boutique_nom: user.boutique_nom,
        boutique_slug: user.boutique_slug,
        boutique_devise: user.boutique_devise || 'XOF',
        nom: user.nom,
        email: user.email,
        telephone: user.telephone,
        role: user.role,
      },
      boutiques,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const activeBoutique = await db.get(
      'SELECT id, nom, slug, description, adresse, telephone, devise, statut FROM boutiques WHERE id = ?',
      req.boutiqueId
    );

    const boutiques =
      req.user.role === 'admin'
        ? await db.all('SELECT id, nom, slug, description, adresse, telephone, devise, statut FROM boutiques ORDER BY id ASC')
        : await db.all(
            'SELECT id, nom, slug, description, adresse, telephone, devise, statut FROM boutiques WHERE id = ?',
            req.user.boutique_id
          );

    res.json({
      user: req.user,
      activeBoutique,
      boutiques,
    });
  } catch (err) {
    next(err);
  }
});

// Users CRUD (admin & gerant can view; admin can create/update/toggle)
router.get('/users', requireAuth, requireRoles('admin', 'gerant'), async (req, res, next) => {
  try {
    const isAdmin = req.user.role === 'admin';
    const rows = isAdmin
      ? await db.all(`
          SELECT u.id, u.boutique_id, u.nom, u.email, u.telephone, u.role, u.actif, u.created_at,
                 b.nom AS boutique_nom
          FROM users u
          LEFT JOIN boutiques b ON b.id = u.boutique_id
          ORDER BY u.id DESC
        `)
      : await db.all(
          `SELECT u.id, u.boutique_id, u.nom, u.email, u.telephone, u.role, u.actif, u.created_at,
                  b.nom AS boutique_nom
           FROM users u
           LEFT JOIN boutiques b ON b.id = u.boutique_id
           WHERE u.boutique_id = ?
           ORDER BY u.id DESC`,
          req.boutiqueId
        );

    const boutiqueCount = isAdmin
      ? Number((await db.get('SELECT COUNT(*) AS c FROM boutiques')).c)
      : 1;

    res.json({
      items: rows.map((r) => ({ ...r, actif: Boolean(r.actif) })),
      kpis: {
        total: rows.length,
        actifs: rows.filter((r) => r.actif).length,
        suspendus: rows.filter((r) => !r.actif).length,
        boutiques: boutiqueCount,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post('/users', requireAuth, requireRoles('admin'), async (req, res, next) => {
  try {
    const nom = String(req.body?.nom || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const telephone = String(req.body?.telephone || '').trim();
    const role = String(req.body?.role || 'caissier').trim();
    const password = String(req.body?.password || '');
    const boutiqueId = req.body?.boutique_id ? Number(req.body.boutique_id) : req.boutiqueId;

    if (!nom || !email || !password) {
      return res.status(400).json({ error: 'Nom, email et mot de passe sont obligatoires.' });
    }
    if (!['admin', 'gerant', 'caissier'].includes(role)) {
      return res.status(400).json({ error: 'Rôle invalide.' });
    }
    if (password.length < 4) {
      return res.status(400).json({ error: 'Le mot de passe doit contenir au moins 4 caractères.' });
    }

    const exists = await db.get('SELECT id FROM users WHERE LOWER(email) = ?', email);
    if (exists) {
      return res.status(409).json({ error: 'Un utilisateur avec cet email existe déjà.' });
    }

    const result = await db.run(
      `INSERT INTO users (boutique_id, nom, email, telephone, password_hash, role, actif)
       VALUES (?, ?, ?, ?, ?, ?, 1)`,
      boutiqueId || null,
      nom,
      email,
      telephone,
      bcrypt.hashSync(password, 10),
      role
    );

    const created = await db.get(
      `SELECT u.id, u.boutique_id, u.nom, u.email, u.telephone, u.role, u.actif, u.created_at, b.nom AS boutique_nom
       FROM users u LEFT JOIN boutiques b ON b.id = u.boutique_id WHERE u.id = ?`,
      result.lastInsertRowid
    );

    res.status(201).json({ ...created, actif: Boolean(created.actif) });
  } catch (err) {
    next(err);
  }
});

router.put('/users/:id', requireAuth, requireRoles('admin'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const existing = await db.get('SELECT * FROM users WHERE id = ?', id);
    if (!existing) return res.status(404).json({ error: 'Utilisateur introuvable.' });

    const nom = String(req.body?.nom ?? existing.nom).trim();
    const email = String(req.body?.email ?? existing.email).trim().toLowerCase();
    const telephone = String(req.body?.telephone ?? existing.telephone).trim();
    const role = String(req.body?.role ?? existing.role).trim();
    const boutiqueId = req.body?.boutique_id !== undefined ? Number(req.body.boutique_id) || null : existing.boutique_id;
    const actif = req.body?.actif !== undefined ? (req.body.actif ? 1 : 0) : existing.actif;
    const password = req.body?.password ? String(req.body.password) : null;

    if (!['admin', 'gerant', 'caissier'].includes(role)) {
      return res.status(400).json({ error: 'Rôle invalide.' });
    }

    const dup = await db.get('SELECT id FROM users WHERE LOWER(email) = ? AND id != ?', email, id);
    if (dup) return res.status(409).json({ error: 'Cet email est déjà utilisé.' });

    const hash = password ? bcrypt.hashSync(password, 10) : existing.password_hash;
    await db.run(
      `UPDATE users
       SET boutique_id = ?, nom = ?, email = ?, telephone = ?, role = ?, actif = ?, password_hash = ?
       WHERE id = ?`,
      boutiqueId,
      nom,
      email,
      telephone,
      role,
      actif,
      hash,
      id
    );

    const updated = await db.get(
      `SELECT u.id, u.boutique_id, u.nom, u.email, u.telephone, u.role, u.actif, u.created_at, b.nom AS boutique_nom
       FROM users u LEFT JOIN boutiques b ON b.id = u.boutique_id WHERE u.id = ?`,
      id
    );

    res.json({ ...updated, actif: Boolean(updated.actif) });
  } catch (err) {
    next(err);
  }
});

router.delete('/users/:id', requireAuth, requireRoles('admin'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (id === req.user.id) {
      return res.status(400).json({ error: 'Vous ne pouvez pas supprimer votre propre compte.' });
    }
    const existing = await db.get('SELECT id FROM users WHERE id = ?', id);
    if (!existing) return res.status(404).json({ error: 'Utilisateur introuvable.' });

    await db.run('DELETE FROM users WHERE id = ?', id);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// Boutiques CRUD (Admin only for mutations)
router.get('/boutiques', requireAuth, async (req, res, next) => {
  try {
    const rows =
      req.user.role === 'admin'
        ? await db.all('SELECT * FROM boutiques ORDER BY id ASC')
        : await db.all('SELECT * FROM boutiques WHERE id = ?', req.boutiqueId);
    res.json({ items: rows });
  } catch (err) {
    next(err);
  }
});

router.post('/boutiques', requireAuth, requireRoles('admin'), async (req, res, next) => {
  try {
    const nom = String(req.body?.nom || '').trim();
    const description = String(req.body?.description || '').trim();
    const adresse = String(req.body?.adresse || '').trim();
    const telephone = String(req.body?.telephone || '').trim();
    const devise = String(req.body?.devise || 'XOF').trim().toUpperCase();
    const rawSlug = String(req.body?.slug || nom)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');

    if (!nom) return res.status(400).json({ error: 'Le nom de la boutique est obligatoire.' });
    const slug = rawSlug || `boutique-${Date.now()}`;
    const exists = await db.get('SELECT id FROM boutiques WHERE slug = ?', slug);
    if (exists) return res.status(409).json({ error: 'Ce slug de boutique existe déjà.' });

    const info = await db.run(
      `INSERT INTO boutiques (nom, slug, description, adresse, telephone, devise, statut)
       VALUES (?, ?, ?, ?, ?, ?, 'active')`,
      nom,
      slug,
      description,
      adresse,
      telephone,
      devise
    );

    const bId = info.lastInsertRowid;
    await db.run(`INSERT INTO unites (boutique_id, nom, description, statut) VALUES (?, 'Pièce', 'Unité', 'actif')`, bId);
    await db.run(`INSERT INTO categories (boutique_id, nom, description, statut) VALUES (?, 'Général', 'Catégorie par défaut', 'actif')`, bId);

    const created = await db.get('SELECT * FROM boutiques WHERE id = ?', bId);
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

router.put('/boutiques/:id', requireAuth, requireRoles('admin'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const existing = await db.get('SELECT * FROM boutiques WHERE id = ?', id);
    if (!existing) return res.status(404).json({ error: 'Boutique introuvable.' });

    const nom = String(req.body?.nom ?? existing.nom).trim();
    const description = String(req.body?.description ?? existing.description).trim();
    const adresse = String(req.body?.adresse ?? existing.adresse).trim();
    const telephone = String(req.body?.telephone ?? existing.telephone).trim();
    const devise = String(req.body?.devise ?? existing.devise).trim().toUpperCase();
    const statut = req.body?.statut === 'inactive' ? 'inactive' : 'active';
    const slug = String(req.body?.slug ?? existing.slug)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');

    const dup = await db.get('SELECT id FROM boutiques WHERE slug = ? AND id != ?', slug, id);
    if (dup) return res.status(409).json({ error: 'Ce slug est déjà utilisé.' });

    await db.run(
      `UPDATE boutiques SET nom = ?, slug = ?, description = ?, adresse = ?, telephone = ?, devise = ?, statut = ?
       WHERE id = ?`,
      nom,
      slug,
      description,
      adresse,
      telephone,
      devise,
      statut,
      id
    );

    res.json(await db.get('SELECT * FROM boutiques WHERE id = ?', id));
  } catch (err) {
    next(err);
  }
});

router.delete('/boutiques/:id', requireAuth, requireRoles('admin'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const existing = await db.get('SELECT id FROM boutiques WHERE id = ?', id);
    if (!existing) return res.status(404).json({ error: 'Boutique introuvable.' });

    const countRow = await db.get('SELECT COUNT(*) AS c FROM boutiques');
    if (Number(countRow.c) <= 1) {
      return res.status(400).json({ error: 'Impossible de supprimer la dernière boutique.' });
    }

    await db.run('DELETE FROM boutiques WHERE id = ?', id);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// POST /api/boutiques/:id/dupliquer (replicate boutique configuration & data)
router.post('/boutiques/:id/dupliquer', requireAuth, requireRoles('admin'), async (req, res) => {
  const sourceId = Number(req.params.id);
  const source = await db.get('SELECT * FROM boutiques WHERE id = ?', sourceId);
  if (!source) return res.status(404).json({ error: 'Boutique source introuvable.' });

  const mode = req.body?.mode === 'existing' ? 'existing' : 'new';
  const copyCategories = req.body?.copy_categories !== false;
  const copyUnites = req.body?.copy_unites !== false;
  const copyProduits = req.body?.copy_produits !== false;
  const copyImages = req.body?.copy_images !== false;
  const stockMode = req.body?.stock_mode === 'copy' ? 'copy' : 'zero';
  const copyClients = Boolean(req.body?.copy_clients);

  const copiedFiles = [];

  const duplicateImageFile = (imgUrl) => {
    if (!copyImages || !imgUrl) return null;
    if (String(imgUrl).startsWith('data:')) return imgUrl;
    if (!String(imgUrl).startsWith('/uploads/products/')) return null;
    const oldFilename = path.basename(imgUrl);
    const oldPath = path.join(UPLOAD_DIR, oldFilename);
    if (!fs.existsSync(oldPath)) return null;
    const ext = path.extname(oldFilename) || '.jpg';
    const newFilename = `prod-${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`;
    const newPath = path.join(UPLOAD_DIR, newFilename);
    fs.copyFileSync(oldPath, newPath);
    copiedFiles.push(newPath);
    return `/uploads/products/${newFilename}`;
  };

  try {
    const result = await withTransaction(async (tx) => {
      let targetId;

      if (mode === 'existing') {
        targetId = Number(req.body?.target_boutique_id);
        if (!targetId || targetId === sourceId) {
          throw Object.assign(new Error('Sélectionnez une autre boutique cible valide.'), { status: 400 });
        }
        const target = await tx.get('SELECT * FROM boutiques WHERE id = ?', targetId);
        if (!target) throw Object.assign(new Error('Boutique cible introuvable.'), { status: 404 });
      } else {
        const nom = String(req.body?.nom || '').trim();
        if (!nom) throw Object.assign(new Error('Le nom de la nouvelle boutique est obligatoire.'), { status: 400 });
        const description = String(req.body?.description ?? source.description ?? '').trim();
        const adresse = String(req.body?.adresse ?? source.adresse ?? '').trim();
        const telephone = String(req.body?.telephone ?? source.telephone ?? '').trim();
        const devise = String(req.body?.devise ?? source.devise ?? 'XOF').trim().toUpperCase();
        const rawSlug = String(req.body?.slug || nom)
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/(^-|-$)/g, '');
        let slug = rawSlug || `boutique-${Date.now()}`;
        if (await tx.get('SELECT id FROM boutiques WHERE slug = ?', slug)) {
          if (req.body?.slug && String(req.body.slug).trim()) {
            throw Object.assign(new Error('Ce slug URL est déjà utilisé.'), { status: 409 });
          }
          slug = `${slug}-${Date.now().toString(36).slice(-4)}`;
        }

        const bInfo = await tx.run(
          `INSERT INTO boutiques (nom, slug, description, adresse, telephone, devise, statut)
           VALUES (?, ?, ?, ?, ?, ?, 'active')`,
          nom,
          slug,
          description,
          adresse,
          telephone,
          devise
        );
        targetId = bInfo.lastInsertRowid;
      }

      const catMap = new Map();
      const unitMap = new Map();
      let createdCats = 0;
      let createdUnits = 0;
      let createdProduits = 0;
      let skippedProduits = 0;
      let copiedImagesCount = 0;
      let createdClients = 0;

      if (copyCategories || copyProduits) {
        const srcCats = await tx.all('SELECT * FROM categories WHERE boutique_id = ?', sourceId);
        for (const c of srcCats) {
          const existing = await tx.get(
            'SELECT id FROM categories WHERE boutique_id = ? AND LOWER(nom) = LOWER(?)',
            targetId,
            c.nom
          );
          if (existing) {
            catMap.set(c.id, existing.id);
          } else {
            const ci = await tx.run(
              'INSERT INTO categories (boutique_id, nom, description, statut) VALUES (?, ?, ?, ?)',
              targetId,
              c.nom,
              c.description || '',
              c.statut || 'actif'
            );
            catMap.set(c.id, ci.lastInsertRowid);
            createdCats++;
          }
        }
      }

      if (copyUnites || copyProduits) {
        const srcUnits = await tx.all('SELECT * FROM unites WHERE boutique_id = ?', sourceId);
        for (const u of srcUnits) {
          const existing = await tx.get(
            'SELECT id FROM unites WHERE boutique_id = ? AND LOWER(nom) = LOWER(?)',
            targetId,
            u.nom
          );
          if (existing) {
            unitMap.set(u.id, existing.id);
          } else {
            const ui = await tx.run(
              'INSERT INTO unites (boutique_id, nom, description, statut) VALUES (?, ?, ?, ?)',
              targetId,
              u.nom,
              u.description || '',
              u.statut || 'actif'
            );
            unitMap.set(u.id, ui.lastInsertRowid);
            createdUnits++;
          }
        }
      }

      if (mode === 'new' && Number((await tx.get('SELECT COUNT(*) AS c FROM unites WHERE boutique_id = ?', targetId)).c) === 0) {
        await tx.run("INSERT INTO unites (boutique_id, nom, description, statut) VALUES (?, 'Pièce', 'Unité', 'actif')", targetId);
      }
      if (mode === 'new' && Number((await tx.get('SELECT COUNT(*) AS c FROM categories WHERE boutique_id = ?', targetId)).c) === 0) {
        await tx.run("INSERT INTO categories (boutique_id, nom, description, statut) VALUES (?, 'Général', 'Catégorie par défaut', 'actif')", targetId);
      }

      if (copyProduits) {
        const srcProds = await tx.all('SELECT * FROM produits WHERE boutique_id = ? AND actif = 1 ORDER BY id ASC', sourceId);
        for (const p of srcProds) {
          let newRef = p.reference;
          const m = /^(PROD-\d+)-\d+$/i.exec(p.reference || '');
          if (m) newRef = `${m[1]}-${targetId}`;

          const dup = await tx.get('SELECT id FROM produits WHERE boutique_id = ? AND reference = ?', targetId, newRef);
          if (dup) {
            skippedProduits++;
            continue;
          }

          const targetCatId = catMap.get(p.categorie_id);
          const targetUnitId = unitMap.get(p.unite_id);
          if (!targetCatId || !targetUnitId) {
            skippedProduits++;
            continue;
          }

          const img1 = duplicateImageFile(p.image_1);
          const img2 = duplicateImageFile(p.image_2);
          if (img1) copiedImagesCount++;
          if (img2) copiedImagesCount++;

          const stockActuel = stockMode === 'copy' ? Math.max(0, Number(p.stock_actuel || 0)) : 0;

          const pInfo = await tx.run(
            `INSERT INTO produits (
              boutique_id, categorie_id, unite_id, nom, reference, code_barres,
              description, emplacement, stock_actuel, stock_min,
              prix_achat, prix_vente, prix_public, visible_public,
              image_1, image_2, image_principale, actif
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
            targetId,
            targetCatId,
            targetUnitId,
            p.nom,
            newRef,
            p.code_barres || '',
            p.description || '',
            p.emplacement || '',
            stockActuel,
            p.stock_min || 0,
            p.prix_achat || 0,
            p.prix_vente || 0,
            p.prix_public ?? null,
            p.visible_public ? 1 : 0,
            img1,
            img2,
            p.image_principale || 1
          );

          if (stockActuel > 0) {
            await tx.run(
              `INSERT INTO mouvements_stock (boutique_id, produit_id, user_id, type, quantite, motif)
               VALUES (?, ?, ?, 'entree', ?, ?)`,
              targetId,
              pInfo.lastInsertRowid,
              req.user.id,
              stockActuel,
              `Réplication depuis ${source.nom}`
            );
          }
          createdProduits++;
        }
      }

      if (copyClients) {
        const srcClients = await tx.all('SELECT * FROM clients WHERE boutique_id = ? ORDER BY id ASC', sourceId);
        for (const c of srcClients) {
          const dup = await tx.get(
            "SELECT id FROM clients WHERE boutique_id = ? AND LOWER(nom) = LOWER(?) AND COALESCE(telephone, '') = COALESCE(?, '')",
            targetId,
            c.nom,
            c.telephone || ''
          );
          if (!dup) {
            await tx.run(
              'INSERT INTO clients (boutique_id, nom, telephone, adresse) VALUES (?, ?, ?, ?)',
              targetId,
              c.nom,
              c.telephone || '',
              c.adresse || ''
            );
            createdClients++;
          }
        }
      }

      return {
        boutique: await tx.get('SELECT * FROM boutiques WHERE id = ?', targetId),
        summary: {
          categories: createdCats,
          unites: createdUnits,
          produits: createdProduits,
          skipped_produits: skippedProduits,
          images: copiedImagesCount,
          clients: createdClients,
        },
      };
    });

    res.status(201).json(result);
  } catch (err) {
    for (const f of copiedFiles) {
      try {
        fs.unlinkSync(f);
      } catch {
        // ignore cleanup error
      }
    }
    res.status(err.status || 500).json({ error: err.message });
  }
});

export default router;
