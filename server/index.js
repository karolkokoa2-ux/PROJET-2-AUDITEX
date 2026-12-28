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

// Initialize schema & seed demo data if empty
await seedIfEmpty();

const app = express();
const PORT = Number(process.env.PORT || 4000);

app.use(cors());
app.use(express.json({ limit: '4mb' }));

// Static product uploads
fs.mkdirSync(UPLOAD_DIR, { recursive: true });
app.use('/uploads/products', express.static(UPLOAD_DIR));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

// Mount API routes
app.use('/api/auth', authRoutes);
app.use('/api', authRoutes); // also serves /api/users and /api/boutiques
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

// Serve built SPA in production
const distDir = path.resolve(ROOT_DIR, 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`Serveur MaBoutique AUDITEX démarré sur http://localhost:${PORT}`);
});
