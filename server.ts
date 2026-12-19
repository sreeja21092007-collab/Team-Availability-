import dotenv from 'dotenv';
import express, {type Request, type Response} from 'express';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

dotenv.config();

interface MemberRow {
  id: number;
  name: string;
  role: string;
  available: number;
}

interface MemberResponse {
  id: number;
  name: string;
  role: string;
  available: boolean;
}

interface SqliteStatement {
  all(...params: unknown[]): MemberRow[];
  get(...params: unknown[]): Record<string, unknown> | undefined;
  run(...params: unknown[]): {changes: number};
}

interface SqliteDatabase {
  exec(sql: string): void;
  prepare(sql: string): SqliteStatement;
}

interface NodeSqliteModule {
  DatabaseSync: new (filename: string) => SqliteDatabase;
}

const require = createRequire(import.meta.url);
const {DatabaseSync} = require('node:sqlite') as NodeSqliteModule;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const BASE_DIR = __dirname;
const DB_PATH = path.join(BASE_DIR, 'members.db');
const SEED_PATH = path.join(BASE_DIR, 'members.json');
const STATIC_DIR = path.join(BASE_DIR, 'static');
const INVALID_BODY_ERROR = 'Send {"available": true} or false.';
const PORT = Number.parseInt(process.env.PORT ?? '3000', 10) || 3000;

function serializeMember(row: MemberRow): MemberResponse {
  return {
    id: Number(row.id),
    name: String(row.name),
    role: String(row.role),
    available: Boolean(row.available),
  };
}

function initDb(): SqliteDatabase {
  const db = new DatabaseSync(DB_PATH);
  db.exec(`
    CREATE TABLE IF NOT EXISTS members (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      available INTEGER NOT NULL DEFAULT 0
    )
  `);

  const countRow = db.prepare('SELECT COUNT(*) AS count FROM members').get();
  const existingCount = Number(countRow?.count ?? 0);

  if (existingCount === 0 && fs.existsSync(SEED_PATH)) {
    const raw = fs.readFileSync(SEED_PATH, 'utf-8');
    const seedMembers = JSON.parse(raw) as Array<{
      id: number;
      name: string;
      role: string;
      available?: boolean;
    }>;

    const insert = db.prepare(`
      INSERT INTO members (id, name, role, available)
      VALUES (?, ?, ?, ?)
    `);

    db.exec('BEGIN TRANSACTION');
    try {
      for (const member of seedMembers) {
        insert.run(
          Number(member.id),
          String(member.name),
          String(member.role),
          member.available ? 1 : 0,
        );
      }
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  return db;
}

const db = initDb();
const app = express();

app.disable('x-powered-by');
app.use('/static', express.static(STATIC_DIR));

// Serve the exact Vanilla HTML5/CSS3/JS dashboard from static/
app.get('/', (_req: Request, res: Response) => {
  res.sendFile(path.join(STATIC_DIR, 'index.html'));
});

app.get('/members', (_req: Request, res: Response) => {
  const rows = db
    .prepare('SELECT id, name, role, available FROM members ORDER BY id ASC')
    .all();
  res.status(200).json(rows.map(serializeMember));
});

app.patch(
  '/members/:id',
  express.text({type: '*/*', limit: '64kb'}),
  (req: Request, res: Response) => {
    if (process.env.FAIL_PATCH === '1') {
      res.status(500).json({error: 'Simulated server failure (FAIL_PATCH=1).'});
      return;
    }

    const rawBody = typeof req.body === 'string' ? req.body : '';
    if (!rawBody.trim()) {
      res.status(400).json({error: INVALID_BODY_ERROR});
      return;
    }

    let payload: unknown;
    try {
      payload = JSON.parse(rawBody);
    } catch {
      res.status(400).json({error: INVALID_BODY_ERROR});
      return;
    }

    if (
      payload === null ||
      typeof payload !== 'object' ||
      Array.isArray(payload) ||
      !Object.prototype.hasOwnProperty.call(payload, 'available')
    ) {
      res.status(400).json({error: INVALID_BODY_ERROR});
      return;
    }

    const available = (payload as Record<string, unknown>).available;
    if (typeof available !== 'boolean') {
      res.status(400).json({error: INVALID_BODY_ERROR});
      return;
    }

    const rawId = req.params.id;
    if (!/^\d+$/.test(rawId)) {
      res.status(404).json({error: `No member with id ${rawId}.`});
      return;
    }

    const numericId = Number.parseInt(rawId, 10);
    const updateResult = db
      .prepare('UPDATE members SET available = ? WHERE id = ?')
      .run(available ? 1 : 0, numericId);

    if (updateResult.changes === 0) {
      res.status(404).json({error: `No member with id ${numericId}.`});
      return;
    }

    const updatedRow = db
      .prepare('SELECT id, name, role, available FROM members WHERE id = ?')
      .get(numericId) as MemberRow | undefined;

    if (!updatedRow) {
      res.status(404).json({error: `No member with id ${numericId}.`});
      return;
    }

    res.status(200).json(serializeMember(updatedRow));
  },
);

// Catch-all for unknown routes returning the dashboard on GET
app.use((req: Request, res: Response) => {
  if (req.method === 'GET' && !req.path.startsWith('/static/')) {
    res.sendFile(path.join(STATIC_DIR, 'index.html'));
    return;
  }
  res.status(404).json({error: 'Not found.'});
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Team Availability Tracker running on http://0.0.0.0:${PORT}`);
});
