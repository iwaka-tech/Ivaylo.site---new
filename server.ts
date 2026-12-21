/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/

import express from 'express';
import { createServer as createViteServer } from 'vite';
import { WebSocketServer, WebSocket } from 'ws';
import { v4 as uuidv4 } from 'uuid';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { createClient } from '@libsql/client';
import multer from 'multer';
import cookieParser from 'cookie-parser';
import compression from 'compression';
import bcrypt from 'bcryptjs';
import { v2 as cloudinary } from 'cloudinary';
import streamifier from 'streamifier';
import crypto from 'crypto';

const PORT = Number(process.env.PORT) || 3000;

// Cloudinary configuration
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET
});

// Multer setup for memory storage (we upload to Cloudinary from memory)
const upload = multer({ storage: multer.memoryStorage() });

// Database setup
const db = createClient({
  url: process.env.TURSO_DATABASE_URL || 'file:database.sqlite',
  authToken: process.env.TURSO_AUTH_TOKEN,
});

// Types
type Vector3 = { x: number; y: number; z: number };

interface Player {
  id: string;
  color: string;
  position: Vector3 | null;
  lastUpdate: number;
}

interface ForceField {
  id: string;
  position: Vector3;
  type: 'attractor' | 'repulsor';
  ownerId: string;
  createdAt: number;
  color: string;
}

// State
const players = new Map<string, Player>();
const forceFields = new Map<string, ForceField>();
const clients = new Map<string, WebSocket>();

// Colors for players
const COLORS = [
  '#FF3366', '#33CCFF', '#FF9933', '#33FF99', 
  '#CC33FF', '#FFFF33', '#FF3333', '#3333FF'
];

function broadcast(data: any, excludeId?: string) {
  const message = JSON.stringify(data);
  for (const [id, ws] of clients.entries()) {
    if (id !== excludeId && ws.readyState === WebSocket.OPEN) {
      ws.send(message);
    }
  }
}

const app = express();
const server = http.createServer(app);

export default app;

async function initDb() {
  await db.executeMultiple(`
    CREATE TABLE IF NOT EXISTS articles (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      category TEXT NOT NULL,
      tag TEXT,
      media_url TEXT,
      media_type TEXT,
      likes INTEGER DEFAULT 0,
      dislikes INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS comments (
      id TEXT PRIMARY KEY,
      article_id TEXT NOT NULL,
      parent_id TEXT,
      name TEXT,
      instagram TEXT,
      content TEXT NOT NULL,
      likes INTEGER DEFAULT 0,
      dislikes INTEGER DEFAULT 0,
      author_token TEXT,
      is_admin INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (article_id) REFERENCES articles(id) ON DELETE CASCADE
    );
  `);

  try {
    await db.execute('SELECT is_admin FROM comments LIMIT 1');
  } catch (e) {
    console.log('Adding is_admin column to comments table...');
    await db.execute('ALTER TABLE comments ADD COLUMN is_admin INTEGER DEFAULT 0');
  }

  try {
    await db.execute('SELECT tag FROM articles LIMIT 1');
  } catch (e) {
    console.log('Adding tag column to articles table...');
    await db.execute('ALTER TABLE articles ADD COLUMN tag TEXT');
  }

  try {
    await db.execute('SELECT likes FROM articles LIMIT 1');
  } catch (e) {
    console.log('Adding likes/dislikes columns to articles table...');
    await db.execute('ALTER TABLE articles ADD COLUMN likes INTEGER DEFAULT 0');
    await db.execute('ALTER TABLE articles ADD COLUMN dislikes INTEGER DEFAULT 0');
  }

  try {
    await db.execute('SELECT likes FROM comments LIMIT 1');
  } catch (e) {
    console.log('Adding likes/dislikes columns to comments table...');
    await db.execute('ALTER TABLE comments ADD COLUMN likes INTEGER DEFAULT 0');
    await db.execute('ALTER TABLE comments ADD COLUMN dislikes INTEGER DEFAULT 0');
  }

  try {
    await db.execute('SELECT author_token FROM comments LIMIT 1');
  } catch (e) {
    console.log('Adding author_token column to comments table...');
    await db.execute('ALTER TABLE comments ADD COLUMN author_token TEXT');
  }

  await db.execute(`
    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      expires_at INTEGER NOT NULL
    )
  `);

  // One row per visitor and target, so a visitor can't vote twice
  await db.execute(`
    CREATE TABLE IF NOT EXISTS votes (
      target_id TEXT NOT NULL,
      voter TEXT NOT NULL,
      type TEXT NOT NULL,
      PRIMARY KEY (target_id, voter)
    )
  `);

  const existingUser = await db.execute({ sql: 'SELECT * FROM settings WHERE key = ?', args: ['admin_user'] });
  if (existingUser.rows.length === 0) {
    // First run only: credentials come from env, never from source code.
    const initialUser = process.env.ADMIN_USER || 'admin';
    const generated = !process.env.ADMIN_PASSWORD;
    const initialPass = process.env.ADMIN_PASSWORD || crypto.randomBytes(12).toString('base64url');
    const hashedPass = bcrypt.hashSync(initialPass, 10);
    if (generated) {
      console.log(`[setup] Създаден е админ "${initialUser}" с временна парола: ${initialPass} — смени я от админ панела.`);
    }
    await db.execute({ sql: 'INSERT INTO settings (key, value) VALUES (?, ?)', args: ['admin_user', initialUser] });
    await db.execute({ sql: 'INSERT INTO settings (key, value) VALUES (?, ?)', args: ['admin_pass', hashedPass] });
  }
}

// ---- Security helpers ----
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const isProd = process.env.NODE_ENV === 'production';
const cookieOpts = (maxAge: number) => ({ httpOnly: true, maxAge, sameSite: 'lax' as const, secure: isProd });

async function createSession(): Promise<string> {
  const token = crypto.randomBytes(32).toString('hex');
  await db.execute({ sql: 'INSERT INTO sessions (token, expires_at) VALUES (?, ?)', args: [token, Date.now() + SESSION_TTL_MS] });
  await db.execute({ sql: 'DELETE FROM sessions WHERE expires_at < ?', args: [Date.now()] });
  return token;
}

async function isAdminRequest(req: express.Request): Promise<boolean> {
  const token = req.cookies?.admin_token;
  if (typeof token !== 'string' || token.length !== 64) return false;
  try {
    const r = await db.execute({ sql: 'SELECT expires_at FROM sessions WHERE token = ?', args: [token] });
    return r.rows.length > 0 && Number(r.rows[0].expires_at) > Date.now();
  } catch {
    return false;
  }
}

// Simple in-memory fixed-window rate limiter (per IP + bucket)
// On Render every request passes through Cloudflare, so req.ip can be a proxy address
// shared by many visitors; Cloudflare puts the real one in cf-connecting-ip.
const clientIp = (req: express.Request) =>
  (process.env.RENDER && req.get('cf-connecting-ip')) || req.ip;
const rateBuckets = new Map<string, { count: number; reset: number }>();
const rateLimit = (name: string, max: number, windowMs: number) =>
  (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const key = `${name}:${clientIp(req)}`;
    const now = Date.now();
    const b = rateBuckets.get(key);
    if (!b || b.reset < now) {
      rateBuckets.set(key, { count: 1, reset: now + windowMs });
      return next();
    }
    if (++b.count > max) {
      res.setHeader('Retry-After', Math.ceil((b.reset - now) / 1000));
      return res.status(429).json({ error: 'Твърде много заявки. Опитай пак след малко.' });
    }
    next();
  };
setInterval(() => {
  const now = Date.now();
  for (const [k, b] of rateBuckets) if (b.reset < now) rateBuckets.delete(k);
}, 60_000).unref();

const isFiniteVec = (v: any): v is Vector3 =>
  v && typeof v === 'object' && [v.x, v.y, v.z].every((n) => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) < 1e4);

const stripToken = ({ author_token, ...rest }: any) => rest;

// Helper to upload buffer to Cloudinary
const uploadToCloudinary = (buffer: Buffer, resourceType: 'image' | 'video' | 'raw' | 'auto' = 'auto'): Promise<any> => {
  return new Promise((resolve, reject) => {
    const cld_upload_stream = cloudinary.uploader.upload_stream(
      { resource_type: resourceType, folder: 'ivaylo_blog' },
      (error, result) => {
        if (error) reject(error);
        else resolve(result);
      }
    );
    streamifier.createReadStream(buffer).pipe(cld_upload_stream);
  });
};

async function startServer() {
  await initDb();

  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(compression());
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    next();
  });
  
  // WebSocket Server
  const wss = new WebSocketServer({ server, maxPayload: 4 * 1024 });

  wss.on('connection', (ws) => {
    const id = uuidv4();
    const color = COLORS[Math.floor(Math.random() * COLORS.length)];
    
    const player: Player = {
      id,
      color,
      position: null,
      lastUpdate: Date.now()
    };
    
    players.set(id, player);
    clients.set(id, ws);

    ws.send(JSON.stringify({
      type: 'init',
      id,
      color,
      players: Array.from(players.values()),
      forceFields: Array.from(forceFields.values())
    }));

    broadcast({
      type: 'player_joined',
      player
    }, id);

    let lastForceAt = 0;
    ws.on('error', (err) => console.error('WebSocket error', err.message));
    ws.on('message', (message) => {
      try {
        const data = JSON.parse(message.toString());
        if (!data || typeof data !== 'object') return;

        if (data.type === 'cursor') {
          if (!isFiniteVec(data.position)) return;
          const p = players.get(id);
          if (p) {
            p.position = { x: data.position.x, y: data.position.y, z: data.position.z };
            p.lastUpdate = Date.now();
          }
        } else if (data.type === 'add_force') {
          const now = Date.now();
          if (now - lastForceAt < 300) return; // throttle clicks
          if (!isFiniteVec(data.position)) return;
          if (data.forceType !== 'attractor' && data.forceType !== 'repulsor') return;
          let owned = 0;
          for (const f of forceFields.values()) if (f.ownerId === id) owned++;
          if (owned >= 10) return;
          lastForceAt = now;
          const forceId = uuidv4();
          const force: ForceField = {
            id: forceId,
            position: { x: data.position.x, y: data.position.y, z: data.position.z },
            type: data.forceType,
            ownerId: id,
            createdAt: now,
            color: color
          };
          forceFields.set(forceId, force);
          
          broadcast({
            type: 'force_added',
            force
          });
        }
      } catch (e) {
        console.error('Invalid message', e);
      }
    });

    ws.on('close', () => {
      players.delete(id);
      clients.delete(id);
      
      for (const [forceId, force] of forceFields.entries()) {
        if (force.ownerId === id) {
          forceFields.delete(forceId);
        }
      }

      broadcast({
        type: 'player_left',
        id
      });
    });
  });

  setInterval(() => {
    const now = Date.now();
    let forcesChanged = false;
    for (const [id, force] of forceFields.entries()) {
      if (now - force.createdAt > 10500) {
        forceFields.delete(id);
        forcesChanged = true;
      }
    }

    const updateData = {
      type: 'sync',
      players: Array.from(players.values()).filter(p => p.position !== null),
      ...(forcesChanged ? { forceFields: Array.from(forceFields.values()) } : {})
    };

    broadcast(updateData);
  }, 50);

  const authMiddleware = async (req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (await isAdminRequest(req)) {
      next();
    } else {
      res.status(401).json({ error: 'Unauthorized' });
    }
  };

  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', players: players.size });
  });

  app.post('/api/login', rateLimit('login', 5, 15 * 60 * 1000), async (req, res) => {
    const { username, password } = req.body;
    try {
      const adminUserRes = await db.execute({ sql: 'SELECT value FROM settings WHERE key = ?', args: ['admin_user'] });
      const adminPassRes = await db.execute({ sql: 'SELECT value FROM settings WHERE key = ?', args: ['admin_pass'] });

      if (adminUserRes.rows.length === 0 || adminPassRes.rows.length === 0) {
        return res.status(500).json({ error: 'Server configuration error' });
      }

      const adminUser = adminUserRes.rows[0].value as string;
      const adminPass = adminPassRes.rows[0].value as string;

      if (typeof username !== 'string' || typeof password !== 'string') {
        return res.status(400).json({ error: 'Invalid credentials' });
      }
      const isMatch = await bcrypt.compare(password, adminPass);

      if (username === adminUser && isMatch) {
        const token = await createSession();
        res.cookie('admin_token', token, cookieOpts(SESSION_TTL_MS));
        res.json({ success: true });
      } else {
        res.status(401).json({ error: 'Invalid credentials' });
      }
    } catch (error) {
      console.error('Login error:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  app.post('/api/logout', async (req, res) => {
    const token = req.cookies.admin_token;
    if (typeof token === 'string') {
      await db.execute({ sql: 'DELETE FROM sessions WHERE token = ?', args: [token] }).catch(() => {});
    }
    res.clearCookie('admin_token');
    res.json({ success: true });
  });

  app.get('/api/check-auth', async (req, res) => {
    res.json({ authenticated: await isAdminRequest(req) });
  });

  app.get('/api/articles', async (req, res) => {
    const category = req.query.category;
    try {
      let articles;
      if (category) {
        articles = await db.execute({ sql: 'SELECT * FROM articles WHERE category = ? ORDER BY created_at DESC', args: [category as string] });
      } else {
        articles = await db.execute('SELECT * FROM articles ORDER BY created_at DESC');
      }
      res.json(articles.rows);
    } catch (e) {
      res.status(500).json({ error: 'Database error' });
    }
  });

  app.post('/api/articles', authMiddleware, upload.single('media'), async (req, res) => {
    const { title, content, category, tag } = req.body;
    const id = uuidv4();
    let media_url = null;
    let media_type = null;

    try {
      if (req.file) {
        const mimetype = req.file.mimetype;
        if (mimetype.startsWith('image/')) media_type = 'image';
        else if (mimetype.startsWith('audio/')) media_type = 'audio';
        else if (mimetype.startsWith('video/')) media_type = 'video';
        
        const result = await uploadToCloudinary(req.file.buffer, media_type === 'video' || media_type === 'audio' ? 'video' : 'image');
        media_url = result.secure_url;
      }

      await db.execute({
        sql: 'INSERT INTO articles (id, title, content, category, tag, media_url, media_type) VALUES (?, ?, ?, ?, ?, ?, ?)',
        args: [id, title, content, category, tag || null, media_url, media_type]
      });

      res.json({ success: true, id });
    } catch (e) {
      console.error(e);
      res.status(500).json({ error: 'Upload or database error' });
    }
  });

  app.post('/api/upload-media', authMiddleware, upload.single('file'), async (req, res) => {
    try {
      if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
      
      const mimetype = req.file.mimetype;
      let media_type = 'image';
      if (mimetype.startsWith('video/')) media_type = 'video';
      else if (mimetype.startsWith('audio/')) media_type = 'audio';
      
      const result = await uploadToCloudinary(
        req.file.buffer, 
        media_type === 'video' || media_type === 'audio' ? 'video' : 'image'
      );
      
      res.json({ url: result.secure_url, type: media_type });
    } catch (e) {
      console.error(e);
      res.status(500).json({ error: 'Upload error' });
    }
  });

  app.put('/api/articles/:id', authMiddleware, upload.single('media'), async (req, res) => {
    const { title, content, category, tag } = req.body;
    const id = req.params.id;
    
    try {
      const existingRes = await db.execute({ sql: 'SELECT media_url, media_type FROM articles WHERE id = ?', args: [id] });
      if (existingRes.rows.length === 0) return res.status(404).json({ error: 'Not found' });

      const existing = existingRes.rows[0];
      let media_url = existing.media_url;
      let media_type = existing.media_type;

      if (req.file) {
        const mimetype = req.file.mimetype;
        if (mimetype.startsWith('image/')) media_type = 'image';
        else if (mimetype.startsWith('audio/')) media_type = 'audio';
        else if (mimetype.startsWith('video/')) media_type = 'video';
        
        const result = await uploadToCloudinary(req.file.buffer, media_type === 'video' || media_type === 'audio' ? 'video' : 'image');
        media_url = result.secure_url;
      }

      await db.execute({
        sql: 'UPDATE articles SET title = ?, content = ?, category = ?, tag = ?, media_url = ?, media_type = ? WHERE id = ?',
        args: [title, content, category, tag || null, media_url, media_type, id]
      });

      res.json({ success: true });
    } catch (e) {
      console.error(e);
      res.status(500).json({ error: 'Upload or database error' });
    }
  });

  app.delete('/api/articles/:id', authMiddleware, async (req, res) => {
    try {
      await db.execute({ sql: 'DELETE FROM articles WHERE id = ?', args: [req.params.id] });
      res.json({ success: true });
    } catch (e) {
      res.status(500).json({ error: 'Database error' });
    }
  });

  app.post('/api/change-password', authMiddleware, async (req, res) => {
    const { newPassword } = req.body;
    if (typeof newPassword !== 'string' || newPassword.length < 10) {
      return res.status(400).json({ error: 'Паролата трябва да е поне 10 знака.' });
    }
    const hashed = await bcrypt.hash(newPassword, 10);
    try {
      await db.execute({ sql: 'UPDATE settings SET value = ? WHERE key = ?', args: [hashed, 'admin_pass'] });
      // Log out every other session after a password change
      await db.execute({ sql: 'DELETE FROM sessions WHERE token != ?', args: [req.cookies.admin_token] });
      res.json({ success: true });
    } catch (e) {
      res.status(500).json({ error: 'Database error' });
    }
  });

  app.get('/api/articles/:id', async (req, res) => {
    try {
      const r = await db.execute({ sql: 'SELECT * FROM articles WHERE id = ?', args: [req.params.id] });
      if (r.rows.length === 0) return res.status(404).json({ error: 'Not found' });
      res.json(r.rows[0]);
    } catch (e) {
      res.status(500).json({ error: 'Database error' });
    }
  });

  app.get('/api/articles/:id/comments', async (req, res) => {
    const authorToken = req.cookies.commenter_token;
    const isAdmin = await isAdminRequest(req);

    try {
      const comments = await db.execute({ sql: 'SELECT * FROM comments WHERE article_id = ? ORDER BY created_at ASC', args: [req.params.id] });
      const rows = comments.rows.map((row: any) => {
        const isOwner = authorToken && 
                        row.author_token && 
                        authorToken !== 'undefined' && 
                        authorToken !== 'null' && 
                        row.author_token !== 'undefined' && 
                        row.author_token !== 'null' && 
                        row.author_token === authorToken;
        
        return {
          ...stripToken(row),
          is_owner: !!isOwner,
          can_moderate: isAdmin,
          is_admin: row.is_admin === 1
        };
      });
      res.json(rows);
    } catch (e) {
      res.status(500).json({ error: 'Database error' });
    }
  });

  app.post('/api/articles/:id/comments', rateLimit('comment', 8, 60 * 1000), async (req, res) => {
    const { name, instagram, content, parent_id } = req.body;
    const id = uuidv4();
    const article_id = req.params.id;
    const isAdmin = await isAdminRequest(req);
    
    let authorToken = req.cookies.commenter_token;
    if (!authorToken || authorToken === 'undefined' || authorToken === 'null') {
      authorToken = uuidv4();
      res.cookie('commenter_token', authorToken, cookieOpts(365 * 24 * 60 * 60 * 1000));
    }

    if (typeof content !== 'string' || !content.trim() || content.length > 2000) {
      return res.status(400).json({ error: 'Коментарът трябва да е между 1 и 2000 знака.' });
    }
    if ((name && (typeof name !== 'string' || name.length > 60)) || (instagram && (typeof instagram !== 'string' || instagram.length > 60))) {
      return res.status(400).json({ error: 'Невалидно име или Instagram.' });
    }

    try {
      const article = await db.execute({ sql: 'SELECT id FROM articles WHERE id = ?', args: [article_id] });
      if (article.rows.length === 0) return res.status(404).json({ error: 'Not found' });
      await db.execute({
        sql: 'INSERT INTO comments (id, article_id, parent_id, name, instagram, content, author_token, is_admin) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        args: [id, article_id, parent_id || null, name || 'Анонимен', instagram || null, content, authorToken, isAdmin ? 1 : 0]
      });
      res.json({ success: true, id });
    } catch (e) {
      res.status(500).json({ error: 'Database error' });
    }
  });

  app.put('/api/comments/:id', rateLimit('comment-edit', 20, 60 * 1000), async (req, res) => {
    const { content } = req.body;
    if (typeof content !== 'string' || !content.trim() || content.length > 2000) {
      return res.status(400).json({ error: 'Невалиден коментар.' });
    }
    const id = req.params.id;
    const authorToken = req.cookies.commenter_token;

    try {
      const commentRes = await db.execute({ sql: 'SELECT author_token FROM comments WHERE id = ?', args: [id] });
      if (commentRes.rows.length === 0) return res.status(404).json({ error: 'Comment not found' });
      
      const comment = commentRes.rows[0];
      const isAdmin = await isAdminRequest(req);
      const isOwner = authorToken && 
                      comment.author_token && 
                      authorToken !== 'undefined' && 
                      authorToken !== 'null' && 
                      comment.author_token !== 'undefined' && 
                      comment.author_token !== 'null' && 
                      comment.author_token === authorToken;
      
      if (!isOwner && !isAdmin) {
        return res.status(403).json({ error: 'Forbidden' });
      }

      await db.execute({
        sql: 'UPDATE comments SET content = ? WHERE id = ?',
        args: [content, id]
      });
      res.json({ success: true });
    } catch (e) {
      res.status(500).json({ error: 'Database error' });
    }
  });

  app.delete('/api/user-comments/:id', async (req, res) => {
    const id = req.params.id;
    const authorToken = req.cookies.commenter_token;

    try {
      const commentRes = await db.execute({ sql: 'SELECT author_token FROM comments WHERE id = ?', args: [id] });
      if (commentRes.rows.length === 0) return res.status(404).json({ error: 'Comment not found' });
      
      const comment = commentRes.rows[0];
      const isAdmin = await isAdminRequest(req);
      const isOwner = authorToken && 
                      comment.author_token && 
                      authorToken !== 'undefined' && 
                      authorToken !== 'null' && 
                      comment.author_token !== 'undefined' && 
                      comment.author_token !== 'null' && 
                      comment.author_token === authorToken;

      if (!isOwner && !isAdmin) {
        return res.status(403).json({ error: 'Forbidden' });
      }

      await db.execute({ sql: 'DELETE FROM comments WHERE id = ? OR parent_id = ?', args: [id, id] });
      res.json({ success: true });
    } catch (e) {
      res.status(500).json({ error: 'Database error' });
    }
  });

  // Voting the same way again removes the vote; voting the other way switches it.
  const voteHandler = (table: 'articles' | 'comments') => async (req: express.Request, res: express.Response) => {
    const { type } = req.body; // 'like' or 'dislike'
    const id = req.params.id;
    if (type !== 'like' && type !== 'dislike') return res.status(400).json({ error: 'Invalid type' });

    let voter = req.cookies.voter_token;
    if (typeof voter !== 'string' || !voter) {
      voter = uuidv4();
      res.cookie('voter_token', voter, cookieOpts(365 * 24 * 60 * 60 * 1000));
    }

    try {
      const target = await db.execute({ sql: `SELECT id FROM ${table} WHERE id = ?`, args: [id] });
      if (target.rows.length === 0) return res.status(404).json({ error: 'Not found' });

      const prev = await db.execute({ sql: 'SELECT type FROM votes WHERE target_id = ? AND voter = ?', args: [id, voter] });
      const old = prev.rows[0]?.type;
      const oldColumn = old === 'like' ? 'likes' : 'dislikes';
      const newColumn = type === 'like' ? 'likes' : 'dislikes';

      // A batch is one transaction; the EXISTS check and the primary key keep parallel clicks from counting twice
      await db.batch([
        ...(old ? [
          {
            sql: `UPDATE ${table} SET ${oldColumn} = ${oldColumn} - 1
                  WHERE id = ? AND EXISTS (SELECT 1 FROM votes WHERE target_id = ? AND voter = ? AND type = ?)`,
            args: [id, id, voter, old]
          },
          { sql: 'DELETE FROM votes WHERE target_id = ? AND voter = ? AND type = ?', args: [id, voter, old] }
        ] : []),
        ...(old !== type ? [
          { sql: 'INSERT INTO votes (target_id, voter, type) VALUES (?, ?, ?)', args: [id, voter, type] },
          { sql: `UPDATE ${table} SET ${newColumn} = ${newColumn} + 1 WHERE id = ?`, args: [id] }
        ] : [])
      ], 'write');
      res.json({ success: true });
    } catch (e) {
      res.status(500).json({ error: 'Database error' });
    }
  };
  app.post('/api/articles/:id/vote', rateLimit('vote', 30, 60 * 1000), voteHandler('articles'));
  app.post('/api/comments/:id/vote', rateLimit('vote', 30, 60 * 1000), voteHandler('comments'));

  app.delete('/api/comments/:id', authMiddleware, async (req, res) => {
    try {
      await db.execute({ sql: 'DELETE FROM comments WHERE id = ? OR parent_id = ?', args: [req.params.id, req.params.id] });
      res.json({ success: true });
    } catch (e) {
      res.status(500).json({ error: 'Database error' });
    }
  });

  // SEO: robots.txt and a sitemap generated from the articles table
  const SITE_URL = process.env.SITE_URL || 'https://ivaylo.site';
  app.get('/robots.txt', (req, res) => {
    res.type('text/plain').send(`User-agent: *\nDisallow: /admin\nDisallow: /login\nDisallow: /api/\n\nSitemap: ${SITE_URL}/sitemap.xml\n`);
  });
  app.get('/sitemap.xml', async (req, res) => {
    try {
      const r = await db.execute('SELECT id, created_at FROM articles ORDER BY created_at DESC');
      const urls = [
        `<url><loc>${SITE_URL}/</loc></url>`,
        `<url><loc>${SITE_URL}/blog</loc></url>`,
        `<url><loc>${SITE_URL}/useful</loc></url>`,
        ...r.rows.map((a: any) => {
          const d = new Date(String(a.created_at).replace(' ', 'T') + 'Z');
          const lastmod = isNaN(d.getTime()) ? '' : `<lastmod>${d.toISOString().slice(0, 10)}</lastmod>`;
          return `<url><loc>${SITE_URL}/article/${encodeURIComponent(a.id)}</loc>${lastmod}</url>`;
        }),
      ];
      res.type('application/xml').set('Cache-Control', 'public, max-age=3600')
        .send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join('')}</urlset>`);
    } catch {
      res.status(500).end();
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    // Hashed build assets never change -> cache for a year; HTML is always revalidated
    app.use('/assets', express.static(path.join(distPath, 'assets'), { immutable: true, maxAge: '1y' }));
    app.use(express.static(distPath, { maxAge: '1h', index: false }));
    
    app.get('*', (req, res) => {
      res.set('Cache-Control', 'no-cache');
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  if (process.env.VERCEL !== '1') {
    server.listen(PORT, '0.0.0.0', () => {
      console.log(`Server running on http://localhost:${PORT}`);
    });
  }
}

startServer();
