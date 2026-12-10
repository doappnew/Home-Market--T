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
import { mountTestReceive } from './test-receive/index.js';

for (const k of ['JWT_SECRET', 'SUPABASE_URL']) {
  if (!process.env[k]) { console.error(`Variable manquante : ${k}`); process.exit(1); }
}
// Les clés secrètes peuvent être ajoutées après le premier déploiement (l'URL sert à enregistrer l'app chez Pi).
const missing = ['PI_API_KEY', 'SUPABASE_SERVICE_KEY'].filter((k) => !process.env[k]);
if (missing.length) console.warn(`Configuration incomplète, API désactivée. Variables manquantes : ${missing.join(', ')}`);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.set('trust proxy', 1);
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", 'https://sdk.minepi.com', 'https://*.minepi.com'],
      connectSrc: ["'self'", 'https://*.minepi.com', 'https://*.pi.network', 'wss://*.minepi.com'],
      imgSrc: ["'self'", 'data:', 'https:'],
      styleSrc: ["'self'", "'unsafe-inline'"],
      frameSrc: ["'self'", 'https://*.minepi.com', 'https://*.pi.network', 'https://*.pinet.com'],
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

app.get('/api/health', (_req, res) => res.json({ ok: true, configured: missing.length === 0 }));
app.use('/api', (_req, res, next) =>
  missing.length ? res.status(503).json({ error: 'configuration_incomplete' }) : next()
);
mountTestReceive(app);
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
