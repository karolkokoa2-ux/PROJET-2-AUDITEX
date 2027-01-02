import jwt from 'jsonwebtoken';
import { db } from './db.js';

export const JWT_SECRET = process.env.JWT_SECRET || 'auditex-dev-secret-change-in-prod-2026';

export function signToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      role: user.role,
      boutique_id: user.boutique_id,
      email: user.email,
    },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}

export async function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) {
    return res.status(401).json({ error: 'Authentification requise.' });
  }
  let payload;
  try {
    payload = jwt.verify(token, JWT_SECRET);
  } catch {
    return res.status(401).json({ error: 'Session expirée. Veuillez vous reconnecter.' });
  }

  try {
    const user = await db.get(
      'SELECT id, boutique_id, nom, email, telephone, role, actif FROM users WHERE id = ?',
      payload.sub
    );
    if (!user || !user.actif) {
      return res.status(401).json({ error: 'Compte invalide ou suspendu.' });
    }
    req.user = user;

    // Multi-boutique context resolution:
    // Admin may switch active boutique via X-Boutique-Id header; other roles are strictly locked.
    let activeBoutiqueId = user.boutique_id;
    if (user.role === 'admin' && req.headers['x-boutique-id']) {
      const requested = Number.parseInt(String(req.headers['x-boutique-id']), 10);
      if (Number.isFinite(requested) && requested > 0) {
        const b = await db.get('SELECT id FROM boutiques WHERE id = ?', requested);
        if (b) activeBoutiqueId = b.id;
      }
    }
    if (!activeBoutiqueId) {
      const first = await db.get('SELECT id FROM boutiques ORDER BY id ASC LIMIT 1');
      activeBoutiqueId = first ? first.id : null;
    }
    req.boutiqueId = activeBoutiqueId;
    next();
  } catch (err) {
    next(err);
  }
}

export function requireRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Accès non autorisé pour votre rôle.' });
    }
    next();
  };
}

export function formatProductRow(row, role) {
  let statut = 'disponible';
  if (row.stock_actuel <= 0) {
    statut = 'rupture';
  } else if (row.stock_actuel <= row.stock_min) {
    statut = 'stock_faible';
  }

  const base = {
    id: row.id,
    boutique_id: row.boutique_id,
    categorie_id: row.categorie_id,
    categorie_nom: row.categorie_nom || '',
    unite_id: row.unite_id,
    unite_nom: row.unite_nom || '',
    nom: row.nom,
    reference: row.reference,
    code_barres: row.code_barres || '',
    description: row.description || '',
    emplacement: row.emplacement || '',
    stock_actuel: row.stock_actuel,
    stock_min: row.stock_min,
    prix_vente: row.prix_vente,
    prix_public: row.prix_public,
    visible_public: Boolean(row.visible_public),
    image_1: row.image_1,
    image_2: row.image_2,
    image_principale: row.image_principale || 1,
    actif: Boolean(row.actif),
    statut,
    created_at: row.created_at,
  };

  // Protect purchase prices from non-admin roles
  if (role === 'admin') {
    base.prix_achat = row.prix_achat;
  }
  return base;
}

export function todayDateStr() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
