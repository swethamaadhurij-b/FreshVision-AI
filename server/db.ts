import crypto from 'node:crypto';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { AuthUser, InspectionRecord } from '../src/types.ts';

const DB_PATH = path.resolve(process.cwd(), 'database.db');
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

const db = new DatabaseSync(DB_PATH);

// Enable WAL mode and foreign key constraints for safe relational persistence
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    password_salt TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS inspections (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    file_name TEXT NOT NULL,
    thumbnail_data TEXT NOT NULL,
    source TEXT NOT NULL,
    is_produce INTEGER NOT NULL,
    produce_type TEXT NOT NULL,
    category TEXT NOT NULL,
    prediction TEXT NOT NULL,
    confidence REAL NOT NULL,
    freshness_score REAL NOT NULL,
    low_confidence_warning INTEGER NOT NULL,
    summary TEXT NOT NULL,
    quality_cues_json TEXT NOT NULL,
    estimated_shelf_life TEXT NOT NULL,
    storage_recommendations_json TEXT NOT NULL,
    safety_advice TEXT NOT NULL,
    attention_regions_json TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_inspections_user_created
    ON inspections (user_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_sessions_expires
    ON sessions (expires_at);
`);

function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function hashPassword(password: string, saltHex?: string): { hash: string; salt: string } {
  const salt = saltHex ? Buffer.from(saltHex, 'hex') : crypto.randomBytes(16);
  const derived = crypto.scryptSync(password, salt, 64);
  return { hash: derived.toString('hex'), salt: salt.toString('hex') };
}

function verifyPassword(password: string, storedHash: string, storedSalt: string): boolean {
  const { hash } = hashPassword(password, storedSalt);
  const a = Buffer.from(hash, 'hex');
  const b = Buffer.from(storedHash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

interface UserRow {
  id: string;
  name: string;
  email: string;
  password_hash: string;
  password_salt: string;
  created_at: string;
}

interface InspectionRow {
  id: string;
  user_id: string;
  file_name: string;
  thumbnail_data: string;
  source: string;
  is_produce: number;
  produce_type: string;
  category: string;
  prediction: string;
  confidence: number;
  freshness_score: number;
  low_confidence_warning: number;
  summary: string;
  quality_cues_json: string;
  estimated_shelf_life: string;
  storage_recommendations_json: string;
  safety_advice: string;
  attention_regions_json: string;
  created_at: string;
}

function rowToInspection(row: InspectionRow): InspectionRecord {
  return {
    id: row.id,
    userId: row.user_id,
    fileName: row.file_name,
    thumbnailData: row.thumbnail_data,
    source: row.source === 'sample' || row.source === 'batch' ? row.source : 'upload',
    isProduce: row.is_produce === 1,
    produceType: row.produce_type,
    category: row.category === 'Fruit' || row.category === 'Vegetable' ? row.category : 'Unknown',
    prediction:
      row.prediction === 'Fresh' || row.prediction === 'Rotten' ? row.prediction : 'Unknown',
    confidence: Number(row.confidence),
    freshnessScore: Number(row.freshness_score),
    lowConfidenceWarning: row.low_confidence_warning === 1,
    summary: row.summary,
    qualityCues: JSON.parse(row.quality_cues_json || '[]'),
    estimatedShelfLife: row.estimated_shelf_life,
    storageRecommendations: JSON.parse(row.storage_recommendations_json || '[]'),
    safetyAdvice: row.safety_advice,
    attentionRegions: JSON.parse(row.attention_regions_json || '[]'),
    createdAt: row.created_at,
    syncedToDb: true,
  };
}

export function createUser(name: string, email: string, password: string): AuthUser {
  const id = crypto.randomUUID();
  const normalizedEmail = email.trim().toLowerCase();
  const cleanName = name.trim().slice(0, 80);
  const { hash, salt } = hashPassword(password);
  const createdAt = new Date().toISOString();

  db.prepare(
    `INSERT INTO users (id, name, email, password_hash, password_salt, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(id, cleanName, normalizedEmail, hash, salt, createdAt);

  return { id, name: cleanName, email: normalizedEmail, createdAt };
}

export function findUserByEmail(email: string): UserRow | undefined {
  return db
    .prepare(`SELECT * FROM users WHERE email = ? LIMIT 1`)
    .get(email.trim().toLowerCase()) as UserRow | undefined;
}

export function authenticateUser(email: string, password: string): AuthUser | null {
  const user = findUserByEmail(email);
  if (!user) return null;
  if (!verifyPassword(password, user.password_hash, user.password_salt)) return null;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    createdAt: user.created_at,
  };
}

export function createSession(userId: string): string {
  // Clean up expired sessions occasionally
  db.prepare(`DELETE FROM sessions WHERE expires_at < ?`).run(Date.now());
  const rawToken = crypto.randomBytes(32).toString('base64url');
  const tokenHash = hashToken(rawToken);
  const expiresAt = Date.now() + SESSION_TTL_MS;
  db.prepare(
    `INSERT INTO sessions (token_hash, user_id, expires_at, created_at)
     VALUES (?, ?, ?, ?)`
  ).run(tokenHash, userId, expiresAt, new Date().toISOString());
  return rawToken;
}

export function getUserBySessionToken(rawToken: string): AuthUser | null {
  if (!rawToken || rawToken.length < 16) return null;
  const tokenHash = hashToken(rawToken);
  const row = db
    .prepare(
      `SELECT u.id, u.name, u.email, u.created_at, s.expires_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ?
       LIMIT 1`
    )
    .get(tokenHash) as
    | { id: string; name: string; email: string; created_at: string; expires_at: number }
    | undefined;

  if (!row) return null;
  if (row.expires_at < Date.now()) {
    db.prepare(`DELETE FROM sessions WHERE token_hash = ?`).run(tokenHash);
    return null;
  }
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    createdAt: row.created_at,
  };
}

export function deleteSession(rawToken: string): void {
  if (!rawToken) return;
  db.prepare(`DELETE FROM sessions WHERE token_hash = ?`).run(hashToken(rawToken));
}

export function insertInspection(record: InspectionRecord, userId: string): InspectionRecord {
  const id = record.id || crypto.randomUUID();
  const createdAt = record.createdAt || new Date().toISOString();
  const safeName = path.basename(record.fileName || 'produce_image.jpg').slice(0, 140);
  const safeThumb =
    typeof record.thumbnailData === 'string' &&
    (record.thumbnailData.startsWith('data:image/') ||
      record.thumbnailData.startsWith('/src/assets/images/'))
      ? record.thumbnailData.slice(0, 120_000)
      : '';

  db.prepare(
    `INSERT OR REPLACE INTO inspections (
      id, user_id, file_name, thumbnail_data, source, is_produce,
      produce_type, category, prediction, confidence, freshness_score,
      low_confidence_warning, summary, quality_cues_json,
      estimated_shelf_life, storage_recommendations_json,
      safety_advice, attention_regions_json, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    userId,
    safeName,
    safeThumb,
    record.source,
    record.isProduce ? 1 : 0,
    String(record.produceType).slice(0, 80),
    record.category,
    record.prediction,
    Number(record.confidence),
    Number(record.freshnessScore),
    record.lowConfidenceWarning ? 1 : 0,
    String(record.summary).slice(0, 600),
    JSON.stringify(record.qualityCues ?? []),
    String(record.estimatedShelfLife).slice(0, 120),
    JSON.stringify(record.storageRecommendations ?? []),
    String(record.safetyAdvice).slice(0, 300),
    JSON.stringify(record.attentionRegions ?? []),
    createdAt
  );

  return {
    ...record,
    id,
    userId,
    fileName: safeName,
    thumbnailData: safeThumb,
    createdAt,
    syncedToDb: true,
  };
}

export function listInspections(
  userId: string,
  search?: string,
  status?: string
): InspectionRecord[] {
  const params: Array<string> = [userId];
  let sql = `SELECT * FROM inspections WHERE user_id = ?`;

  if (status && ['Fresh', 'Rotten', 'Unknown'].includes(status)) {
    sql += ` AND prediction = ?`;
    params.push(status);
  }

  if (search && search.trim().length > 0) {
    const like = `%${search.trim().toLowerCase()}%`;
    sql += ` AND (LOWER(produce_type) LIKE ? OR LOWER(file_name) LIKE ? OR LOWER(summary) LIKE ?)`;
    params.push(like, like, like);
  }

  sql += ` ORDER BY created_at DESC LIMIT 500`;

  const rows = db.prepare(sql).all(...params) as unknown as InspectionRow[];
  return rows.map(rowToInspection);
}

export function deleteInspection(id: string, userId: string): boolean {
  const res = db
    .prepare(`DELETE FROM inspections WHERE id = ? AND user_id = ?`)
    .run(id, userId);
  return Number(res.changes) > 0;
}

export function clearUserInspections(userId: string): number {
  const res = db.prepare(`DELETE FROM inspections WHERE user_id = ?`).run(userId);
  return Number(res.changes);
}
