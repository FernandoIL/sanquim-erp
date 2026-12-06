// Configurações da escola guardadas na tabela `settings`, com padrão em defaults.mjs.
import { DEFAULT_SETTINGS } from './defaults.mjs';

const TTL_MS = 15_000;
let cache = null;
let cachedAt = 0;

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);

function merge(base, over) {
  if (!isObj(base) || !isObj(over)) return over === undefined ? base : over;
  const out = { ...base };
  for (const [k, v] of Object.entries(over)) out[k] = isObj(v) && isObj(base[k]) ? merge(base[k], v) : v;
  return out;
}

export class Settings {
  static async all(db, fresh = false) {
    if (!fresh && cache && Date.now() - cachedAt < TTL_MS) return cache;
    const rows = await db.query('SELECT key, value FROM settings');
    const stored = Object.fromEntries(rows.map((r) => [r.key, r.value]));
    const out = {};
    for (const key of new Set([...Object.keys(DEFAULT_SETTINGS), ...Object.keys(stored)])) {
      out[key] = merge(DEFAULT_SETTINGS[key], stored[key]);
    }
    cache = out;
    cachedAt = Date.now();
    return out;
  }

  static async get(db, key) {
    return (await Settings.all(db))[key];
  }

  static async set(db, key, value, userId) {
    await db.query(
      `INSERT INTO settings (key, value, updated_at, updated_by) VALUES ($1, $2::jsonb, now(), $3)
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now(), updated_by = EXCLUDED.updated_by`,
      [key, JSON.stringify(value), userId || null],
    );
    cache = null;
  }

  static invalidate() { cache = null; }

  /** Valores de uma lista (ex.: 'student_status') para validação. */
  static listValues(all, listKey) {
    return (all.lists?.[listKey] || []).map((i) => i.value);
  }
}
