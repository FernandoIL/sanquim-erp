// Repositório genérico: CRUD seguro para qualquer entidade de entities.mjs.
// - Só grava colunas declaradas (whitelist) => sem SQL injection por nome de campo
// - Aplica permissão por módulo e escopo ("próprios")
// - Registra tudo na auditoria
import { ENTITIES, INTERNAL_WRITABLE } from './entities.mjs';
import { coerce, coerceExtra } from './validate.mjs';
import { badRequest, forbidden, notFound } from './http.mjs';
import { Audit } from './audit.mjs';

const RESERVED = new Set(['q', 'page', 'size', 'sort', 'dir', 'export']);

export class EntityRepository {
  constructor(key, ctx) {
    this.def = ENTITIES[key];
    if (!this.def) throw notFound('Cadastro inexistente.');
    this.key = key;
    this.ctx = ctx;
  }

  get fields() { return this.def.fields; }
  field(name) { return this.def.fields.find((f) => f.name === name); }
  get customDefs() { return this.def.customFields ? this.ctx.settings.custom_fields?.[this.def.customFields] || [] : []; }

  require(action) {
    const scope = this.ctx.perms.scope(this.def.module, action);
    if (!scope) throw forbidden();
    return scope;
  }

  baseSelect(P, where, scope) {
    const d = this.def;
    const extras = d.fields.filter((f) => f.virtual && f.expr).map((f) => `, ${f.expr} AS "${f.name}"`).join('');
    if (scope === 'proprios') {
      if (!d.scope) throw forbidden();
      where.push(`(${d.scope(this.ctx, P)})`);
    }
    return `SELECT t.*${extras}, count(*) OVER()::int AS _total FROM ${d.table} t ${d.joins || ''} WHERE ${where.length ? where.join(' AND ') : 'true'}`;
  }

  redact(row) { return this.def.redact ? this.def.redact(this.ctx, row) : row; }

  /** Lista com busca, filtros, ordenação e paginação. */
  async list(query = {}, action = 'ver') {
    const scope = this.require(action);
    const params = [];
    const P = (v) => { params.push(v); return `$${params.length}`; };
    const where = [];

    const q = String(query.q || '').trim();
    if (q) {
      const searchable = this.fields.filter((f) => f.search);
      for (const term of q.split(/\s+/).slice(0, 5)) {
        const p = P(`%${term}%`);
        where.push(`(${searchable.map((f) => `sq_norm((${f.searchExpr || f.expr || `t.${f.name}`})::text) LIKE sq_norm(${p})`).join(' OR ')})`);
      }
    }

    for (const [k, v] of Object.entries(query)) {
      if (RESERVED.has(k) || v === '' || v === undefined || v === null) continue;
      const f = this.field(k);
      if (f && f.filter && !f.virtual) {
        if (f.type === 'boolean') where.push(`t.${f.name} = ${P(v === 'true' || v === true)}`);
        else if (f.type === 'ref') where.push(`t.${f.name} = ${P(Number(v))}`);
        else where.push(`t.${f.name}::text = ${P(String(v))}`);
      } else if (this.def.filters?.[k]) {
        const sql = this.def.filters[k](v, P, this.ctx);
        if (sql) where.push(sql);
      }
    }

    const sortField = this.field(query.sort) && (this.field(query.sort).sort || this.field(query.sort).list) ? this.field(query.sort) : this.field(this.def.defaultSort);
    const sortExpr = sortField ? (sortField.virtual ? `"${sortField.name}"` : `t.${sortField.name}`) : 't.id';
    const dir = (query.dir || (sortField === this.field(this.def.defaultSort) ? this.def.defaultDir : 'asc')) === 'desc' ? 'DESC' : 'ASC';
    const size = Math.min(Math.max(Number(query.size) || 25, 1), 2000);
    const page = Math.max(Number(query.page) || 1, 1);

    const sql = `${this.baseSelect(P, where, scope)} ORDER BY ${sortExpr} ${dir} NULLS LAST, t.id ${dir} LIMIT ${size} OFFSET ${(page - 1) * size}`;
    const rows = await this.ctx.db.query(sql, params);
    const total = rows[0]?._total ?? 0;
    for (const r of rows) delete r._total;

    if (query.export) {
      await Audit.log(this.ctx, { module: this.def.module, action: 'exportar', entity: this.key, summary: `Exportou lista de ${this.def.plural} (${total} registros)` });
    }
    return { rows: rows.map((r) => this.redact(r)), total, page, size };
  }

  async get(id, action = 'ver', { audit = true } = {}) {
    const scope = this.require(action);
    const params = [];
    const P = (v) => { params.push(v); return `$${params.length}`; };
    const row = await this.ctx.db.one(this.baseSelect(P, [`t.id = ${P(Number(id))}`], scope), params);
    if (!row) throw notFound(`${this.def.label} não encontrado(a) ou fora do seu acesso.`);
    delete row._total;
    if (audit && action === 'ver' && this.def.auditReads && this.ctx.settings.security?.audit_reads) {
      await Audit.log(this.ctx, { module: this.def.module, action: 'consultar', entity: this.key, entity_id: id, summary: `Consultou ${this.def.label}: ${row[this.def.title] ?? id}` });
    }
    return this.redact(row);
  }

  /** Converte o corpo da requisição em colunas válidas. */
  buildRow(data, existing) {
    const row = {};
    for (const f of this.fields) {
      if (f.virtual || f.readonly) continue;
      const has = Object.prototype.hasOwnProperty.call(data, f.name);
      if (has) row[f.name] = coerce(f, data[f.name], this.ctx.settings);
      else if (!existing) {
        if (f.default !== undefined) row[f.name] = coerce(f, f.default, this.ctx.settings);
        else if (f.required) coerce(f, undefined, this.ctx.settings); // lança "obrigatório"
      }
    }
    if (this.customDefs.length && data.extra && typeof data.extra === 'object') {
      row.extra = JSON.stringify({ ...(existing?.extra || {}), ...coerceExtra(this.customDefs, data.extra, this.ctx.settings) });
    }
    return row;
  }

  columnSql(row) {
    const cols = Object.keys(row).filter((k) => row[k] !== undefined);
    for (const c of cols) {
      if (!/^[a-z_][a-z0-9_]*$/.test(c)) throw badRequest('Campo inválido.');
      if (!this.field(c) && c !== 'extra' && !INTERNAL_WRITABLE.has(c)) throw badRequest(`Campo não permitido: ${c}`);
    }
    return cols;
  }

  async create(data) {
    this.require('criar');
    if (this.def.noCreate) throw badRequest('Este registro é criado por outra tela.');
    const row = this.buildRow(data || {}, null);
    this.def.validate?.(row, null, this.ctx);
    await this.def.prepare?.(this.ctx, row, null);
    const cols = this.columnSql(row);
    const params = cols.map((c) => row[c]);
    const sql = `INSERT INTO ${this.def.table} (${cols.join(', ')}) VALUES (${cols.map((c, i) => {
      const f = this.field(c);
      const jsonb = c === 'extra' || ['multiselect', 'tags', 'multiref', 'terms', 'grading', 'json'].includes(f?.type);
      return `$${i + 1}${jsonb ? '::jsonb' : ''}`;
    }).join(', ')}) RETURNING id`;
    const { id } = await this.ctx.db.one(sql, params);
    let created = await this.getUnscoped(id);
    await this.def.afterWrite?.(this.ctx, created, null);
    created = await this.getUnscoped(id);
    await Audit.log(this.ctx, { module: this.def.module, action: 'criar', entity: this.key, entity_id: id, summary: `Criou ${this.def.label}: ${created[this.def.title] ?? id}`, after: created });
    return created;
  }

  async update(id, data) {
    const existing = await this.get(id, 'editar', { audit: false });
    const row = this.buildRow(data || {}, existing);
    this.def.validate?.(row, existing, this.ctx);
    await this.def.prepare?.(this.ctx, row, existing);
    const cols = this.columnSql(row);
    if (cols.length) {
      const sets = cols.map((c, i) => {
        const f = this.field(c);
        const jsonb = c === 'extra' || ['multiselect', 'tags', 'multiref', 'terms', 'grading', 'json'].includes(f?.type);
        return `${c} = $${i + 1}${jsonb ? '::jsonb' : ''}`;
      });
      await this.ctx.db.query(
        `UPDATE ${this.def.table} SET ${sets.join(', ')}, updated_at = now() WHERE id = $${cols.length + 1}`,
        [...cols.map((c) => row[c]), Number(id)],
      );
    }
    let updated = await this.getUnscoped(id);
    await this.def.afterWrite?.(this.ctx, updated, existing);
    updated = await this.getUnscoped(id);
    await Audit.log(this.ctx, { module: this.def.module, action: 'editar', entity: this.key, entity_id: id, summary: `Editou ${this.def.label}: ${updated[this.def.title] ?? id}`, before: existing, after: updated, diff: true });
    return updated;
  }

  async remove(id) {
    const existing = await this.get(id, 'excluir', { audit: false });
    await this.def.canDelete?.(this.ctx, existing);
    await this.ctx.db.query(`DELETE FROM ${this.def.table} WHERE id = $1`, [Number(id)]);
    await Audit.log(this.ctx, { module: this.def.module, action: 'excluir', entity: this.key, entity_id: id, summary: `Excluiu ${this.def.label}: ${existing[this.def.title] ?? id}`, before: existing });
    return { ok: true };
  }

  async getUnscoped(id) {
    const params = [];
    const P = (v) => { params.push(v); return `$${params.length}`; };
    const row = await this.ctx.db.one(this.baseSelect(P, [`t.id = ${P(Number(id))}`], 'todos'), params);
    if (row) delete row._total;
    return row;
  }
}

// ---------------------------------------------------------------------------
// Opções para campos de seleção (id + rótulo)
// ---------------------------------------------------------------------------
const OPTION_SQL = {
  students: { module: 'alunos', sql: `SELECT t.id, t.name AS label, t.ra AS sub FROM students t`, search: 't.name', order: 't.name', scoped: true },
  teachers: { sql: `SELECT t.id, t.name AS label, CASE WHEN t.active THEN NULL ELSE 'inativo' END AS sub FROM teachers t`, search: 't.name', order: 't.active DESC, t.name' },
  subjects: { sql: `SELECT t.id, t.name AS label, t.code AS sub FROM subjects t`, search: 't.name', order: 't.name' },
  courses: { sql: `SELECT t.id, t.name AS label, t.code AS sub FROM courses t`, search: 't.name', order: 't.name' },
  school_years: { sql: `SELECT t.id, t.name AS label, CASE WHEN t.is_current THEN 'atual' END AS sub FROM school_years t`, search: 't.name', order: 't.name DESC' },
  classes: { module: 'turmas', sql: `SELECT t.id, t.name AS label, y.name AS sub FROM classes t JOIN school_years y ON y.id = t.school_year_id`, search: 't.name', order: 'y.name DESC, t.name', scoped: true },
  roles: { sql: `SELECT t.id, t.name AS label, NULL AS sub FROM roles t`, search: 't.name', order: 't.name' },
};

export async function listOptions(ctx, key, q, ids) {
  const cfg = OPTION_SQL[key];
  if (!cfg) throw notFound('Lista inexistente.');
  const params = [];
  const P = (v) => { params.push(v); return `$${params.length}`; };
  const where = [];
  if (key === 'students') {
    // quem não vê o módulo Alunos ainda precisa escolher tutorados no formulário de tutoria
    const sAlunos = ctx.perms.scope('alunos', 'ver');
    const sTutoria = ctx.perms.scope('tutoria', 'ver');
    if (sAlunos === 'todos' || sTutoria === 'todos') { /* sem filtro */ }
    else if (sAlunos === 'proprios') where.push(`(${ENTITIES.students.scope(ctx, P)})`);
    else if (sTutoria === 'proprios') where.push(`t.preceptor_id = ${P(ctx.user.teacher_id || 0)}`);
    else return [];
  } else if (cfg.module) {
    const scope = ctx.perms.scope(cfg.module, 'ver');
    if (!scope) return [];
    if (scope === 'proprios') where.push(`(${ENTITIES[key].scope(ctx, P)})`);
  } else if (ctx.user.role_home === 'student' && key !== 'subjects') {
    return [];
  }
  if (ids && ids.length) where.push(`t.id = ANY(${P(ids.map(Number).filter(Boolean))}::bigint[])`);
  else if (q) where.push(`sq_norm(${cfg.search}) LIKE sq_norm(${P(`%${q}%`)})`);
  const sql = `${cfg.sql} ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY ${cfg.order} LIMIT ${ids?.length ? 500 : 300}`;
  return ctx.db.query(sql, params);
}
