import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { UPLOAD_DIR } from './db.js';
import { seedIfEmpty } from './seed.js';
import authRoutes from './routes/auth.js';
import produitsRoutes from './routes/produits.js';
import commerceRoutes from './routes/commerce.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

let initPromise = null;
function ensureInitialized() {
  if (!initPromise) {
    initPromise = seedIfEmpty().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}

const app = express();
const PORT = Number(process.env.PORT || 4000);

app.use(cors());
app.use(express.json({ limit: '4mb' }));

// Ensure DB schema & initial seed on first request (essential for serverless)
app.use('/api', async (_req, _res, next) => {
  try {
    await ensureInitialized();
    next();
  } catch (err) {
    next(err);
  }
});

// Static product uploads
fs.mkdirSync(UPLOAD_DIR, { recursive: true });
app.use('/uploads/products', express.static(UPLOAD_DIR));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

// Mount API routes
app.use('/api/auth', authRoutes);
app.use('/api', authRoutes);
app.use('/api', produitsRoutes);
app.use('/api', commerceRoutes);

// Multer & global error handler
app.use((err, _req, res, _next) => {
  if (err && err.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ error: 'Fichier trop volumineux (limite dépassée).' });
  }
  const msg = err?.message || 'Erreur interne du serveur.';
  console.error('[API Error]', msg);
  res.status(err?.status || 500).json({ error: msg });
});

// Serve built SPA in non-Vercel production (local / Render / VPS)
if (!process.env.VERCEL) {
  const distDir = path.resolve(ROOT_DIR, 'dist');
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  ensureInitialized()
    .then(() => {
      app.listen(PORT, () => {
        console.log(`Serveur MaBoutique AUDITEX démarré sur http://localhost:${PORT}`);
      });
    })
    .catch((err) => {
      console.error('Erreur initialisation serveur:', err);
      process.exit(1);
    });
}

export default app;
