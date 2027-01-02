import pg from 'pg';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

export const DATA_DIR = path.resolve(ROOT_DIR, 'storage', 'data');
export const UPLOAD_DIR = process.env.VERCEL
  ? '/tmp/products'
  : path.resolve(ROOT_DIR, process.env.UPLOAD_DIR || 'storage/products');
export const DB_PATH = process.env.DATABASE_PATH
  ? path.resolve(ROOT_DIR, process.env.DATABASE_PATH)
  : path.resolve(DATA_DIR, 'auditex.db');

fs.mkdirSync(UPLOAD_DIR, { recursive: true });

export const isPostgres = Boolean(process.env.DATABASE_URL);

function toPgSql(sql) {
  let idx = 0;
  return sql.replace(/\?/g, () => `$${++idx}`);
}

let sqliteDb = null;
let pgPool = null;

if (isPostgres) {
  pgPool = new pg.Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.DATABASE_SSL === 'false' ? false : { rejectUnauthorized: false },
    max: process.env.VERCEL ? 1 : 5,
    idleTimeoutMillis: 10000,
    connectionTimeoutMillis: 10000,
  });
} else {
  const { DatabaseSync } = await import('node:sqlite');
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  sqliteDb = new DatabaseSync(DB_PATH);
  sqliteDb.exec('PRAGMA journal_mode = WAL;');
  sqliteDb.exec('PRAGMA foreign_keys = ON;');
  sqliteDb.exec('PRAGMA busy_timeout = 5000;');
}

function wrapSqlite(conn) {
  return {
    async get(sql, ...params) {
      return conn.prepare(sql).get(...params);
    },
    async all(sql, ...params) {
      return conn.prepare(sql).all(...params);
    },
    async run(sql, ...params) {
      const info = conn.prepare(sql).run(...params);
      return {
        lastInsertRowid: info.lastInsertRowid ? Number(info.lastInsertRowid) : 0,
        changes: info.changes ?? 0,
      };
    },
    async exec(sql) {
      conn.exec(sql);
    },
  };
}

function wrapPg(client) {
  return {
    async get(sql, ...params) {
      const res = await client.query(toPgSql(sql), params);
      return res.rows[0];
    },
    async all(sql, ...params) {
      const res = await client.query(toPgSql(sql), params);
      return res.rows;
    },
    async run(sql, ...params) {
      let pgSql = toPgSql(sql).trim();
      const isInsert = /^insert\s+into\s+/i.test(pgSql) && !/\breturning\b/i.test(pgSql);
      if (isInsert) {
        pgSql += ' RETURNING id';
      }
      const res = await client.query(pgSql, params);
      return {
        lastInsertRowid: isInsert && res.rows[0]?.id ? Number(res.rows[0].id) : 0,
        changes: res.rowCount ?? 0,
      };
    },
    async exec(sql) {
      await client.query(sql);
    },
  };
}

export const db = isPostgres ? wrapPg(pgPool) : wrapSqlite(sqliteDb);

export async function withTransaction(fn) {
  if (isPostgres) {
    const client = await pgPool.connect();
    const tx = wrapPg(client);
    try {
      await client.query('BEGIN');
      const result = await fn(tx);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // ignore rollback error
      }
      throw err;
    } finally {
      client.release();
    }
  } else {
    sqliteDb.exec('BEGIN IMMEDIATE;');
    try {
      const result = await fn(db);
      sqliteDb.exec('COMMIT;');
      return result;
    } catch (err) {
      try {
        sqliteDb.exec('ROLLBACK;');
      } catch {
        // ignore rollback error
      }
      throw err;
    }
  }
}

export async function initSchema() {
  const PK = isPostgres ? 'SERIAL PRIMARY KEY' : 'INTEGER PRIMARY KEY AUTOINCREMENT';
  const REAL = isPostgres ? 'DOUBLE PRECISION' : 'REAL';
  const NOW = 'CURRENT_TIMESTAMP';

  await db.exec(`
    CREATE TABLE IF NOT EXISTS boutiques (
      id ${PK},
      nom TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      description TEXT DEFAULT '',
      adresse TEXT DEFAULT '',
      telephone TEXT DEFAULT '',
      devise TEXT NOT NULL DEFAULT 'XOF',
      statut TEXT NOT NULL DEFAULT 'active' CHECK (statut IN ('active', 'inactive')),
      created_at TEXT NOT NULL DEFAULT ${NOW}
    );

    CREATE TABLE IF NOT EXISTS users (
      id ${PK},
      boutique_id INTEGER REFERENCES boutiques(id) ON DELETE SET NULL,
      nom TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      telephone TEXT DEFAULT '',
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('admin', 'gerant', 'caissier')),
      actif INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT ${NOW}
    );

    CREATE TABLE IF NOT EXISTS categories (
      id ${PK},
      boutique_id INTEGER NOT NULL REFERENCES boutiques(id) ON DELETE CASCADE,
      nom TEXT NOT NULL,
      description TEXT DEFAULT '',
      statut TEXT NOT NULL DEFAULT 'actif' CHECK (statut IN ('actif', 'inactif')),
      created_at TEXT NOT NULL DEFAULT ${NOW}
    );

    CREATE TABLE IF NOT EXISTS unites (
      id ${PK},
      boutique_id INTEGER NOT NULL REFERENCES boutiques(id) ON DELETE CASCADE,
      nom TEXT NOT NULL,
      description TEXT DEFAULT '',
      statut TEXT NOT NULL DEFAULT 'actif' CHECK (statut IN ('actif', 'inactif')),
      created_at TEXT NOT NULL DEFAULT ${NOW}
    );

    CREATE TABLE IF NOT EXISTS produits (
      id ${PK},
      boutique_id INTEGER NOT NULL REFERENCES boutiques(id) ON DELETE CASCADE,
      categorie_id INTEGER NOT NULL REFERENCES categories(id),
      unite_id INTEGER NOT NULL REFERENCES unites(id),
      nom TEXT NOT NULL,
      reference TEXT NOT NULL,
      code_barres TEXT DEFAULT '',
      description TEXT DEFAULT '',
      emplacement TEXT DEFAULT '',
      stock_actuel INTEGER NOT NULL DEFAULT 0,
      stock_min INTEGER NOT NULL DEFAULT 0,
      prix_achat ${REAL} NOT NULL DEFAULT 0,
      prix_vente ${REAL} NOT NULL DEFAULT 0,
      prix_public ${REAL},
      visible_public INTEGER NOT NULL DEFAULT 0,
      image_1 TEXT,
      image_2 TEXT,
      image_principale INTEGER NOT NULL DEFAULT 1 CHECK (image_principale IN (1, 2)),
      actif INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT ${NOW},
      UNIQUE (boutique_id, reference)
    );

    CREATE TABLE IF NOT EXISTS mouvements_stock (
      id ${PK},
      boutique_id INTEGER NOT NULL REFERENCES boutiques(id) ON DELETE CASCADE,
      produit_id INTEGER NOT NULL REFERENCES produits(id) ON DELETE CASCADE,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      type TEXT NOT NULL CHECK (type IN ('entree', 'sortie', 'vente', 'ajustement')),
      quantite INTEGER NOT NULL,
      motif TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT ${NOW}
    );

    CREATE TABLE IF NOT EXISTS clients (
      id ${PK},
      boutique_id INTEGER NOT NULL REFERENCES boutiques(id) ON DELETE CASCADE,
      nom TEXT NOT NULL,
      telephone TEXT DEFAULT '',
      adresse TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT ${NOW}
    );

    CREATE TABLE IF NOT EXISTS caisses (
      id ${PK},
      boutique_id INTEGER NOT NULL REFERENCES boutiques(id) ON DELETE CASCADE,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      nom TEXT NOT NULL,
      solde_initial ${REAL} NOT NULL DEFAULT 0,
      solde_final ${REAL},
      description TEXT DEFAULT '',
      statut TEXT NOT NULL DEFAULT 'ouverte' CHECK (statut IN ('ouverte', 'cloturee')),
      ouverte_at TEXT NOT NULL DEFAULT ${NOW},
      cloturee_at TEXT
    );

    CREATE TABLE IF NOT EXISTS ventes (
      id ${PK},
      boutique_id INTEGER NOT NULL REFERENCES boutiques(id) ON DELETE CASCADE,
      client_id INTEGER REFERENCES clients(id) ON DELETE SET NULL,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      caisse_id INTEGER REFERENCES caisses(id) ON DELETE SET NULL,
      reference TEXT NOT NULL UNIQUE,
      total_brut ${REAL} NOT NULL DEFAULT 0,
      total_remise ${REAL} NOT NULL DEFAULT 0,
      total_net ${REAL} NOT NULL DEFAULT 0,
      montant_encaisse ${REAL} NOT NULL DEFAULT 0,
      statut TEXT NOT NULL DEFAULT 'non_encaissee' CHECK (statut IN ('non_encaissee', 'partielle', 'encaissee')),
      created_at TEXT NOT NULL DEFAULT ${NOW}
    );

    CREATE TABLE IF NOT EXISTS vente_items (
      id ${PK},
      vente_id INTEGER NOT NULL REFERENCES ventes(id) ON DELETE CASCADE,
      produit_id INTEGER NOT NULL REFERENCES produits(id),
      quantite INTEGER NOT NULL,
      prix_unitaire ${REAL} NOT NULL,
      prix_achat_snapshot ${REAL} NOT NULL DEFAULT 0,
      remise ${REAL} NOT NULL DEFAULT 0,
      sous_total ${REAL} NOT NULL
    );

    CREATE TABLE IF NOT EXISTS paiements (
      id ${PK},
      vente_id INTEGER NOT NULL REFERENCES ventes(id) ON DELETE CASCADE,
      caisse_id INTEGER REFERENCES caisses(id) ON DELETE SET NULL,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      montant ${REAL} NOT NULL,
      mode TEXT NOT NULL DEFAULT 'especes' CHECK (mode IN ('especes', 'mobile_money', 'carte', 'virement')),
      created_at TEXT NOT NULL DEFAULT ${NOW}
    );

    CREATE TABLE IF NOT EXISTS depenses (
      id ${PK},
      boutique_id INTEGER NOT NULL REFERENCES boutiques(id) ON DELETE CASCADE,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      categorie TEXT NOT NULL,
      libelle TEXT NOT NULL,
      montant ${REAL} NOT NULL DEFAULT 0,
      date_depense TEXT NOT NULL,
      description TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT ${NOW}
    );

    CREATE INDEX IF NOT EXISTS idx_produits_boutique_ref ON produits (boutique_id, reference);
    CREATE INDEX IF NOT EXISTS idx_produits_boutique_barcode ON produits (boutique_id, code_barres);
    CREATE INDEX IF NOT EXISTS idx_ventes_boutique_created ON ventes (boutique_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_mouvements_boutique_prod ON mouvements_stock (boutique_id, produit_id);
    CREATE INDEX IF NOT EXISTS idx_paiements_caisse ON paiements (caisse_id);
    CREATE INDEX IF NOT EXISTS idx_paiements_vente ON paiements (vente_id);
    CREATE INDEX IF NOT EXISTS idx_depenses_boutique_date ON depenses (boutique_id, date_depense);
  `);
}

export async function generateProductRef(boutiqueId, tx = db) {
  const rows = await tx.all('SELECT reference FROM produits WHERE boutique_id = ?', boutiqueId);
  let maxNum = 0;
  for (const row of rows) {
    const match = /^PROD-(\d+)-/i.exec(row.reference || '');
    if (match) {
      const n = Number.parseInt(match[1], 10);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  const next = String(maxNum + 1).padStart(3, '0');
  return `PROD-${next}-${boutiqueId}`;
}

export function generateSaleRef() {
  const d = new Date();
  const pad = (n, len = 2) => String(n).padStart(len, '0');
  const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
  const rand = Math.random().toString(16).slice(2, 6).toUpperCase();
  return `V-${stamp}-${rand}`;
}

export function formatCaisseName(dateObj = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `Caisse-${pad(dateObj.getDate())}/${pad(dateObj.getMonth() + 1)}/${dateObj.getFullYear()}`;
}
