// Camada de acesso ao banco (padrão Adapter).
// Ordem de escolha do banco:
//   1. NETLIFY_DB_URL  -> Netlify Database (migrações aplicadas pelo próprio Netlify no deploy)
//   2. DATABASE_URL    -> qualquer Postgres (Neon, Supabase...). A API aplica as migrações sozinha.
//   3. modo local      -> PGlite (Postgres em memória/arquivo), usado por `npm run local`
import pg from 'pg';
import { MIGRATIONS } from './migrations.generated.mjs';
import { HttpError } from './http.mjs';

const INT8 = 20, NUMERIC = 1700, DATE = 1082;
const pad = (n) => String(n).padStart(2, '0');

/** Converte bigint/numeric para Number e date para 'AAAA-MM-DD' (evita bug de fuso). */
function normalize(result) {
  const rows = result?.rows || [];
  const fields = result?.fields || [];
  const fix = fields
    .map((f, i) => ({ name: f.name, type: f.dataTypeID }))
    .filter((f) => f.type === INT8 || f.type === NUMERIC || f.type === DATE);
  if (!fix.length) return rows;
  for (const row of rows) {
    for (const f of fix) {
      const v = row[f.name];
      if (v === null || v === undefined) continue;
      if (f.type === DATE) {
        if (v instanceof Date) row[f.name] = `${v.getFullYear()}-${pad(v.getMonth() + 1)}-${pad(v.getDate())}`;
      } else if (typeof v === 'string' || typeof v === 'bigint') {
        row[f.name] = Number(v);
      }
    }
  }
  return rows;
}

const pgTypes = {
  getTypeParser(oid, format) {
    if (oid === DATE) return (v) => v; // mantém data como texto
    return pg.types.getTypeParser(oid, format);
  },
};

class PgAdapter {
  constructor(clientOrPool, inTx = false) { this.c = clientOrPool; this.inTx = inTx; }
  async query(text, params = []) {
    return normalize(await this.c.query({ text, values: params, types: pgTypes }));
  }
  async exec(sql) { await this.c.query(sql); }
  async tx(fn) {
    if (this.inTx) return fn(new Database(this)); // já dentro de transação
    const client = await this.c.connect();
    try {
      await client.query('BEGIN');
      const out = await fn(new Database(new PgAdapter(client, true)));
      await client.query('COMMIT');
      return out;
    } catch (e) {
      await client.query('ROLLBACK').catch(() => {});
      throw e;
    } finally {
      client.release();
    }
  }
}

export class PGliteAdapter {
  constructor(db, inTx = false) { this.db = db; this.inTx = inTx; }
  async query(text, params = []) { return normalize(await this.db.query(text, params)); }
  async exec(sql) { await this.db.exec(sql); }
  async tx(fn) {
    if (this.inTx) return fn(new Database(this));
    return this.db.transaction((tx) => fn(new Database(new PGliteAdapter(tx, true))));
  }
}

/** Fachada usada pelo resto da aplicação. */
export class Database {
  constructor(adapter, mode = 'local') { this.adapter = adapter; this.mode = mode; }
  query(text, params) { return this.adapter.query(text, params); }
  async one(text, params) { return (await this.adapter.query(text, params))[0] || null; }
  async value(text, params) { const r = await this.one(text, params); return r ? Object.values(r)[0] : null; }
  exec(sql) { return this.adapter.exec(sql); }
  /** Executa fn(db) dentro de uma transação (BEGIN/COMMIT/ROLLBACK). */
  tx(fn) { return this.adapter.tx((inner) => { inner.mode = this.mode; return fn(inner); }); }

  /** Aplica migrações pendentes (somente modos DATABASE_URL e local). */
  async migrate() {
    await this.exec(`CREATE TABLE IF NOT EXISTS _sanquim_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`);
    for (const m of MIGRATIONS) {
      await this.tx(async (db) => {
        if (db.mode !== 'local') await db.query('SELECT pg_advisory_xact_lock(727201)');
        const done = await db.one('SELECT 1 AS ok FROM _sanquim_migrations WHERE name = $1', [m.name]);
        if (done) return;
        await db.exec(m.sql);
        await db.query('INSERT INTO _sanquim_migrations (name) VALUES ($1)', [m.name]);
        console.log(`[sanquim] migração aplicada: ${m.name}`);
      });
    }
  }
}
let instance = null;
let initPromise = null;

/** Injeta um banco (usado pelo servidor local e pelos testes). */
export function setDatabase(db) { instance = db; initPromise = null; }

export async function getDb() {
  if (instance) return instance;
  if (!initPromise) initPromise = connect().catch((e) => { initPromise = null; throw e; });
  return initPromise;
}

async function connect() {
  if (process.env.NETLIFY_DB_URL) {
    const pkg = '@netlify/database'; // opcional: só usado se o plano tiver Netlify Database
    const { getDatabase } = await import(pkg);
    const conn = getDatabase();
    const db = new Database(new PgAdapter(conn.pool), 'netlify');
    const ok = await db.value(`SELECT to_regclass('public.settings') IS NOT NULL AS ok`);
    if (!ok) {
      throw new HttpError(503, 'O banco existe, mas as migrações ainda não foram aplicadas. Faça um novo deploy (ou rode "netlify database migrations apply" no ambiente local).');
    }
    instance = db;
    return db;
  }
  if (process.env.DATABASE_URL) {
    const url = process.env.DATABASE_URL;
    const local = /localhost|127\.0\.0\.1/.test(url);
    const pool = new pg.Pool({
      connectionString: url,
      max: 3,
      ssl: local || /sslmode=disable/.test(url) ? undefined : { rejectUnauthorized: false },
    });
    const db = new Database(new PgAdapter(pool), 'external');
    await db.migrate();
    instance = db;
    return db;
  }
  throw new HttpError(503, 'Banco de dados não configurado. Defina a variável DATABASE_URL (Postgres do Neon/Supabase) no Netlify e faça um novo deploy.');
}
