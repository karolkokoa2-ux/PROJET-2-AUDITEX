import { Router } from 'express';
import * as XLSX from 'xlsx';
import { db, formatCaisseName, generateSaleRef, withTransaction } from '../db.js';
import { requireAuth, requireRoles, todayDateStr } from '../middleware.js';

const router = Router();

function dateBounds(du, au) {
  const start = du && /^\d{4}-\d{2}-\d{2}$/.test(du) ? `${du} 00:00:00` : `${todayDateStr()} 00:00:00`;
  const end = au && /^\d{4}-\d{2}-\d{2}$/.test(au) ? `${au} 23:59:59` : `${todayDateStr()} 23:59:59`;
  return [start, end];
}

// GET /api/dashboard
router.get('/dashboard', requireAuth, async (req, res, next) => {
  try {
    const bId = req.boutiqueId;
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const fmt = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

    const today = fmt(now);
    const weekStartObj = new Date(now);
    const dow = (now.getDay() + 6) % 7;
    weekStartObj.setDate(now.getDate() - dow);
    const weekStart = fmt(weekStartObj);
    const monthStart = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-01`;

    const sumSales = async (start, end) =>
      db.get(
        `SELECT COALESCE(SUM(total_net), 0) AS total, COALESCE(SUM(total_remise), 0) AS remise
         FROM ventes
         WHERE boutique_id = ? AND created_at >= ? AND created_at <= ?`,
        bId,
        `${start} 00:00:00`,
        `${end} 23:59:59`
      );

    const sumProfit = async (start, end) => {
      const row = await db.get(
        `SELECT COALESCE(SUM(vi.sous_total - (vi.quantite * vi.prix_achat_snapshot)), 0) AS benefice
         FROM vente_items vi
         JOIN ventes v ON v.id = vi.vente_id
         WHERE v.boutique_id = ? AND v.created_at >= ? AND v.created_at <= ?`,
        bId,
        `${start} 00:00:00`,
        `${end} 23:59:59`
      );
      return Number(row?.benefice || 0);
    };

    const ventesJour = await sumSales(today, today);
    const ventesSemaine = await sumSales(weekStart, today);
    const ventesMois = await sumSales(monthStart, today);
    const beneficeBrutJour = await sumProfit(today, today);
    const depensesJour = Number(
      (
        await db.get(
          'SELECT COALESCE(SUM(montant), 0) AS total FROM depenses WHERE boutique_id = ? AND date_depense = ?',
          bId,
          today
        )
      )?.total || 0
    );
    const beneficeJour = beneficeBrutJour - depensesJour;
    const margeMoyenneJour = Number(ventesJour.total) > 0 ? (beneficeJour / Number(ventesJour.total)) * 100 : 0;

    const dayNames = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];
    const chart7d = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const ds = fmt(d);
      const s = await sumSales(ds, ds);
      chart7d.push({
        date: ds,
        label: `${dayNames[d.getDay()]} ${pad(d.getDate())}/${pad(d.getMonth() + 1)}`,
        chiffre_affaires: Math.round(Number(s.total || 0)),
      });
    }

    const nonEncaisseJour = (
      await db.get(
        `SELECT COALESCE(SUM(total_net - montant_encaisse), 0) AS total
         FROM ventes
         WHERE boutique_id = ?
           AND created_at >= ? AND created_at <= ?
           AND statut IN ('non_encaissee', 'partielle')`,
        bId,
        `${today} 00:00:00`,
        `${today} 23:59:59`
      )
    ).total;

    const unpaidRows = (
      await db.all(
        `SELECT v.id, v.reference, v.total_net, v.montant_encaisse, v.statut, v.created_at,
                c.nom AS client_nom, c.telephone AS client_telephone
         FROM ventes v
         LEFT JOIN clients c ON c.id = v.client_id
         WHERE v.boutique_id = ? AND v.statut IN ('non_encaissee', 'partielle')
         ORDER BY v.created_at ASC`,
        bId
      )
    ).map((r) => ({
      ...r,
      reste: Math.max(0, Math.round(Number(r.total_net) - Number(r.montant_encaisse))),
    }));

    const totalNonSolde = unpaidRows.reduce((acc, r) => acc + r.reste, 0);

    const alertProducts = (
      await db.all(
        `SELECT id, nom, reference, stock_actuel, stock_min, emplacement
         FROM produits
         WHERE boutique_id = ? AND actif = 1 AND stock_actuel <= stock_min
         ORDER BY stock_actuel ASC, nom ASC`,
        bId
      )
    ).map((p) => ({
      ...p,
      statut: p.stock_actuel <= 0 ? 'rupture' : 'stock_faible',
    }));

    const usersCount = Number(
      (await db.get('SELECT COUNT(*) AS c FROM users WHERE boutique_id = ? AND actif = 1', bId)).c
    );

    const isCaissier = req.user.role === 'caissier';

    let caisseInfo = null;
    if (isCaissier) {
      const caisse =
        (await db.get("SELECT * FROM caisses WHERE boutique_id = ? AND user_id = ? AND statut = 'ouverte' ORDER BY id DESC LIMIT 1", bId, req.user.id)) ||
        (await db.get("SELECT * FROM caisses WHERE boutique_id = ? AND statut = 'ouverte' ORDER BY id DESC LIMIT 1", bId)) ||
        (await db.get('SELECT * FROM caisses WHERE boutique_id = ? AND user_id = ? ORDER BY id DESC LIMIT 1', bId, req.user.id)) ||
        (await db.get('SELECT * FROM caisses WHERE boutique_id = ? ORDER BY id DESC LIMIT 1', bId));

      if (caisse) {
        const encCaisse = (
          await db.get('SELECT COALESCE(SUM(montant), 0) AS total FROM paiements WHERE caisse_id = ?', caisse.id)
        ).total;
        const soldeInit = Math.round(Number(caisse.solde_initial || 0));
        const soldeFinal =
          caisse.statut === 'cloturee'
            ? Math.round(Number(caisse.solde_final ?? soldeInit))
            : Math.round(soldeInit + Number(encCaisse || 0));
        caisseInfo = {
          id: caisse.id,
          nom: caisse.nom,
          statut: caisse.statut,
          solde_initial: soldeInit,
          encaissements: Math.round(Number(encCaisse || 0)),
          solde_final: soldeFinal,
        };
      } else {
        caisseInfo = {
          id: null,
          nom: 'Aucune caisse',
          statut: 'inactive',
          solde_initial: 0,
          encaissements: 0,
          solde_final: 0,
        };
      }
    }

    const kpis = {
      commandes_non_soldees: Math.round(totalNonSolde),
      total_non_encaisse_jour: Math.max(0, Math.round(Number(nonEncaisseJour || 0))),
      ventes_jour: Math.round(Number(ventesJour.total || 0)),
      remises_jour: Math.round(Number(ventesJour.remise || 0)),
      utilisateurs_actifs: usersCount,
    };

    if (isCaissier) {
      kpis.solde_initial = caisseInfo.solde_initial;
      kpis.solde_final = caisseInfo.solde_final;
    } else {
      kpis.depenses_jour = Math.round(depensesJour);
      kpis.benefice_brut_jour = Math.round(beneficeBrutJour);
      kpis.benefice_jour = Math.round(beneficeJour);
      kpis.ventes_semaine = Math.round(Number(ventesSemaine.total || 0));
      kpis.ventes_mois = Math.round(Number(ventesMois.total || 0));
      kpis.marge_moyenne_nette = Number(margeMoyenneJour.toFixed(1));
    }

    res.json({
      kpis,
      caisse_active: caisseInfo,
      chart_7d: isCaissier ? [] : chart7d,
      commandes_non_soldees: unpaidRows,
      produits_alerte: alertProducts,
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/dashboard/unpaid/export
router.get('/dashboard/unpaid/export', requireAuth, async (req, res, next) => {
  try {
    const rows = await db.all(
      `SELECT v.reference, v.created_at, COALESCE(c.nom, 'Client comptoir') AS client,
              COALESCE(c.telephone, '') AS telephone,
              v.total_net, v.montant_encaisse, v.statut
       FROM ventes v LEFT JOIN clients c ON c.id = v.client_id
       WHERE v.boutique_id = ? AND v.statut IN ('non_encaissee', 'partielle')
       ORDER BY v.created_at ASC`,
      req.boutiqueId
    );

    const data = rows.map((r) => ({
      Référence: r.reference,
      Date: String(r.created_at).slice(0, 10),
      Client: r.client,
      Téléphone: r.telephone || '—',
      Total: r.total_net,
      Payé: r.montant_encaisse,
      Reste: Math.max(0, Number(r.total_net) - Number(r.montant_encaisse)),
      Statut: r.statut === 'partielle' ? 'Partiel' : 'Non encaissée',
    }));

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(data);
    XLSX.utils.book_append_sheet(wb, ws, 'Commandes non soldées');
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="commandes-non-soldees.xlsx"');
    res.send(buf);
  } catch (err) {
    next(err);
  }
});

// GET /api/clients
router.get('/clients', requireAuth, async (req, res, next) => {
  try {
    const rows = await db.all(
      `SELECT c.*,
              COUNT(v.id) AS nb_commandes,
              COALESCE(SUM(v.total_net), 0) AS chiffre_affaires,
              COALESCE(SUM(v.total_net - v.montant_encaisse), 0) AS reste_a_encaisser
       FROM clients c
       LEFT JOIN ventes v ON v.client_id = c.id
       WHERE c.boutique_id = ?
       GROUP BY c.id
       ORDER BY c.id DESC`,
      req.boutiqueId
    );

    const totals = await db.get(
      `SELECT COUNT(*) AS commandes,
              COALESCE(SUM(total_net), 0) AS ca,
              COALESCE(SUM(total_net - montant_encaisse), 0) AS reste
       FROM ventes
       WHERE boutique_id = ?`,
      req.boutiqueId
    );

    res.json({
      items: rows.map((r) => ({
        ...r,
        nb_commandes: Number(r.nb_commandes || 0),
        chiffre_affaires: Math.round(Number(r.chiffre_affaires || 0)),
        reste_a_encaisser: Math.max(0, Math.round(Number(r.reste_a_encaisser || 0))),
      })),
      kpis: {
        clients: rows.length,
        commandes: Number(totals?.commandes || 0),
        chiffre_affaires: Math.round(Number(totals?.ca || 0)),
        reste_a_encaisser: Math.max(0, Math.round(Number(totals?.reste || 0))),
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/clients/:id', requireAuth, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const client = await db.get('SELECT * FROM clients WHERE id = ? AND boutique_id = ?', id, req.boutiqueId);
    if (!client) return res.status(404).json({ error: 'Client introuvable.' });

    const ventes = (
      await db.all(
        `SELECT v.*, u.nom AS responsable_nom
         FROM ventes v
         LEFT JOIN users u ON u.id = v.user_id
         WHERE v.client_id = ? AND v.boutique_id = ?
         ORDER BY v.id DESC`,
        id,
        req.boutiqueId
      )
    ).map((v) => ({
      ...v,
      reste: Math.max(0, Math.round(Number(v.total_net) - Number(v.montant_encaisse))),
    }));

    res.json({ client, ventes });
  } catch (err) {
    next(err);
  }
});

router.post('/clients', requireAuth, async (req, res, next) => {
  try {
    const nom = String(req.body?.nom || '').trim();
    const telephone = String(req.body?.telephone || '').trim();
    const adresse = String(req.body?.adresse || '').trim();
    if (!nom || !telephone) return res.status(400).json({ error: 'Le nom et le numéro de téléphone du client sont obligatoires.' });

    const info = await db.run(
      'INSERT INTO clients (boutique_id, nom, telephone, adresse) VALUES (?, ?, ?, ?)',
      req.boutiqueId,
      nom,
      telephone,
      adresse
    );
    res.status(201).json(await db.get('SELECT * FROM clients WHERE id = ?', info.lastInsertRowid));
  } catch (err) {
    next(err);
  }
});

router.put('/clients/:id', requireAuth, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const existing = await db.get('SELECT * FROM clients WHERE id = ? AND boutique_id = ?', id, req.boutiqueId);
    if (!existing) return res.status(404).json({ error: 'Client introuvable.' });

    const nom = String(req.body?.nom ?? existing.nom).trim();
    const telephone = String(req.body?.telephone ?? existing.telephone).trim();
    const adresse = String(req.body?.adresse ?? existing.adresse).trim();

    await db.run(
      'UPDATE clients SET nom = ?, telephone = ?, adresse = ? WHERE id = ? AND boutique_id = ?',
      nom,
      telephone,
      adresse,
      id,
      req.boutiqueId
    );
    res.json(await db.get('SELECT * FROM clients WHERE id = ?', id));
  } catch (err) {
    next(err);
  }
});

// Caisses CRUD & closing
router.get('/caisses', requireAuth, async (req, res, next) => {
  try {
    const rows = (
      await db.all(
        `SELECT cs.*, u.nom AS responsable_nom,
                COALESCE((SELECT SUM(p.montant) FROM paiements p WHERE p.caisse_id = cs.id), 0) AS total_encaissements
         FROM caisses cs
         LEFT JOIN users u ON u.id = cs.user_id
         WHERE cs.boutique_id = ?
         ORDER BY cs.id DESC`,
        req.boutiqueId
      )
    ).map((cs) => ({
      ...cs,
      solde_courant:
        cs.statut === 'cloturee'
          ? Math.round(Number(cs.solde_final ?? cs.solde_initial))
          : Math.round(Number(cs.solde_initial) + Number(cs.total_encaissements || 0)),
    }));

    res.json({
      items: rows,
      kpis: {
        total: rows.length,
        ouvertes: rows.filter((r) => r.statut === 'ouverte').length,
        cloturees: rows.filter((r) => r.statut === 'cloturee').length,
      },
      auto_name: formatCaisseName(),
    });
  } catch (err) {
    next(err);
  }
});

router.get('/caisses/:id', requireAuth, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const caisse = await db.get(
      `SELECT cs.*, u.nom AS responsable_nom
       FROM caisses cs LEFT JOIN users u ON u.id = cs.user_id
       WHERE cs.id = ? AND cs.boutique_id = ?`,
      id,
      req.boutiqueId
    );
    if (!caisse) return res.status(404).json({ error: 'Caisse introuvable.' });

    const paiements = await db.all(
      `SELECT p.*, v.reference AS vente_reference, c.nom AS client_nom, u.nom AS user_nom
       FROM paiements p
       JOIN ventes v ON v.id = p.vente_id
       LEFT JOIN clients c ON c.id = v.client_id
       LEFT JOIN users u ON u.id = p.user_id
       WHERE p.caisse_id = ?
       ORDER BY p.id DESC`,
      id
    );

    const totalEncaissements = paiements.reduce((s, p) => s + Number(p.montant || 0), 0);
    res.json({
      caisse: {
        ...caisse,
        total_encaissements: Math.round(totalEncaissements),
        solde_calcule: Math.round(Number(caisse.solde_initial || 0) + totalEncaissements),
      },
      paiements,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/caisses/ouvrir', requireAuth, async (req, res, next) => {
  try {
    const soldeInitial = Math.max(0, Number(req.body?.solde_initial ?? 0) || 0);
    const description = String(req.body?.description || '').trim();
    const nom = formatCaisseName();

    const info = await db.run(
      `INSERT INTO caisses (boutique_id, user_id, nom, solde_initial, description, statut)
       VALUES (?, ?, ?, ?, ?, 'ouverte')`,
      req.boutiqueId,
      req.user.id,
      nom,
      soldeInitial,
      description
    );

    const created = await db.get(
      `SELECT cs.*, u.nom AS responsable_nom
       FROM caisses cs LEFT JOIN users u ON u.id = cs.user_id
       WHERE cs.id = ?`,
      info.lastInsertRowid
    );
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

router.post('/caisses/:id/cloturer', requireAuth, async (req, res) => {
  const id = Number(req.params.id);
  try {
    const updated = await withTransaction(async (tx) => {
      const caisse = await tx.get('SELECT * FROM caisses WHERE id = ? AND boutique_id = ?', id, req.boutiqueId);
      if (!caisse) throw Object.assign(new Error('Caisse introuvable.'), { status: 404 });
      if (caisse.statut === 'cloturee') throw Object.assign(new Error('Cette caisse est déjà clôturée.'), { status: 400 });

      const totalEnc = (await tx.get('SELECT COALESCE(SUM(montant), 0) AS total FROM paiements WHERE caisse_id = ?', id)).total;
      const soldeFinal = Math.round(Number(caisse.solde_initial || 0) + Number(totalEnc || 0));

      await tx.run(
        `UPDATE caisses
         SET solde_final = ?, statut = 'cloturee', cloturee_at = CURRENT_TIMESTAMP
         WHERE id = ? AND boutique_id = ?`,
        soldeFinal,
        id,
        req.boutiqueId
      );

      return tx.get(
        `SELECT cs.*, u.nom AS responsable_nom
         FROM caisses cs LEFT JOIN users u ON u.id = cs.user_id
         WHERE cs.id = ?`,
        id
      );
    });
    res.json(updated);
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

// Ventes CRUD + ACID stock deduction + payments
router.get('/ventes', requireAuth, async (req, res, next) => {
  try {
    const [start, end] = dateBounds(req.query.du, req.query.au);
    const rows = (
      await db.all(
        `SELECT v.*, c.nom AS client_nom, c.telephone AS client_telephone,
                u.nom AS responsable_nom
         FROM ventes v
         LEFT JOIN clients c ON c.id = v.client_id
         LEFT JOIN users u ON u.id = v.user_id
         WHERE v.boutique_id = ? AND v.created_at >= ? AND v.created_at <= ?
         ORDER BY v.id DESC`,
        req.boutiqueId,
        start,
        end
      )
    ).map((v) => ({
      ...v,
      reste: Math.max(0, Math.round(Number(v.total_net) - Number(v.montant_encaisse))),
    }));

    const kpis = {
      commandes_total: rows.length,
      encaissees: rows.filter((r) => r.statut === 'encaissee').length,
      non_encaissees: rows.filter((r) => r.statut === 'non_encaissee').length,
      partielles: rows.filter((r) => r.statut === 'partielle').length,
      total_non_encaisse: rows.reduce((s, r) => s + r.reste, 0),
      total_remise: Math.round(rows.reduce((s, r) => s + Number(r.total_remise || 0), 0)),
    };

    res.json({ items: rows, kpis });
  } catch (err) {
    next(err);
  }
});

router.get('/ventes/:id', requireAuth, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const vente = await db.get(
      `SELECT v.*, c.nom AS client_nom, c.telephone AS client_telephone, c.adresse AS client_adresse,
              u.nom AS responsable_nom, b.nom AS boutique_nom, b.adresse AS boutique_adresse, b.telephone AS boutique_telephone
       FROM ventes v
       LEFT JOIN clients c ON c.id = v.client_id
       LEFT JOIN users u ON u.id = v.user_id
       LEFT JOIN boutiques b ON b.id = v.boutique_id
       WHERE v.id = ? AND v.boutique_id = ?`,
      id,
      req.boutiqueId
    );
    if (!vente) return res.status(404).json({ error: 'Vente introuvable.' });

    const items = await db.all(
      `SELECT vi.id, vi.produit_id, vi.quantite, vi.prix_unitaire, vi.remise, vi.sous_total,
              p.nom AS produit_nom, p.reference AS produit_reference
       FROM vente_items vi
       JOIN produits p ON p.id = vi.produit_id
       WHERE vi.vente_id = ?`,
      id
    );

    const paiements = await db.all(
      `SELECT p.*, cs.nom AS caisse_nom, u.nom AS user_nom
       FROM paiements p
       LEFT JOIN caisses cs ON cs.id = p.caisse_id
       LEFT JOIN users u ON u.id = p.user_id
       WHERE p.vente_id = ?
       ORDER BY p.id DESC`,
      id
    );

    res.json({
      vente: {
        ...vente,
        reste: Math.max(0, Math.round(Number(vente.total_net) - Number(vente.montant_encaisse))),
      },
      items,
      paiements,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/ventes', requireAuth, async (req, res) => {
  const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
  if (rawItems.length === 0) {
    return res.status(400).json({ error: 'Le panier est vide.' });
  }

  const clientIdInput = req.body?.client_id ? Number(req.body.client_id) : null;
  const newClient = req.body?.new_client || null;
  const encaissementImmediat = Number(req.body?.montant_encaisse || 0);
  const modePaiement = ['especes', 'mobile_money', 'carte', 'virement'].includes(req.body?.mode_paiement)
    ? req.body.mode_paiement
    : 'especes';
  const caisseIdInput = req.body?.caisse_id ? Number(req.body.caisse_id) : null;

  try {
    const created = await withTransaction(async (tx) => {
      let clientId = clientIdInput;
      if (!clientId && newClient && String(newClient.nom || '').trim()) {
        const tel = String(newClient.telephone || '').trim();
        if (!tel) {
          throw Object.assign(new Error('Le numéro de téléphone du nouveau client est obligatoire.'), { status: 400 });
        }
        const ci = await tx.run(
          'INSERT INTO clients (boutique_id, nom, telephone, adresse) VALUES (?, ?, ?, ?)',
          req.boutiqueId,
          String(newClient.nom).trim(),
          tel,
          String(newClient.adresse || '').trim()
        );
        clientId = ci.lastInsertRowid;
      }

      let totalBrut = 0;
      let totalRemise = 0;
      const lineItems = [];

      for (const item of rawItems) {
        const produitId = Number(item.produit_id);
        const qty = Number.parseInt(item.quantite, 10);
        const remise = Math.max(0, Number(item.remise || 0) || 0);

        if (!produitId || !Number.isFinite(qty) || qty <= 0) {
          throw Object.assign(new Error('Quantité invalide dans le panier.'), { status: 400 });
        }

        const p = await tx.get('SELECT * FROM produits WHERE id = ? AND boutique_id = ? AND actif = 1', produitId, req.boutiqueId);
        if (!p) throw Object.assign(new Error('Un produit du panier est introuvable.'), { status: 404 });
        if (p.stock_actuel < qty) {
          throw Object.assign(
            new Error(`Stock insuffisant pour "${p.nom}" (disponible : ${p.stock_actuel}).`),
            { status: 400 }
          );
        }

        const prixUnit = item.prix_unitaire !== undefined ? Math.max(0, Number(item.prix_unitaire) || 0) : Number(p.prix_vente);
        const brut = prixUnit * qty;
        const sousTotal = Math.max(0, brut - remise);

        totalBrut += brut;
        totalRemise += Math.min(brut, remise);
        lineItems.push({
          produit: p,
          quantite: qty,
          prix_unitaire: prixUnit,
          remise: Math.min(brut, remise),
          sous_total: sousTotal,
        });
      }

      const totalNet = Math.max(0, totalBrut - totalRemise);
      let montantEncaisse = 0;
      let activeCaisseId = null;

      if (encaissementImmediat > 0) {
        const caisse = caisseIdInput
          ? await tx.get("SELECT * FROM caisses WHERE id = ? AND boutique_id = ? AND statut = 'ouverte'", caisseIdInput, req.boutiqueId)
          : await tx.get("SELECT * FROM caisses WHERE boutique_id = ? AND statut = 'ouverte' ORDER BY id DESC LIMIT 1", req.boutiqueId);
        if (!caisse) {
          throw Object.assign(new Error('Aucune caisse ouverte pour encaisser cette vente. Ouvrez d’abord une caisse.'), { status: 400 });
        }
        activeCaisseId = caisse.id;
        montantEncaisse = Math.min(totalNet, encaissementImmediat);
      }

      const statut =
        montantEncaisse <= 0
          ? 'non_encaissee'
          : montantEncaisse >= totalNet
            ? 'encaissee'
            : 'partielle';

      const ref = generateSaleRef();
      const vInfo = await tx.run(
        `INSERT INTO ventes (boutique_id, client_id, user_id, caisse_id, reference, total_brut, total_remise, total_net, montant_encaisse, statut)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        req.boutiqueId,
        clientId,
        req.user.id,
        activeCaisseId,
        ref,
        totalBrut,
        totalRemise,
        totalNet,
        montantEncaisse,
        statut
      );

      const venteId = vInfo.lastInsertRowid;

      for (const li of lineItems) {
        await tx.run(
          `INSERT INTO vente_items (vente_id, produit_id, quantite, prix_unitaire, prix_achat_snapshot, remise, sous_total)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          venteId,
          li.produit.id,
          li.quantite,
          li.prix_unitaire,
          li.produit.prix_achat,
          li.remise,
          li.sous_total
        );
        await tx.run('UPDATE produits SET stock_actuel = stock_actuel - ? WHERE id = ? AND boutique_id = ?', li.quantite, li.produit.id, req.boutiqueId);
        await tx.run(
          `INSERT INTO mouvements_stock (boutique_id, produit_id, user_id, type, quantite, motif)
           VALUES (?, ?, ?, 'vente', ?, ?)`,
          req.boutiqueId,
          li.produit.id,
          req.user.id,
          li.quantite,
          `Vente ${ref}`
        );
      }

      if (montantEncaisse > 0 && activeCaisseId) {
        await tx.run(
          `INSERT INTO paiements (vente_id, caisse_id, user_id, montant, mode)
           VALUES (?, ?, ?, ?, ?)`,
          venteId,
          activeCaisseId,
          req.user.id,
          montantEncaisse,
          modePaiement
        );
      }

      return tx.get('SELECT * FROM ventes WHERE id = ?', venteId);
    });

    res.status(201).json(created);
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

// POST /api/ventes/:id/paiements
router.post('/ventes/:id/paiements', requireAuth, async (req, res) => {
  const venteId = Number(req.params.id);
  const montant = Number(req.body?.montant || 0);
  const mode = ['especes', 'mobile_money', 'carte', 'virement'].includes(req.body?.mode) ? req.body.mode : 'especes';
  const caisseIdInput = req.body?.caisse_id ? Number(req.body.caisse_id) : null;

  if (!Number.isFinite(montant) || montant <= 0) {
    return res.status(400).json({ error: 'Le montant doit être supérieur à 0.' });
  }

  try {
    const result = await withTransaction(async (tx) => {
      const vente = await tx.get('SELECT * FROM ventes WHERE id = ? AND boutique_id = ?', venteId, req.boutiqueId);
      if (!vente) throw Object.assign(new Error('Vente introuvable.'), { status: 404 });

      const reste = Math.max(0, Number(vente.total_net) - Number(vente.montant_encaisse));
      if (reste <= 0) throw Object.assign(new Error('Cette vente est déjà entièrement soldée.'), { status: 400 });

      const caisse = caisseIdInput
        ? await tx.get("SELECT * FROM caisses WHERE id = ? AND boutique_id = ? AND statut = 'ouverte'", caisseIdInput, req.boutiqueId)
        : await tx.get("SELECT * FROM caisses WHERE boutique_id = ? AND statut = 'ouverte' ORDER BY id DESC LIMIT 1", req.boutiqueId);
      if (!caisse) {
        throw Object.assign(new Error('Veuillez ouvrir une caisse avant d’enregistrer un encaissement.'), { status: 400 });
      }

      const applied = Math.min(reste, montant);
      const newEnc = Number(vente.montant_encaisse) + applied;
      const newStatut = newEnc >= Number(vente.total_net) ? 'encaissee' : 'partielle';

      await tx.run(
        `INSERT INTO paiements (vente_id, caisse_id, user_id, montant, mode)
         VALUES (?, ?, ?, ?, ?)`,
        venteId,
        caisse.id,
        req.user.id,
        applied,
        mode
      );

      await tx.run(
        'UPDATE ventes SET montant_encaisse = ?, statut = ?, caisse_id = COALESCE(caisse_id, ?) WHERE id = ?',
        newEnc,
        newStatut,
        caisse.id,
        venteId
      );

      return tx.get('SELECT * FROM ventes WHERE id = ?', venteId);
    });

    res.status(201).json(result);
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

// DELETE /api/ventes/:id (Admin only - restores product stock & updates closed caisses)
router.delete('/ventes/:id', requireAuth, requireRoles('admin'), async (req, res) => {
  const venteId = Number(req.params.id);
  try {
    await withTransaction(async (tx) => {
      const vente = await tx.get('SELECT * FROM ventes WHERE id = ? AND boutique_id = ?', venteId, req.boutiqueId);
      if (!vente) throw Object.assign(new Error('Vente introuvable.'), { status: 404 });

      const items = await tx.all('SELECT * FROM vente_items WHERE vente_id = ?', venteId);
      for (const it of items) {
        await tx.run(
          'UPDATE produits SET stock_actuel = stock_actuel + ? WHERE id = ? AND boutique_id = ?',
          it.quantite,
          it.produit_id,
          req.boutiqueId
        );
        await tx.run(
          `INSERT INTO mouvements_stock (boutique_id, produit_id, user_id, type, quantite, motif)
           VALUES (?, ?, ?, 'entree', ?, ?)`,
          req.boutiqueId,
          it.produit_id,
          req.user.id,
          it.quantite,
          `Suppression vente ${vente.reference}`
        );
      }

      const linkedCaisses = await tx.all(
        'SELECT DISTINCT caisse_id FROM paiements WHERE vente_id = ? AND caisse_id IS NOT NULL',
        venteId
      );

      await tx.run('DELETE FROM ventes WHERE id = ? AND boutique_id = ?', venteId, req.boutiqueId);

      for (const row of linkedCaisses) {
        const caisse = await tx.get('SELECT id, statut, solde_initial FROM caisses WHERE id = ?', row.caisse_id);
        if (caisse && caisse.statut === 'cloturee') {
          const cSum = await tx.get('SELECT COALESCE(SUM(montant), 0) AS total FROM paiements WHERE caisse_id = ?', caisse.id);
          const newFinal = Math.round(Number(caisse.solde_initial || 0) + Number(cSum?.total || 0));
          await tx.run('UPDATE caisses SET solde_final = ? WHERE id = ?', newFinal, caisse.id);
        }
      }
    });

    res.json({ ok: true });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

// DELETE /api/paiements/:id (Admin only - atomic recalculation of vente & caisse)
router.delete('/paiements/:id', requireAuth, requireRoles('admin'), async (req, res) => {
  const paiementId = Number(req.params.id);
  try {
    const result = await withTransaction(async (tx) => {
      const p = await tx.get(
        `SELECT p.*, v.boutique_id, v.total_net
         FROM paiements p
         JOIN ventes v ON v.id = p.vente_id
         WHERE p.id = ? AND v.boutique_id = ?`,
        paiementId,
        req.boutiqueId
      );
      if (!p) throw Object.assign(new Error('Encaissement introuvable.'), { status: 404 });

      await tx.run('DELETE FROM paiements WHERE id = ?', paiementId);

      // Recalculate vente montant_encaisse and statut
      const sumRow = await tx.get('SELECT COALESCE(SUM(montant), 0) AS total FROM paiements WHERE vente_id = ?', p.vente_id);
      const newEnc = Math.max(0, Number(sumRow?.total || 0));
      const totalNet = Number(p.total_net || 0);
      const newStatut = newEnc <= 0 ? 'non_encaissee' : newEnc >= totalNet ? 'encaissee' : 'partielle';

      await tx.run('UPDATE ventes SET montant_encaisse = ?, statut = ? WHERE id = ?', newEnc, newStatut, p.vente_id);

      // If linked caisse is closed, keep its solde_final consistent
      if (p.caisse_id) {
        const caisse = await tx.get('SELECT id, statut, solde_initial FROM caisses WHERE id = ?', p.caisse_id);
        if (caisse && caisse.statut === 'cloturee') {
          const cSum = await tx.get('SELECT COALESCE(SUM(montant), 0) AS total FROM paiements WHERE caisse_id = ?', caisse.id);
          const newFinal = Math.round(Number(caisse.solde_initial || 0) + Number(cSum?.total || 0));
          await tx.run('UPDATE caisses SET solde_final = ? WHERE id = ?', newFinal, caisse.id);
        }
      }

      return { ok: true, vente_id: p.vente_id };
    });

    res.json(result);
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

// Reports / Inventaire des ventes (Admin only)
router.get('/rapports/inventaire', requireAuth, requireRoles('admin'), async (req, res, next) => {
  try {
    const [start, end] = dateBounds(req.query.du, req.query.au);

    const summary = await db.get(
      `SELECT COALESCE(SUM(total_net), 0) AS vente_generale,
              COALESCE(SUM(total_remise), 0) AS total_remise,
              COALESCE(SUM(total_net - montant_encaisse), 0) AS total_non_encaisse
       FROM ventes
       WHERE boutique_id = ? AND created_at >= ? AND created_at <= ?`,
      req.boutiqueId,
      start,
      end
    );

    const items = (
      await db.all(
        `SELECT p.id, p.nom, p.reference, p.stock_actuel,
                SUM(vi.quantite) AS quantite_vendue,
                SUM(vi.sous_total) AS vente_total,
                SUM(vi.sous_total - (vi.quantite * vi.prix_achat_snapshot)) AS benefice_total
         FROM vente_items vi
         JOIN ventes v ON v.id = vi.vente_id
         JOIN produits p ON p.id = vi.produit_id
         WHERE v.boutique_id = ? AND v.created_at >= ? AND v.created_at <= ?
         GROUP BY p.id, p.nom, p.reference, p.stock_actuel
         ORDER BY vente_total DESC`,
        req.boutiqueId,
        start,
        end
      )
    ).map((r) => ({
      ...r,
      quantite_vendue: Number(r.quantite_vendue || 0),
      vente_total: Math.round(Number(r.vente_total || 0)),
      benefice_total: Math.round(Number(r.benefice_total || 0)),
    }));

    const beneficeBrut = items.reduce((s, r) => s + r.benefice_total, 0);
    const produitsVendus = items.reduce((s, r) => s + r.quantite_vendue, 0);
    const totalDepenses = Math.round(
      Number(
        (
          await db.get(
            'SELECT COALESCE(SUM(montant), 0) AS total FROM depenses WHERE boutique_id = ? AND date_depense >= ? AND date_depense <= ?',
            req.boutiqueId,
            start.slice(0, 10),
            end.slice(0, 10)
          )
        )?.total || 0
      )
    );
    const beneficeGeneral = Math.round(beneficeBrut - totalDepenses);

    res.json({
      kpis: {
        vente_generale: Math.round(Number(summary?.vente_generale || 0)),
        benefice_brut: Math.round(beneficeBrut),
        total_depenses: totalDepenses,
        benefice_general: beneficeGeneral,
        total_non_encaisse: Math.max(0, Math.round(Number(summary?.total_non_encaisse || 0))),
        total_remise: Math.round(Number(summary?.total_remise || 0)),
        produits_vendus: produitsVendus,
        du: start.slice(0, 10),
        au: end.slice(0, 10),
      },
      items,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/rapports/inventaire/export', requireAuth, requireRoles('admin'), async (req, res, next) => {
  try {
    const [start, end] = dateBounds(req.query.du, req.query.au);
    const items = await db.all(
      `SELECT p.nom, p.reference, p.stock_actuel,
              SUM(vi.quantite) AS quantite_vendue,
              SUM(vi.sous_total) AS vente_total,
              SUM(vi.sous_total - (vi.quantite * vi.prix_achat_snapshot)) AS benefice_total
       FROM vente_items vi
       JOIN ventes v ON v.id = vi.vente_id
       JOIN produits p ON p.id = vi.produit_id
       WHERE v.boutique_id = ? AND v.created_at >= ? AND v.created_at <= ?
       GROUP BY p.id, p.nom, p.reference, p.stock_actuel
       ORDER BY vente_total DESC`,
      req.boutiqueId,
      start,
      end
    );

    const data = items.map((r) => ({
      Produit: r.nom,
      Référence: r.reference,
      'Stock actuel': r.stock_actuel,
      'Quantité vendue': Number(r.quantite_vendue || 0),
      'Vente (XOF)': Math.round(Number(r.vente_total || 0)),
      'Bénéfice (XOF)': Math.round(Number(r.benefice_total || 0)),
    }));

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(data);
    XLSX.utils.book_append_sheet(wb, ws, 'Inventaire des ventes');
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="inventaire-ventes-${start.slice(0, 10)}-${end.slice(0, 10)}.xlsx"`);
    res.send(buf);
  } catch (err) {
    next(err);
  }
});

// Depenses CRUD (Admin only)
router.get('/depenses', requireAuth, requireRoles('admin'), async (req, res, next) => {
  try {
    const [start, end] = dateBounds(req.query.du, req.query.au);
    const du = start.slice(0, 10);
    const au = end.slice(0, 10);
    const catFilter = String(req.query.categorie || '').trim();

    const rows = await db.all(
      `SELECT d.*, u.nom AS user_nom
       FROM depenses d
       LEFT JOIN users u ON u.id = d.user_id
       WHERE d.boutique_id = ? AND d.date_depense >= ? AND d.date_depense <= ?
       ORDER BY d.date_depense DESC, d.id DESC`,
      req.boutiqueId,
      du,
      au
    );

    const filtered = catFilter && catFilter !== 'all' ? rows.filter((r) => r.categorie === catFilter) : rows;
    const totalDepenses = Math.round(filtered.reduce((s, r) => s + Number(r.montant || 0), 0));
    const sumCat = (cat) =>
      Math.round(rows.filter((r) => r.categorie === cat).reduce((s, r) => s + Number(r.montant || 0), 0));

    res.json({
      items: filtered,
      kpis: {
        total_depenses: totalDepenses,
        nb_depenses: filtered.length,
        salaires: sumCat('Salaires'),
        loyer_factures: sumCat('Loyer') + sumCat('Électricité / Eau'),
        courantes: sumCat('Dépenses courantes'),
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post('/depenses', requireAuth, requireRoles('admin'), async (req, res, next) => {
  try {
    const categorie = String(req.body?.categorie || 'Dépenses courantes').trim();
    const libelle = String(req.body?.libelle || '').trim();
    const montant = Math.max(0, Number(req.body?.montant || 0));
    const dateDepense = /^\d{4}-\d{2}-\d{2}$/.test(String(req.body?.date_depense || ''))
      ? String(req.body.date_depense)
      : todayDateStr();
    const description = String(req.body?.description || '').trim();

    if (!libelle || !Number.isFinite(montant) || montant <= 0) {
      return res.status(400).json({ error: 'Libellé et montant positif obligatoires.' });
    }

    const info = await db.run(
      `INSERT INTO depenses (boutique_id, user_id, categorie, libelle, montant, date_depense, description)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      req.boutiqueId,
      req.user.id,
      categorie,
      libelle,
      montant,
      dateDepense,
      description
    );
    res.status(201).json(await db.get('SELECT * FROM depenses WHERE id = ?', info.lastInsertRowid));
  } catch (err) {
    next(err);
  }
});

router.put('/depenses/:id', requireAuth, requireRoles('admin'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const existing = await db.get('SELECT * FROM depenses WHERE id = ? AND boutique_id = ?', id, req.boutiqueId);
    if (!existing) return res.status(404).json({ error: 'Dépense introuvable.' });

    const categorie = String(req.body?.categorie ?? existing.categorie).trim();
    const libelle = String(req.body?.libelle ?? existing.libelle).trim();
    const montant = req.body?.montant !== undefined ? Math.max(0, Number(req.body.montant) || 0) : existing.montant;
    const dateDepense = /^\d{4}-\d{2}-\d{2}$/.test(String(req.body?.date_depense || ''))
      ? String(req.body.date_depense)
      : existing.date_depense;
    const description = String(req.body?.description ?? existing.description).trim();

    await db.run(
      `UPDATE depenses SET categorie = ?, libelle = ?, montant = ?, date_depense = ?, description = ?
       WHERE id = ? AND boutique_id = ?`,
      categorie,
      libelle,
      montant,
      dateDepense,
      description,
      id,
      req.boutiqueId
    );
    res.json(await db.get('SELECT * FROM depenses WHERE id = ?', id));
  } catch (err) {
    next(err);
  }
});

router.delete('/depenses/:id', requireAuth, requireRoles('admin'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const existing = await db.get('SELECT id FROM depenses WHERE id = ? AND boutique_id = ?', id, req.boutiqueId);
    if (!existing) return res.status(404).json({ error: 'Dépense introuvable.' });

    await db.run('DELETE FROM depenses WHERE id = ? AND boutique_id = ?', id, req.boutiqueId);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.get('/depenses/export', requireAuth, requireRoles('admin'), async (req, res, next) => {
  try {
    const [start, end] = dateBounds(req.query.du, req.query.au);
    const rows = await db.all(
      `SELECT d.date_depense, d.categorie, d.libelle, d.montant, d.description, u.nom AS user_nom
       FROM depenses d LEFT JOIN users u ON u.id = d.user_id
       WHERE d.boutique_id = ? AND d.date_depense >= ? AND d.date_depense <= ?
       ORDER BY d.date_depense DESC`,
      req.boutiqueId,
      start.slice(0, 10),
      end.slice(0, 10)
    );

    const data = rows.map((r) => ({
      Date: r.date_depense,
      Catégorie: r.categorie,
      Libellé: r.libelle,
      'Montant (XOF)': Math.round(Number(r.montant || 0)),
      Description: r.description || '',
      Enregistré_par: r.user_nom || '',
    }));

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(data);
    XLSX.utils.book_append_sheet(wb, ws, 'Dépenses');
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="depenses.xlsx"');
    res.send(buf);
  } catch (err) {
    next(err);
  }
});

// List active public boutiques (for login page shortcut, NO AUTH)
router.get('/public/boutiques', async (_req, res, next) => {
  try {
    const rows = await db.all("SELECT id, nom, slug FROM boutiques WHERE statut = 'active' ORDER BY id ASC");
    res.json({ items: rows });
  } catch (err) {
    next(err);
  }
});

// Public catalog (NO AUTH)
router.get('/public/:slug/catalogue', async (req, res, next) => {
  try {
    const slug = String(req.params.slug || '').trim().toLowerCase();
    const boutique = await db.get(
      "SELECT id, nom, slug, description, adresse, telephone, devise FROM boutiques WHERE LOWER(slug) = ? AND statut = 'active'",
      slug
    );
    if (!boutique) return res.status(404).json({ error: 'Boutique publique introuvable.' });

    const produits = (
      await db.all(
        `SELECT p.id, p.nom, p.reference, p.description, p.stock_actuel,
                p.prix_public, p.prix_vente, p.image_1, p.image_2, p.image_principale,
                c.nom AS categorie_nom
         FROM produits p
         LEFT JOIN categories c ON c.id = p.categorie_id
         WHERE p.boutique_id = ? AND p.actif = 1 AND p.visible_public = 1
         ORDER BY p.id DESC`,
        boutique.id
      )
    ).map((p) => ({
      id: p.id,
      nom: p.nom,
      reference: p.reference,
      description: p.description,
      categorie_nom: p.categorie_nom || '',
      prix: p.prix_public && p.prix_public > 0 ? p.prix_public : p.prix_vente,
      en_stock: p.stock_actuel > 0,
      image_1: p.image_1,
      image_2: p.image_2,
      image_principale: p.image_principale || 1,
    }));

    const categories = [...new Set(produits.map((p) => p.categorie_nom).filter(Boolean))];
    res.json({ boutique, categories, produits });
  } catch (err) {
    next(err);
  }
});

export default router;
