import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';
import rateLimit from 'express-rate-limit';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { config } from './lib.js';
import shop from './routes-shop.js';
import adminRoutes from './routes-admin.js';

for (const k of ['PI_API_KEY', 'JWT_SECRET', 'SUPABASE_URL', 'SUPABASE_SERVICE_KEY']) {
  if (!process.env[k]) { console.error(`Variable manquante : ${k}`); process.exit(1); }
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.set('trust proxy', 1);
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", 'https://sdk.minepi.com'],
      connectSrc: ["'self'", 'https://api.minepi.com', 'https://sdk.minepi.com'],
      imgSrc: ["'self'", 'data:', 'https:'],
      styleSrc: ["'self'", "'unsafe-inline'"],
      frameSrc: ['https://sdk.minepi.com', 'https://app-cdn.minepi.com'],
      frameAncestors: ['*']
    }
  },
  crossOriginEmbedderPolicy: false,
  frameguard: false
}));
app.use(compression());
app.use(cors());
app.use(express.json({ limit: '100kb' }));
app.use('/api', rateLimit({ windowMs: 60_000, limit: 200 }));
app.use('/api/auth', rateLimit({ windowMs: 60_000, limit: 20 }));

app.get('/api/health', (_req, res) => res.json({ ok: true }));
app.use('/api', shop);
app.use('/api', adminRoutes);

// /validation-key.txt (vérification de domaine Pi) servi depuis server/public
app.use(express.static(path.join(__dirname, 'public'), { dotfiles: 'ignore' }));

const dist = path.join(__dirname, '..', 'client', 'dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

app.use((err, _req, res, _next) => {
  console.error('erreur:', err.message);
  res.status(500).json({ error: 'erreur_serveur' });
});

app.listen(config.port, () => console.log(`Home Market sur le port ${config.port}`));
