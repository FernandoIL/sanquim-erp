// Auditoria: registra quem fez o quê, quando, de onde e o que mudou.
const SENSITIVE = new Set(['password_hash', 'password', 'token', 'token_hash', 'token_version', 'new_password', 'current_password']);

function clean(obj) {
  if (!obj || typeof obj !== 'object') return obj ?? null;
  if (Array.isArray(obj)) return obj.slice(0, 200).map(clean);
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    if (SENSITIVE.has(k)) { out[k] = '••••'; continue; }
    if (k === '_total') continue;
    out[k] = typeof v === 'string' && v.length > 4000 ? `${v.slice(0, 4000)}…` : v;
  }
  return out;
}

/** Retorna só os campos que mudaram entre antes e depois. */
export function diff(before, after) {
  if (!before || !after) return { before: clean(before), after: clean(after) };
  const b = {}, a = {};
  for (const k of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (k === 'updated_at' || k === 'created_at' || k === '_total') continue;
    if (!(k in after)) continue;
    if (JSON.stringify(before[k]) !== JSON.stringify(after[k])) { b[k] = before[k]; a[k] = after[k]; }
  }
  return { before: clean(b), after: clean(a) };
}

export class Audit {
  /**
   * @param {object} ctx  contexto da requisição (db, user, ip, ua)
   * @param {object} e    { module, action, entity, entity_id, summary, before, after, success }
   */
  static async log(ctx, e) {
    try {
      const d = e.diff ? diff(e.before, e.after) : { before: clean(e.before), after: clean(e.after) };
      await ctx.db.query(
        `INSERT INTO audit_log (user_id, user_name, role_name, module, action, entity, entity_id, summary, before_data, after_data, ip, user_agent, success)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10::jsonb,$11,$12,$13)`,
        [
          e.user_id ?? ctx.user?.id ?? null,
          e.user_name ?? ctx.user?.name ?? null,
          ctx.user?.role_name ?? null,
          e.module ?? null,
          e.action,
          e.entity ?? null,
          e.entity_id != null ? String(e.entity_id) : null,
          e.summary ? String(e.summary).slice(0, 500) : null,
          d.before && Object.keys(d.before).length ? JSON.stringify(d.before) : null,
          d.after && Object.keys(d.after).length ? JSON.stringify(d.after) : null,
          ctx.ip ?? null,
          ctx.ua ? String(ctx.ua).slice(0, 300) : null,
          e.success !== false,
        ],
      );
    } catch (err) {
      console.error('[sanquim] falha ao gravar auditoria', err);
    }
  }
}
