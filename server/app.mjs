// =====================================================================
// API do Sanquim ERP — todas as rotas em um só lugar.
// Usada pela Netlify Function (netlify/functions/api.mjs) e pelo servidor local.
// =====================================================================
import { Router, HttpError, json, parseCookies, badRequest, forbidden, toId } from './http.mjs';
import { getDb } from './db.mjs';
import { Settings } from './settings.mjs';
import { COOKIE, getSecret, verifyToken, loadUser, signToken, sessionCookie } from './auth.mjs';
import { PermissionSet } from './permissions.mjs';
import { EntityRepository, listOptions } from './repository.mjs';
import { ENTITIES } from './entities.mjs';
import { Audit } from './audit.mjs';
import { AuthService, UserService, RoleService, SettingsService, AuditService, UsabilityService } from './services/admin.mjs';
import { AcademicService } from './services/academic.mjs';
import { GradebookService } from './services/gradebook.mjs';
import { InsightsService } from './services/insights.mjs';

const open = (fn) => Object.assign(fn, { public: true });       // não exige login
const anyUser = (fn) => Object.assign(fn, { allowMustChange: true });

const router = new Router();

// ---- Público e autenticação ---------------------------------------------------
router.get('/health', open(async (ctx) => ({ ok: true, db: ctx.db.mode, time: new Date().toISOString() })));
router.get('/public', open(AuthService.publicInfo));
router.post('/setup', open(AuthService.setup));
router.post('/auth/login', open(AuthService.login));
router.post('/auth/forgot', open(AuthService.forgot));
router.post('/auth/reset', open(AuthService.reset));
router.post('/auth/logout', open(anyUser(AuthService.logout)));
router.get('/auth/me', anyUser(AuthService.me));
router.post('/auth/password', anyUser(AuthService.changePassword));
router.get('/meta', anyUser(AuthService.meta));

// ---- Painel, relatórios ----------------------------------------------------------
router.get('/dashboard', InsightsService.dashboard);
router.get('/reports/students', InsightsService.studentsList);
router.get('/reports/class-results/:id', InsightsService.classResults);
router.get('/reports/attendance/:id', InsightsService.attendanceDiary);
router.get('/reports/subject-performance', InsightsService.subjectPerformance);
router.get('/reports/impact', InsightsService.impact);
router.get('/reports/syllabus/:id', InsightsService.syllabus);

// ---- Acadêmico (rotas específicas antes das genéricas) ---------------------------
router.get('/classes/:id/full', AcademicService.classFull);
router.get('/classes/:id/results', AcademicService.results);
router.post('/classes/:id/subjects', AcademicService.addSubject);
router.post('/classes/:id/subjects-from-matrix', AcademicService.subjectsFromMatrix);
router.post('/classes/:id/enrollments', AcademicService.enroll);
router.post('/classes/:id/close', AcademicService.closeClass);
router.post('/classes/:id/reopen', AcademicService.reopenClass);
router.put('/class-subjects/:id', AcademicService.updateSubject);
router.delete('/class-subjects/:id', AcademicService.removeSubject);
router.delete('/enrollments/:id', AcademicService.unenroll);
router.get('/courses/:id/matrix', AcademicService.getMatrix);
router.put('/courses/:id/matrix', AcademicService.saveMatrix);
router.get('/report-card/:id', AcademicService.reportCard);
router.get('/students/:id/enrollments', AcademicService.studentEnrollments);
router.get('/students/:id/transcript', AcademicService.transcript);
router.get('/my', AcademicService.mine);

router.get('/class-subjects', GradebookService.classSubjects);
router.get('/gradebook/:id', GradebookService.gradebook);
router.post('/gradebook/:id/assessments', GradebookService.createAssessment);
router.put('/gradebook/:id/grades', GradebookService.saveGrades);
router.put('/assessments/:id', GradebookService.updateAssessment);
router.delete('/assessments/:id', GradebookService.deleteAssessment);
router.get('/attendance/:id', GradebookService.attendanceOverview);
router.post('/attendance/:csId/lessons', GradebookService.saveLesson);
router.get('/lessons/:id', GradebookService.getLesson);
router.put('/lessons/:id', GradebookService.saveLesson);
router.delete('/lessons/:id', GradebookService.deleteLesson);
router.get('/tutoring/overview', GradebookService.tutoringOverview);

// ---- Administração --------------------------------------------------------------
router.get('/users', UserService.list);
router.post('/users', UserService.create);
router.post('/users/bulk', UserService.bulkFromPeople);
router.put('/users/:id', UserService.update);
router.delete('/users/:id', UserService.remove);
router.post('/users/:id/reset-access', UserService.resetAccess);
router.get('/roles', RoleService.list);
router.post('/roles', RoleService.save);
router.put('/roles/:id', RoleService.save);
router.delete('/roles/:id', RoleService.remove);
router.get('/settings', SettingsService.get);
router.put('/settings/:key', SettingsService.put);
router.get('/audit', AuditService.list);
router.get('/audit/:id', AuditService.get);
router.post('/sus', anyUser(UsabilityService.submitSus));
router.get('/sus/mine', anyUser(UsabilityService.mine));
router.get('/usability/summary', UsabilityService.summary);
router.post('/events', anyUser(UsabilityService.events));

// ---- Cadastros genéricos (alunos, professores, cursos, disciplinas...) -----------
router.get('/options/:entity', async (ctx) => {
  const ids = ctx.query.ids ? String(ctx.query.ids).split(',') : null;
  return listOptions(ctx, ctx.params.entity, String(ctx.query.q || '').slice(0, 60), ids);
});
const repo = (ctx) => {
  if (!ENTITIES[ctx.params.entity]) throw new HttpError(404, 'Cadastro inexistente.');
  return new EntityRepository(ctx.params.entity, ctx);
};
router.get('/e/:entity', (ctx) => repo(ctx).list(ctx.query));
router.get('/e/:entity/:id', (ctx) => repo(ctx).get(toId(ctx.params.id)));
router.post('/e/:entity', (ctx) => repo(ctx).create(ctx.body));
router.put('/e/:entity/:id', (ctx) => repo(ctx).update(toId(ctx.params.id), ctx.body));
router.delete('/e/:entity/:id', (ctx) => repo(ctx).remove(toId(ctx.params.id)));

// =====================================================================
const UNIQUE_LABELS = { cpf: 'CPF', email: 'e-mail', code: 'código', name: 'nome', ra: 'matrícula (RA)' };

function errorPayload(e) {
  if (e instanceof HttpError) return { status: e.status, body: { error: e.message, details: e.details, code: e.details?.code } };
  if (e?.code === '23505') {
    const col = /Key \(([^)]+)\)/.exec(e.detail || '')?.[1]?.split(',')[0]?.trim();
    return { status: 409, body: { error: `Já existe um cadastro com este ${UNIQUE_LABELS[col] || 'valor'}.`, details: { field: col } } };
  }
  if (e?.code === '23503') return { status: 409, body: { error: 'Este registro está ligado a outros dados (turmas, matrículas, notas...) e não pode ser removido ou alterado assim.' } };
  if (['22P02', '22007', '22008', '22003', '23502', '23514'].includes(e?.code)) return { status: 400, body: { error: 'Algum valor enviado é inválido. Confira os campos.' } };
  return null;
}

async function authenticate(ctx, route) {
  const token = ctx.cookies[COOKIE];
  const secret = await getSecret(ctx.db);
  const payload = verifyToken(token, secret);
  if (!payload) throw new HttpError(401, 'Sua sessão expirou. Entre novamente.');
  const user = await loadUser(ctx.db, payload.uid);
  if (!user || !user.active || user.token_version !== payload.tv) throw new HttpError(401, 'Sua sessão expirou. Entre novamente.');
  ctx.user = user;
  ctx.perms = new PermissionSet(user);
  if (user.must_change_password && !route.handler.allowMustChange) {
    throw new HttpError(403, 'Troque sua senha temporária para continuar.', { code: 'must_change_password' });
  }
  // renova a sessão quando passou da metade do tempo (sessão deslizante)
  const hours = Number(ctx.settings.security?.session_hours) || 12;
  const now = Math.floor(Date.now() / 1000);
  if (payload.exp - now < (hours * 3600) / 2) {
    ctx.headers['Set-Cookie'] = sessionCookie(signToken({ uid: user.id, tv: user.token_version }, secret, hours * 3600), hours * 3600, ctx.secure);
  }
}

/** Ponto de entrada: recebe um Request (Web API) e devolve um Response. */
export async function handle(req, platform = {}) {
  const url = new URL(req.url);
  const path = url.pathname.replace(/^\/\.netlify\/functions\/api/, '').replace(/^\/api/, '') || '/';
  const fwdProto = req.headers.get('x-forwarded-proto');
  const ctx = {
    req, method: req.method, path, query: Object.fromEntries(url.searchParams), headers: {},
    cookies: parseCookies(req.headers.get('cookie')),
    ip: platform.ip || req.headers.get('x-nf-client-connection-ip') || req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || null,
    ua: req.headers.get('user-agent'),
    secure: url.protocol === 'https:' || fwdProto === 'https',
    origin: `${fwdProto || url.protocol.replace(':', '')}://${req.headers.get('x-forwarded-host') || url.host}`,
  };
  try {
    if (req.method !== 'GET' && req.method !== 'HEAD' && req.headers.get('x-requested-with') !== 'sanquim') {
      throw forbidden('Requisição bloqueada por segurança (CSRF).');
    }
    const m = router.match(req.method, path);
    if (!m) throw new HttpError(404, 'Rota não encontrada.');
    if (m.methodNotAllowed) throw new HttpError(405, 'Método não permitido.');
    ctx.params = m.params;
    ctx.db = await getDb();
    ctx.settings = await Settings.all(ctx.db);
    if (!['GET', 'HEAD', 'DELETE'].includes(req.method)) {
      const len = Number(req.headers.get('content-length') || 0);
      if (len > 3_000_000) throw new HttpError(413, 'Envio grande demais.');
      const text = await req.text();
      try { ctx.body = text ? JSON.parse(text) : {}; } catch { throw badRequest('JSON inválido.'); }
    }
    if (!m.route.handler.public) await authenticate(ctx, m.route);
    else if (ctx.cookies[COOKIE] && m.route.handler.allowMustChange) await authenticate(ctx, m.route).catch(() => {});
    const result = await m.route.handler(ctx);
    if (result instanceof Response) return result;
    return json(result, 200, ctx.headers);
  } catch (e) {
    const known = errorPayload(e);
    if (known) {
      if (known.status === 403 && ctx.user && known.body.code !== 'must_change_password' && ctx.db) {
        await Audit.log(ctx, { module: 'seguranca', action: 'acesso_negado', summary: `${req.method} ${path}: ${known.body.error}`, success: false });
      }
      const headers = known.status === 401 ? { ...ctx.headers, 'Set-Cookie': `${COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0` } : ctx.headers;
      return json(known.body, known.status, headers);
    }
    console.error('[sanquim] erro', req.method, path, e);
    if (ctx.db) await Audit.log(ctx, { module: 'sistema', action: 'erro', summary: `${req.method} ${path}: ${String(e?.message || e).slice(0, 300)}`, success: false });
    return json({ error: 'Erro interno. A equipe pode consultar os detalhes na auditoria.' }, 500);
  }
}

export { router };
