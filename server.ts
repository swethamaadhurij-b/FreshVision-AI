import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import {
  authenticateUser,
  clearUserInspections,
  createSession,
  createUser,
  deleteInspection,
  deleteSession,
  findUserByEmail,
  getUserBySessionToken,
  insertInspection,
  listInspections,
} from './server/db.ts';
import { analyzeProduceImage } from './server/gemini.ts';
import type { AuthUser, InspectionRecord } from './src/types.ts';

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_BASE64_LENGTH = 12 * 1024 * 1024; // ~9 MB raw image max

interface AuthedRequest extends Request {
  user?: AuthUser;
  sessionToken?: string;
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token.length > 0 ? token : null;
}

function attachOptionalUser(req: AuthedRequest, _res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (token) {
    const user = getUserBySessionToken(token);
    if (user) {
      req.user = user;
      req.sessionToken = token;
    }
  }
  next();
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  const user = getUserBySessionToken(token);
  if (!user) {
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    return;
  }
  req.user = user;
  req.sessionToken = token;
  next();
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 160;
}

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use(express.json({ limit: '16mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'FreshVision AI' });
  });

  // --- Auth Endpoints (SQLite + scrypt + hashed session tokens) ---
  app.post('/api/auth/register', (req, res) => {
    try {
      const name = String(req.body?.name ?? '').trim();
      const email = String(req.body?.email ?? '').trim().toLowerCase();
      const password = String(req.body?.password ?? '');

      if (name.length < 2 || name.length > 80) {
        res.status(400).json({ error: 'Please enter a name between 2 and 80 characters.' });
        return;
      }
      if (!isValidEmail(email)) {
        res.status(400).json({ error: 'Please enter a valid email address.' });
        return;
      }
      if (password.length < 8 || password.length > 128) {
        res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
        return;
      }
      if (findUserByEmail(email)) {
        res.status(409).json({ error: 'An account with this email already exists.' });
        return;
      }

      const user = createUser(name, email, password);
      const token = createSession(user.id);
      res.status(201).json({ user, token });
    } catch (err) {
      console.error('Register error:', err);
      res.status(500).json({ error: 'Could not create account. Please try again.' });
    }
  });

  app.post('/api/auth/login', (req, res) => {
    try {
      const email = String(req.body?.email ?? '').trim().toLowerCase();
      const password = String(req.body?.password ?? '');

      if (!email || !password) {
        res.status(400).json({ error: 'Email and password are required.' });
        return;
      }

      const user = authenticateUser(email, password);
      if (!user) {
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
      }

      const token = createSession(user.id);
      res.json({ user, token });
    } catch (err) {
      console.error('Login error:', err);
      res.status(500).json({ error: 'Sign in failed. Please try again.' });
    }
  });

  app.post('/api/auth/logout', (req: AuthedRequest, res) => {
    const token = extractBearerToken(req);
    if (token) deleteSession(token);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    res.json({ user: req.user });
  });

  // --- Freshness Analysis Endpoint (server-side Gemini Vision) ---
  app.post('/api/analyze', attachOptionalUser, async (req: AuthedRequest, res) => {
    try {
      const rawBase64 = String(req.body?.imageBase64 ?? '').trim();
      const mimeType = String(req.body?.mimeType ?? 'image/jpeg').trim().toLowerCase();
      const fileName = path
        .basename(String(req.body?.fileName ?? 'produce_image.jpg'))
        .replace(/[^\w.\- ]+/g, '_')
        .slice(0, 120);
      const source =
        req.body?.source === 'sample' || req.body?.source === 'batch' ? req.body.source : 'upload';
      const thumbnailData =
        typeof req.body?.thumbnailData === 'string' &&
        (req.body.thumbnailData.startsWith('data:image/') ||
          req.body.thumbnailData.startsWith('/src/assets/images/'))
          ? req.body.thumbnailData.slice(0, 120_000)
          : '';

      if (!ALLOWED_IMAGE_MIMES.has(mimeType)) {
        res
          .status(400)
          .json({ error: 'Unsupported file format. Please upload a JPG, JPEG, PNG, or WebP image.' });
        return;
      }

      // Strip data URL prefix if client sent one
      const cleanBase64 = rawBase64.includes(',') ? rawBase64.split(',')[1] : rawBase64;
      if (!cleanBase64 || cleanBase64.length < 100) {
        res.status(400).json({ error: 'Invalid or empty image payload.' });
        return;
      }
      if (cleanBase64.length > MAX_BASE64_LENGTH) {
        res.status(413).json({ error: 'Image is too large. Please upload a photo under 8 MB.' });
        return;
      }

      const analysis = await analyzeProduceImage(cleanBase64, mimeType);

      const record: InspectionRecord = {
        ...analysis,
        id: crypto.randomUUID(),
        userId: req.user?.id ?? null,
        fileName: fileName || 'produce_image.jpg',
        thumbnailData,
        source,
        createdAt: new Date().toISOString(),
        syncedToDb: false,
      };

      const saved = req.user ? insertInspection(record, req.user.id) : record;
      res.json({ record: saved });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Vision analysis failed.';
      console.error('Analyze error:', message);
      if (message.includes('API_KEY') || message.includes('PERMISSION_DENIED') || message.includes('403')) {
        res.status(503).json({
          error: 'Vision service credentials are missing or invalid. Check Settings > Secrets.',
        });
        return;
      }
      if (message.includes('429') || message.includes('RESOURCE_EXHAUSTED')) {
        res.status(429).json({
          error: 'Rate limit reached. Please wait a moment and try inspecting again.',
        });
        return;
      }
      res.status(500).json({ error: message });
    }
  });

  // --- Inspection History Endpoints (SQLite, user-scoped) ---
  app.get('/api/inspections', requireAuth, (req: AuthedRequest, res) => {
    try {
      const search = typeof req.query.search === 'string' ? req.query.search : undefined;
      const status = typeof req.query.status === 'string' ? req.query.status : undefined;
      const records = listInspections(req.user!.id, search, status);
      res.json({ records });
    } catch (err) {
      console.error('List inspections error:', err);
      res.status(500).json({ error: 'Failed to load inspection history.' });
    }
  });

  app.post('/api/inspections/sync', requireAuth, (req: AuthedRequest, res) => {
    try {
      const items = Array.isArray(req.body?.records) ? req.body.records.slice(0, 50) : [];
      const synced: InspectionRecord[] = [];
      for (const item of items) {
        if (!item || typeof item !== 'object') continue;
        synced.push(insertInspection(item as InspectionRecord, req.user!.id));
      }
      res.json({ syncedCount: synced.length, records: listInspections(req.user!.id) });
    } catch (err) {
      console.error('Sync inspections error:', err);
      res.status(500).json({ error: 'Failed to sync session inspections.' });
    }
  });

  app.delete('/api/inspections/:id', requireAuth, (req: AuthedRequest, res) => {
    try {
      const id = String(req.params.id ?? '').trim();
      if (!id) {
        res.status(400).json({ error: 'Inspection ID is required.' });
        return;
      }
      const deleted = deleteInspection(id, req.user!.id);
      if (!deleted) {
        res.status(404).json({ error: 'Inspection record not found.' });
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      console.error('Delete inspection error:', err);
      res.status(500).json({ error: 'Failed to delete inspection record.' });
    }
  });

  app.delete('/api/inspections', requireAuth, (req: AuthedRequest, res) => {
    try {
      const deletedCount = clearUserInspections(req.user!.id);
      res.json({ ok: true, deletedCount });
    } catch (err) {
      console.error('Clear inspections error:', err);
      res.status(500).json({ error: 'Failed to clear inspection history.' });
    }
  });

  // --- Vite middleware in dev / static dist in production ---
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Production build not found. Run npm run build.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FreshVision AI server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start FreshVision AI server:', err);
  process.exit(1);
});
