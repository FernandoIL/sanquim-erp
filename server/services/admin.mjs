// Autenticação, configuração inicial, usuários, perfis, configurações, auditoria e usabilidade.
import {
  hashPassword, verifyPassword, getSecret, signToken, sessionCookie, clearCookie, loadUser, publicUser,
  randomToken, sha256, tempPassword, sendEmail,
} from '../auth.mjs';
import { Audit } from '../audit.mjs';
import { Settings } from '../settings.mjs';
import { badRequest, forbidden, notFound, toId, HttpError } from '../http.mjs';
import { MODULES, ACTIONS, PermissionSet, sanitizePermissions } from '../permissions.mjs';
import { publicEntities } from '../entities.mjs';
import { isValidCPF, onlyDigits } from '../validate.mjs';
import { susScore, susGrade } from '../grading.mjs';
import { DEFAULT_SETTINGS } from '../defaults.mjs';
import { seedDemo } from '../demo.mjs';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function checkPassword(pw, settings) {
  const min = Number(settings.security?.password_min) || 8;
  if (typeof pw !== 'string' || pw.length < min) throw badRequest(`A senha deve ter pelo menos ${min} caracteres.`);
  if (pw.length > 200) throw badRequest('Senha muito longa.');
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) throw badRequest('A senha deve ter letras e números.');
}

async function issueSession(ctx, user) {
  const hours = Number(ctx.settings.security?.session_hours) || 12;
  const secret = await getSecret(ctx.db);
  const token = signToken({ uid: user.id, tv: user.token_version }, secret, hours * 3600);
  ctx.headers['Set-Cookie'] = sessionCookie(token, hours * 3600, ctx.secure);
}

function publicSchool(s) {
  const { name, short_name, system_name, logo, motto, address, city, state, phones, site, instagram } = s.school;
  return { name, short_name, system_name, logo, motto, address, city, state, phones, site, instagram };
}

// ===========================================================================
export const AuthService = {
  async publicInfo(ctx) {
    const users = await ctx.db.value('SELECT count(*)::int FROM users');
    return {
      school: publicSchool(ctx.settings), theme: ctx.settings.theme,
      needs_setup: users === 0, email_enabled: !!process.env.RESEND_API_KEY, db_mode: ctx.db.mode,
      security: { password_min: ctx.settings.security.password_min },
    };
  },

  async setup(ctx) {
    const users = await ctx.db.value('SELECT count(*)::int FROM users');
    if (users > 0) throw forbidden('O sistema já foi configurado.');
    if (process.env.SETUP_KEY && ctx.body?.setup_key !== process.env.SETUP_KEY) throw forbidden('Chave de configuração incorreta.');
    const { name, email, password, demo } = ctx.body || {};
    if (!name || String(name).trim().length < 3) throw badRequest('Informe seu nome.');
    if (!EMAIL.test(String(email || '').trim())) throw badRequest('Informe um e-mail válido.');
    checkPassword(password, ctx.settings);
    const role = await ctx.db.one('SELECT id FROM roles WHERE is_system ORDER BY id LIMIT 1');
    if (!role) throw new HttpError(500, 'Perfil Administrador não encontrado. As migrações rodaram?');
    const hash = await hashPassword(password);
    const user = await ctx.db.tx(async (db) => {
      const again = await db.value('SELECT count(*)::int FROM users');
      if (again > 0) throw forbidden('O sistema já foi configurado.');
      const u = await db.one(
        `INSERT INTO users (name, email, password_hash, role_id) VALUES ($1, $2, $3, $4) RETURNING id`,
        [String(name).trim(), String(email).trim().toLowerCase(), hash, role.id]);
      if (demo) await seedDemo(db, hash);
      return u;
    });
    const full = await loadUser(ctx.db, user.id);
    ctx.user = full;
    await Audit.log(ctx, { module: 'configuracoes', action: 'configuracao_inicial', entity: 'users', entity_id: user.id, summary: `Configuração inicial feita por ${full.name}${demo ? ' (com dados de demonstração)' : ''}` });
    await issueSession(ctx, full);
    return { user: publicUser(full), demo: !!demo };
  },

  async login(ctx) {
    const login = String(ctx.body?.login || '').trim().toLowerCase();
    const password = String(ctx.body?.password || '');
    if (!login || !password) throw badRequest('Informe e-mail (ou CPF) e senha.');
    const recentFails = await ctx.db.value(
      `SELECT count(*)::int FROM audit_log WHERE action = 'login_falhou' AND ip = $1 AND at > now() - interval '15 minutes'`, [ctx.ip || '']);
    if (recentFails >= 25) throw new HttpError(429, 'Muitas tentativas deste endereço. Aguarde 15 minutos.');

    const digits = onlyDigits(login);
    const row = await ctx.db.one(
      `SELECT id, name, password_hash, active, failed_attempts, locked_until FROM users WHERE lower(email) = $1 OR (cpf IS NOT NULL AND cpf = $2) LIMIT 1`,
      [login, digits.length === 11 ? digits : '__']);
    const sec = ctx.settings.security;
    const fail = async (msg, userId, userName) => {
      await Audit.log(ctx, { module: 'auth', action: 'login_falhou', entity: 'users', entity_id: userId, user_id: userId, user_name: userName || login, summary: msg, success: false });
      return new HttpError(401, 'E-mail/CPF ou senha incorretos.');
    };
    if (!row) throw await fail(`Tentativa com login inexistente: ${login}`);
    if (row.locked_until && new Date(row.locked_until) > new Date()) {
      throw new HttpError(423, 'Acesso bloqueado temporariamente por excesso de tentativas. Tente mais tarde ou peça à secretaria para desbloquear.');
    }
    const ok = await verifyPassword(password, row.password_hash);
    if (!ok) {
      const attempts = row.failed_attempts + 1;
      const lock = attempts >= (Number(sec.max_failed_logins) || 5);
      await ctx.db.query(
        `UPDATE users SET failed_attempts = $1, locked_until = CASE WHEN $2 THEN now() + ($3 || ' minutes')::interval ELSE locked_until END WHERE id = $4`,
        [lock ? 0 : attempts, lock, String(Number(sec.lock_minutes) || 15), row.id]);
      throw await fail(lock ? 'Senha incorreta — conta bloqueada temporariamente' : `Senha incorreta (tentativa ${attempts})`, row.id, row.name);
    }
    if (!row.active) throw await fail('Login de usuário inativo', row.id, row.name);
    await ctx.db.query('UPDATE users SET failed_attempts = 0, locked_until = NULL, last_login_at = now() WHERE id = $1', [row.id]);
    const user = await loadUser(ctx.db, row.id);
    ctx.user = user;
    await issueSession(ctx, user);
    await Audit.log(ctx, { module: 'auth', action: 'login', entity: 'users', entity_id: user.id, summary: 'Entrou no sistema' });
    return { user: publicUser(user) };
  },

  async logout(ctx) {
    ctx.headers['Set-Cookie'] = clearCookie(ctx.secure);
    if (ctx.user) await Audit.log(ctx, { module: 'auth', action: 'logout', entity: 'users', entity_id: ctx.user.id, summary: 'Saiu do sistema' });
    return { ok: true };
  },

  async me(ctx) {
    return { user: publicUser(ctx.user), permissions: ctx.perms.toJSON(), is_admin: ctx.perms.isAdmin };
  },

  async meta(ctx) {
    const s = ctx.settings;
    return {
      modules: MODULES, actions: ACTIONS, entities: publicEntities(),
      settings: { school: s.school, theme: s.theme, academic: s.academic, lists: s.lists, custom_fields: s.custom_fields, security: { password_min: s.security.password_min } },
      email_enabled: !!process.env.RESEND_API_KEY,
    };
  },

  async changePassword(ctx) {
    const { current_password, new_password } = ctx.body || {};
    const row = await ctx.db.one('SELECT password_hash FROM users WHERE id = $1', [ctx.user.id]);
    if (!(await verifyPassword(current_password || '', row.password_hash))) throw badRequest('A senha atual está incorreta.');
    checkPassword(new_password, ctx.settings);
    if (current_password === new_password) throw badRequest('A nova senha deve ser diferente da atual.');
    await ctx.db.query(
      `UPDATE users SET password_hash = $1, must_change_password = false, token_version = token_version + 1, updated_at = now() WHERE id = $2`,
      [await hashPassword(new_password), ctx.user.id]);
    const user = await loadUser(ctx.db, ctx.user.id);
    await issueSession(ctx, user);
    await Audit.log(ctx, { module: 'auth', action: 'trocar_senha', entity: 'users', entity_id: ctx.user.id, summary: 'Trocou a própria senha' });
    return { user: publicUser(user) };
  },

  async forgot(ctx) {
    const email = String(ctx.body?.email || '').trim().toLowerCase();
    const generic = { ok: true, message: 'Se o e-mail estiver cadastrado, enviaremos as instruções. Se não receber, procure a secretaria.' };
    if (!EMAIL.test(email)) return generic;
    const user = await ctx.db.one('SELECT id, name, email, active FROM users WHERE lower(email) = $1', [email]);
    if (!user || !user.active) {
      await Audit.log(ctx, { module: 'auth', action: 'recuperar_senha', summary: `Pedido de recuperação para e-mail não cadastrado: ${email}`, success: false });
      return generic;
    }
    const recent = await ctx.db.value(`SELECT count(*)::int FROM password_resets WHERE user_id = $1 AND created_at > now() - interval '10 minutes'`, [user.id]);
    if (recent >= 3) return generic;
    const token = randomToken(32);
    const minutes = Number(ctx.settings.security.reset_token_minutes) || 60;
    await ctx.db.query(`INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES ($1, $2, now() + ($3 || ' minutes')::interval)`,
      [user.id, sha256(token), String(minutes)]);
    const link = `${ctx.origin}/#/redefinir-senha?token=${token}`;
    const school = ctx.settings.school;
    const sent = await sendEmail({
      to: user.email, from: ctx.settings.email.from,
      subject: `${school.system_name}: redefinição de senha`,
      html: `<p>Olá, ${user.name.split(' ')[0]}.</p><p>Recebemos um pedido para redefinir sua senha no ${school.system_name}.</p>
             <p><a href="${link}">Clique aqui para criar uma nova senha</a>. O link vale por ${minutes} minutos.</p>
             <p>Se não foi você, ignore este e-mail.</p><p>${school.name}</p>`,
    });
    await Audit.log(ctx, { module: 'auth', action: 'recuperar_senha', entity: 'users', entity_id: user.id, user_id: user.id, user_name: user.name,
      summary: sent ? 'Link de redefinição enviado por e-mail' : 'Pedido de redefinição registrado (envio de e-mail não configurado — a secretaria pode gerar o link em Usuários)' });
    return generic;
  },

  async reset(ctx) {
    const { token, password } = ctx.body || {};
    if (!token) throw badRequest('Link inválido.');
    const row = await ctx.db.one(
      `SELECT r.id, r.user_id FROM password_resets r WHERE r.token_hash = $1 AND r.used_at IS NULL AND r.expires_at > now()`, [sha256(token)]);
    if (!row) throw badRequest('Este link expirou ou já foi usado. Peça um novo.');
    checkPassword(password, ctx.settings);
    await ctx.db.tx(async (db) => {
      await db.query(`UPDATE users SET password_hash = $1, must_change_password = false, failed_attempts = 0, locked_until = NULL,
                      token_version = token_version + 1, updated_at = now() WHERE id = $2`, [await hashPassword(password), row.user_id]);
      await db.query('UPDATE password_resets SET used_at = now() WHERE user_id = $1 AND used_at IS NULL', [row.user_id]);
    });
    const u = await ctx.db.one('SELECT id, name FROM users WHERE id = $1', [row.user_id]);
    await Audit.log(ctx, { module: 'auth', action: 'redefinir_senha', entity: 'users', entity_id: u.id, user_id: u.id, user_name: u.name, summary: 'Redefiniu a senha pelo link' });
    return { ok: true };
  },
};

// ===========================================================================
async function assertNotLastAdmin(db, userId, { removingAdmin }) {
  if (!removingAdmin) return;
  const admins = await db.value(
    `SELECT count(*)::int FROM users u JOIN roles r ON r.id = u.role_id WHERE r.is_system AND u.active AND u.id <> $1`, [userId]);
  if (admins === 0) throw badRequest('Não é possível: este é o último administrador ativo do sistema.');
}

async function parseUser(ctx, b, existing) {
  const out = {};
  if (!existing || 'name' in b) {
    out.name = String(b.name || '').trim();
    if (out.name.length < 3) throw badRequest('Informe o nome.');
  }
  if (!existing || 'email' in b) {
    out.email = String(b.email || '').trim().toLowerCase();
    if (!EMAIL.test(out.email)) throw badRequest('E-mail inválido.');
  }
  if ('cpf' in b) {
    const d = onlyDigits(b.cpf);
    if (d && !isValidCPF(d)) throw badRequest('CPF inválido.');
    out.cpf = d || null;
  }
  if (!existing || 'role_id' in b) {
    out.role_id = Number(b.role_id);
    if (!(await ctx.db.value('SELECT count(*)::int FROM roles WHERE id = $1', [out.role_id]))) throw badRequest('Escolha um perfil válido.');
  }
  for (const k of ['teacher_id', 'student_id']) if (k in b) out[k] = b[k] ? Number(b[k]) : null;
  if ('active' in b) out.active = b.active !== false && b.active !== 'false';
  return out;
}

export const UserService = {
  async list(ctx) {
    if (!ctx.perms.can('usuarios', 'ver')) throw forbidden();
    const q = ctx.query;
    const params = [];
    const P = (v) => { params.push(v); return `$${params.length}`; };
    const where = [];
    if (q.q) where.push(`(sq_norm(u.name) LIKE sq_norm(${P(`%${q.q}%`)}) OR lower(u.email) LIKE lower(${P(`%${q.q}%`)}))`);
    if (q.role_id) where.push(`u.role_id = ${P(Number(q.role_id))}`);
    if (q.active) where.push(`u.active = ${P(q.active === 'true')}`);
    const size = Math.min(Number(q.size) || 25, 500);
    const page = Math.max(Number(q.page) || 1, 1);
    const rows = await ctx.db.query(
      `SELECT u.id, u.name, u.email, u.cpf, u.active, u.must_change_password, u.last_login_at, u.locked_until, u.created_at,
              u.role_id, r.name AS role_name, r.is_system, u.teacher_id, t.name AS teacher_name, u.student_id, s.name AS student_name,
              count(*) OVER()::int AS _total
         FROM users u JOIN roles r ON r.id = u.role_id LEFT JOIN teachers t ON t.id = u.teacher_id LEFT JOIN students s ON s.id = u.student_id
        ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY u.name LIMIT ${size} OFFSET ${(page - 1) * size}`, params);
    const total = rows[0]?._total ?? 0;
    rows.forEach((r) => delete r._total);
    return { rows, total, page, size };
  },

  async create(ctx) {
    if (!ctx.perms.can('usuarios', 'criar')) throw forbidden();
    const data = await parseUser(ctx, ctx.body || {}, null);
    const role = await ctx.db.one('SELECT is_system FROM roles WHERE id = $1', [data.role_id]);
    if (role.is_system && !ctx.perms.isAdmin) throw forbidden('Só um administrador pode criar outro administrador.');
    let password = ctx.body?.password;
    let temp = null;
    if (password) checkPassword(password, ctx.settings);
    else { temp = tempPassword(); password = temp; }
    const row = await ctx.db.one(
      `INSERT INTO users (name, email, cpf, role_id, teacher_id, student_id, active, password_hash, must_change_password)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
      [data.name, data.email, data.cpf ?? null, data.role_id, data.teacher_id ?? null, data.student_id ?? null, data.active ?? true, await hashPassword(password), !!temp || !!ctx.body?.must_change_password]);
    await Audit.log(ctx, { module: 'usuarios', action: 'criar', entity: 'users', entity_id: row.id, summary: `Criou o usuário ${data.name} (${data.email})`, after: data });
    return { id: row.id, temp_password: temp };
  },

  async update(ctx) {
    if (!ctx.perms.can('usuarios', 'editar')) throw forbidden();
    const id = toId(ctx.params.id);
    const before = await ctx.db.one('SELECT u.*, r.is_system FROM users u JOIN roles r ON r.id = u.role_id WHERE u.id = $1', [id]);
    if (!before) throw notFound();
    if (before.is_system && !ctx.perms.isAdmin) throw forbidden('Só um administrador pode alterar outro administrador.');
    const data = await parseUser(ctx, ctx.body || {}, before);
    const newRole = data.role_id ? await ctx.db.one('SELECT is_system FROM roles WHERE id = $1', [data.role_id]) : { is_system: before.is_system };
    if (newRole.is_system && !before.is_system && !ctx.perms.isAdmin) throw forbidden('Só um administrador pode promover alguém a administrador.');
    await assertNotLastAdmin(ctx.db, id, { removingAdmin: before.is_system && (!newRole.is_system || data.active === false) });
    if (id === ctx.user.id && data.active === false) throw badRequest('Você não pode desativar a si mesmo.');
    const cols = Object.keys(data);
    if (cols.length) {
      const bump = data.active === false || (data.role_id && data.role_id !== before.role_id);
      await ctx.db.query(
        `UPDATE users SET ${cols.map((c, i) => `${c} = $${i + 1}`).join(', ')}${bump ? ', token_version = token_version + 1' : ''}, updated_at = now() WHERE id = $${cols.length + 1}`,
        [...cols.map((c) => data[c]), id]);
    }
    const after = await ctx.db.one('SELECT * FROM users WHERE id = $1', [id]);
    await Audit.log(ctx, { module: 'usuarios', action: 'editar', entity: 'users', entity_id: id, summary: `Editou o usuário ${after.name}`, before, after, diff: true });
    return { ok: true };
  },

  async remove(ctx) {
    if (!ctx.perms.can('usuarios', 'excluir')) throw forbidden();
    const id = toId(ctx.params.id);
    if (id === ctx.user.id) throw badRequest('Você não pode excluir a si mesmo.');
    const before = await ctx.db.one('SELECT u.*, r.is_system FROM users u JOIN roles r ON r.id = u.role_id WHERE u.id = $1', [id]);
    if (!before) throw notFound();
    if (before.is_system && !ctx.perms.isAdmin) throw forbidden();
    await assertNotLastAdmin(ctx.db, id, { removingAdmin: before.is_system });
    await ctx.db.query('DELETE FROM users WHERE id = $1', [id]);
    await Audit.log(ctx, { module: 'usuarios', action: 'excluir', entity: 'users', entity_id: id, summary: `Excluiu o usuário ${before.name}`, before });
    return { ok: true };
  },

  /** Gera senha temporária ou link de redefinição (para quando não há e-mail configurado). */
  async resetAccess(ctx) {
    if (!ctx.perms.can('usuarios', 'editar')) throw forbidden();
    const id = toId(ctx.params.id);
    const u = await ctx.db.one('SELECT u.*, r.is_system FROM users u JOIN roles r ON r.id = u.role_id WHERE u.id = $1', [id]);
    if (!u) throw notFound();
    if (u.is_system && !ctx.perms.isAdmin) throw forbidden();
    const mode = ctx.body?.mode === 'link' ? 'link' : 'temp';
    let out = {};
    if (mode === 'temp') {
      const temp = tempPassword();
      await ctx.db.query(`UPDATE users SET password_hash = $1, must_change_password = true, failed_attempts = 0, locked_until = NULL,
                          token_version = token_version + 1, updated_at = now() WHERE id = $2`, [await hashPassword(temp), id]);
      out = { temp_password: temp };
    } else {
      const token = randomToken(32);
      await ctx.db.query(`INSERT INTO password_resets (user_id, token_hash, expires_at, created_by) VALUES ($1, $2, now() + interval '48 hours', $3)`, [id, sha256(token), ctx.user.id]);
      await ctx.db.query('UPDATE users SET failed_attempts = 0, locked_until = NULL WHERE id = $1', [id]);
      out = { link: `${ctx.origin}/#/redefinir-senha?token=${token}`, expires_hours: 48 };
    }
    await Audit.log(ctx, { module: 'usuarios', action: 'redefinir_acesso', entity: 'users', entity_id: id, summary: `Gerou ${mode === 'temp' ? 'senha temporária' : 'link de redefinição'} para ${u.name}` });
    return out;
  },

  /** Cria acessos em lote para professores ou alunos que têm e-mail. */
  async bulkFromPeople(ctx) {
    if (!ctx.perms.can('usuarios', 'criar')) throw forbidden();
    const type = ctx.body?.type === 'students' ? 'students' : 'teachers';
    const roleId = Number(ctx.body?.role_id);
    const role = await ctx.db.one('SELECT id, is_system, name FROM roles WHERE id = $1', [roleId]);
    if (!role || role.is_system) throw badRequest('Escolha um perfil válido (não administrador).');
    const ids = (ctx.body?.ids || []).map(Number).filter(Boolean);
    const link = type === 'students' ? 'student_id' : 'teacher_id';
    const people = await ctx.db.query(
      `SELECT p.id, p.name, ${type === 'students' ? `COALESCE(p.email, p.guardian_email)` : 'p.email'} AS email, p.cpf FROM ${type} p
        WHERE ${ids.length ? 'p.id = ANY($1::bigint[])' : 'true'} AND NOT EXISTS (SELECT 1 FROM users u WHERE u.${link} = p.id)`,
      ids.length ? [ids] : []);
    const created = [], skipped = [];
    for (const p of people) {
      if (!p.email || !EMAIL.test(p.email)) { skipped.push({ name: p.name, reason: 'sem e-mail válido' }); continue; }
      const exists = await ctx.db.value('SELECT count(*)::int FROM users WHERE lower(email) = lower($1)', [p.email]);
      if (exists) { skipped.push({ name: p.name, reason: 'e-mail já usado por outro usuário' }); continue; }
      const temp = tempPassword();
      await ctx.db.query(
        `INSERT INTO users (name, email, role_id, ${link}, password_hash, must_change_password) VALUES ($1, lower($2), $3, $4, $5, true)`,
        [p.name, p.email, role.id, p.id, await hashPassword(temp)]);
      created.push({ name: p.name, email: p.email.toLowerCase(), temp_password: temp });
    }
    await Audit.log(ctx, { module: 'usuarios', action: 'criar_em_lote', entity: 'users', summary: `Criou ${created.length} acesso(s) de ${type === 'students' ? 'alunos' : 'professores'} com o perfil ${role.name}` });
    return { created, skipped };
  },
};

// ===========================================================================
export const RoleService = {
  async list(ctx) {
    if (!ctx.perms.can('perfis', 'ver') && !ctx.perms.can('usuarios', 'ver')) throw forbidden();
    return ctx.db.query(`SELECT r.*, (SELECT count(*)::int FROM users u WHERE u.role_id = r.id) AS users FROM roles r ORDER BY r.is_system DESC, r.name`);
  },
  async save(ctx) {
    const id = ctx.params.id ? toId(ctx.params.id) : null;
    if (!ctx.perms.can('perfis', id ? 'editar' : 'criar')) throw forbidden();
    const b = ctx.body || {};
    const name = String(b.name || '').trim();
    if (name.length < 3) throw badRequest('Dê um nome ao perfil.');
    const home = ['staff', 'teacher', 'student'].includes(b.home) ? b.home : 'staff';
    const permissions = sanitizePermissions(b.permissions);
    if (id) {
      const before = await ctx.db.one('SELECT * FROM roles WHERE id = $1', [id]);
      if (!before) throw notFound();
      if (before.is_system) throw badRequest('O perfil Administrador é protegido e sempre tem acesso total.');
      await ctx.db.query('UPDATE roles SET name=$1, description=$2, home=$3, permissions=$4::jsonb, updated_at=now() WHERE id=$5',
        [name, b.description || null, home, JSON.stringify(permissions), id]);
      const after = await ctx.db.one('SELECT * FROM roles WHERE id = $1', [id]);
      await Audit.log(ctx, { module: 'perfis', action: 'editar', entity: 'roles', entity_id: id, summary: `Editou o perfil ${name}`, before, after, diff: true });
      return after;
    }
    const row = await ctx.db.one('INSERT INTO roles (name, description, home, permissions) VALUES ($1,$2,$3,$4::jsonb) RETURNING *',
      [name, b.description || null, home, JSON.stringify(permissions)]);
    await Audit.log(ctx, { module: 'perfis', action: 'criar', entity: 'roles', entity_id: row.id, summary: `Criou o perfil ${name}`, after: row });
    return row;
  },
  async remove(ctx) {
    if (!ctx.perms.can('perfis', 'excluir')) throw forbidden();
    const id = toId(ctx.params.id);
    const r = await ctx.db.one('SELECT * FROM roles WHERE id = $1', [id]);
    if (!r) throw notFound();
    if (r.is_system) throw badRequest('O perfil Administrador não pode ser excluído.');
    const n = await ctx.db.value('SELECT count(*)::int FROM users WHERE role_id = $1', [id]);
    if (n) throw badRequest(`Há ${n} usuário(s) com este perfil. Mude-os de perfil antes.`);
    await ctx.db.query('DELETE FROM roles WHERE id = $1', [id]);
    await Audit.log(ctx, { module: 'perfis', action: 'excluir', entity: 'roles', entity_id: id, summary: `Excluiu o perfil ${r.name}`, before: r });
    return { ok: true };
  },
};

// ===========================================================================
const COLOR = /^#[0-9a-fA-F]{6}$/;
const CF_TYPES = ['text', 'textarea', 'number', 'date', 'boolean', 'select'];

function validateSetting(key, v, settings) {
  const isObj = v && typeof v === 'object' && !Array.isArray(v);
  if (!isObj) throw badRequest('Formato inválido.');
  const base = DEFAULT_SETTINGS[key];
  switch (key) {
    case 'school': {
      const out = {};
      for (const k of Object.keys(base)) {
        if (!(k in v)) continue;
        const s = String(v[k] ?? '').trim();
        if (k === 'logo') {
          if (s && !s.startsWith('/') && !/^data:image\/(png|jpeg|webp|svg\+xml);base64,/.test(s)) throw badRequest('Logo inválido.');
          if (s.length > 600_000) throw badRequest('O logo deve ter no máximo ~400 KB.');
          out[k] = s || base.logo;
        } else out[k] = s.slice(0, 500);
      }
      return { ...settings.school, ...out };
    }
    case 'theme': {
      const out = { ...settings.theme };
      for (const k of Object.keys(base)) if (k in v) { if (!COLOR.test(v[k])) throw badRequest(`Cor inválida: ${k}`); out[k] = v[k]; }
      return out;
    }
    case 'academic': case 'security': {
      const out = { ...settings[key] };
      for (const k of Object.keys(base)) {
        if (!(k in v)) continue;
        const b = base[k];
        if (typeof b === 'number') {
          const n = Number(v[k]);
          if (!Number.isFinite(n) || n < 0 || n > 100000) throw badRequest(`Valor inválido em ${k}.`);
          out[k] = n;
        } else if (typeof b === 'boolean') out[k] = !!v[k];
        else out[k] = String(v[k]).slice(0, 60);
      }
      if (key === 'academic') {
        if (out.min_grade > out.grade_max) throw badRequest('A média mínima não pode ser maior que a nota máxima.');
        if (out.min_attendance > 100) throw badRequest('Frequência mínima deve ir até 100%.');
        if (!['decimal', 'meio_ponto'].includes(out.rounding)) out.rounding = 'decimal';
        if (!['substitui_se_maior', 'media_se_maior', 'nenhuma'].includes(out.recovery_rule)) out.recovery_rule = 'substitui_se_maior';
      }
      if (key === 'security' && out.password_min < 6) throw badRequest('A senha mínima deve ter ao menos 6 caracteres.');
      return out;
    }
    case 'email':
      return { from: String(v.from || base.from).slice(0, 200), reply_to: String(v.reply_to || '').slice(0, 200) };
    case 'lists': {
      const out = { ...settings.lists };
      for (const [name, items] of Object.entries(v)) {
        if (!(name in base)) continue;
        if (!Array.isArray(items) || !items.length) throw badRequest(`A lista ${name} precisa de ao menos um item.`);
        const seen = new Set();
        out[name] = items.slice(0, 100).map((i) => {
          const value = String(i.value ?? '').trim().slice(0, 60);
          if (!value || seen.has(value)) throw badRequest(`Valor vazio ou repetido na lista ${name}.`);
          seen.add(value);
          const item = { value, label: String(i.label || value).trim().slice(0, 80) };
          if (i.color) item.color = String(i.color).slice(0, 20);
          return item;
        });
      }
      return out;
    }
    case 'custom_fields': {
      const out = {};
      for (const ent of ['students', 'teachers', 'classes']) {
        const list = Array.isArray(v[ent]) ? v[ent] : [];
        const seen = new Set();
        out[ent] = list.slice(0, 40).map((f) => {
          const slug = String(f.name || f.label || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40);
          const name = slug.startsWith('cf_') ? slug : `cf_${slug}`;
          if (name === 'cf_' || seen.has(name)) throw badRequest('Nome de campo personalizado vazio ou repetido.');
          seen.add(name);
          const type = CF_TYPES.includes(f.type) ? f.type : 'text';
          const field = { name, label: String(f.label || name).slice(0, 80), type };
          if (type === 'select') field.options = (Array.isArray(f.options) ? f.options : String(f.options || '').split(',')).map((o) => String(o).trim()).filter(Boolean).slice(0, 50);
          if (f.required) field.required = true;
          return field;
        });
      }
      return out;
    }
    default:
      throw badRequest('Configuração desconhecida.');
  }
}

export const SettingsService = {
  async get(ctx) {
    if (!ctx.perms.can('configuracoes', 'ver')) throw forbidden();
    return Settings.all(ctx.db, true);
  },
  async put(ctx) {
    if (!ctx.perms.can('configuracoes', 'editar')) throw forbidden();
    const key = ctx.params.key;
    if (!(key in DEFAULT_SETTINGS)) throw notFound('Configuração inexistente.');
    const current = await Settings.all(ctx.db, true);
    const value = validateSetting(key, ctx.body, current);
    await Settings.set(ctx.db, key, value, ctx.user.id);
    await Audit.log(ctx, { module: 'configuracoes', action: 'editar', entity: 'settings', entity_id: key, summary: `Alterou configurações: ${key}`, before: current[key], after: value, diff: true });
    return value;
  },
};

// ===========================================================================
export const AuditService = {
  async list(ctx) {
    if (!ctx.perms.can('auditoria', 'ver')) throw forbidden();
    const q = ctx.query;
    const params = [];
    const P = (v) => { params.push(v); return `$${params.length}`; };
    const where = [];
    if (q.q) where.push(`(sq_norm(summary) LIKE sq_norm(${P(`%${q.q}%`)}) OR sq_norm(user_name) LIKE sq_norm(${P(`%${q.q}%`)}))`);
    if (q.user_id) where.push(`user_id = ${P(Number(q.user_id))}`);
    if (q.module) where.push(`module = ${P(q.module)}`);
    if (q.action) where.push(`action = ${P(q.action)}`);
    if (q.entity) where.push(`entity = ${P(q.entity)}`);
    if (q.entity_id) where.push(`entity_id = ${P(String(q.entity_id))}`);
    if (q.success) where.push(`success = ${P(q.success === 'true')}`);
    if (q.from) where.push(`at >= ${P(q.from)}::date`);
    if (q.to) where.push(`at < (${P(q.to)}::date + 1)`);
    const exporting = !!q.export;
    if (exporting && !ctx.perms.can('auditoria', 'exportar')) throw forbidden();
    const size = exporting ? 5000 : Math.min(Number(q.size) || 50, 200);
    const page = Math.max(Number(q.page) || 1, 1);
    const rows = await ctx.db.query(
      `SELECT id, at, user_id, user_name, role_name, module, action, entity, entity_id, summary, ip, success,
              (before_data IS NOT NULL OR after_data IS NOT NULL) AS has_data, count(*) OVER()::int AS _total
         FROM audit_log ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY at DESC, id DESC LIMIT ${size} OFFSET ${(page - 1) * size}`, params);
    const total = rows[0]?._total ?? 0;
    rows.forEach((r) => delete r._total);
    const facets = page === 1 && !exporting ? {
      actions: (await ctx.db.query('SELECT DISTINCT action FROM audit_log ORDER BY 1')).map((r) => r.action),
      modules: (await ctx.db.query('SELECT DISTINCT module FROM audit_log WHERE module IS NOT NULL ORDER BY 1')).map((r) => r.module),
    } : null;
    if (exporting) await Audit.log(ctx, { module: 'auditoria', action: 'exportar', summary: `Exportou ${rows.length} registros de auditoria` });
    return { rows, total, page, size, facets };
  },
  async get(ctx) {
    if (!ctx.perms.can('auditoria', 'ver')) throw forbidden();
    const row = await ctx.db.one('SELECT * FROM audit_log WHERE id = $1', [toId(ctx.params.id)]);
    if (!row) throw notFound();
    return row;
  },
};

// ===========================================================================
export const UsabilityService = {
  async submitSus(ctx) {
    let score;
    try { score = susScore(ctx.body?.answers); } catch (e) { throw badRequest(e.message); }
    const row = await ctx.db.one(
      `INSERT INTO sus_responses (user_id, role_name, answers, score, comment) VALUES ($1,$2,$3::jsonb,$4,$5) RETURNING id, score, created_at`,
      [ctx.user.id, ctx.user.role_name, JSON.stringify(ctx.body.answers.map(Number)), score, ctx.body.comment ? String(ctx.body.comment).slice(0, 2000) : null]);
    await Audit.log(ctx, { module: 'usabilidade', action: 'responder_sus', entity: 'sus_responses', entity_id: row.id, summary: `Respondeu o questionário SUS (escore ${score})` });
    return { ...row, grade: susGrade(score) };
  },
  async mine(ctx) {
    return ctx.db.one('SELECT id, score, created_at FROM sus_responses WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1', [ctx.user.id]);
  },
  async summary(ctx) {
    if (!ctx.perms.can('usabilidade', 'ver')) throw forbidden();
    const db = ctx.db;
    const [overall, byRole, questions, comments, routes, errors, tasks] = await Promise.all([
      db.one(`SELECT count(*)::int AS n, round(avg(score), 1)::numeric AS avg, min(score)::numeric AS min, max(score)::numeric AS max FROM sus_responses`),
      db.query(`SELECT COALESCE(role_name, '—') AS role, count(*)::int AS n, round(avg(score), 1)::numeric AS avg FROM sus_responses GROUP BY 1 ORDER BY n DESC`),
      db.query(`SELECT i::int AS q, round(avg((answers->>(i - 1))::numeric), 2)::numeric AS avg FROM sus_responses, generate_series(1, 10) AS i GROUP BY i ORDER BY i`),
      db.query(`SELECT score, comment, role_name, created_at FROM sus_responses WHERE comment IS NOT NULL AND comment <> '' ORDER BY created_at DESC LIMIT 20`),
      db.query(`SELECT route, count(*)::int AS views, count(DISTINCT user_id)::int AS users FROM usage_events
                 WHERE kind = 'view' AND at > now() - interval '30 days' GROUP BY route ORDER BY views DESC LIMIT 20`),
      db.query(`SELECT at, route, detail, role_name FROM usage_events WHERE kind = 'error' ORDER BY at DESC LIMIT 20`),
      db.query(`SELECT task, count(*)::int AS n, round(100.0 * avg(CASE WHEN success THEN 1 ELSE 0 END), 0)::numeric AS success_rate,
                       round(avg(duration_seconds), 0)::numeric AS avg_seconds, round(avg(errors), 1)::numeric AS avg_errors
                  FROM usability_sessions GROUP BY task ORDER BY n DESC`),
    ]);
    return { sus: { ...overall, grade: susGrade(overall?.avg === null ? null : Number(overall.avg)) }, byRole, questions, comments, routes, errors, tasks };
  },
  async events(ctx) {
    const events = (Array.isArray(ctx.body?.events) ? ctx.body.events : []).slice(0, 30)
      .filter((e) => ['view', 'error'].includes(e.kind))
      .map((e) => ({ kind: e.kind, route: String(e.route || '').slice(0, 120), detail: e.detail ? String(e.detail).slice(0, 500) : null }));
    if (events.length) {
      await ctx.db.query(
        `INSERT INTO usage_events (user_id, role_name, kind, route, detail)
         SELECT $1, $2, x.kind, x.route, x.detail FROM jsonb_to_recordset($3::jsonb) AS x(kind text, route text, detail text)`,
        [ctx.user.id, ctx.user.role_name, JSON.stringify(events)]);
      if (Math.random() < 0.02) await ctx.db.query(`DELETE FROM usage_events WHERE at < now() - interval '180 days'`);
    }
    return { ok: true };
  },
};

export { PermissionSet };
