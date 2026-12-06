// Testes ponta a ponta da API (sem servidor): PGlite em memória + handle().
// Rode com: npm test
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { Database, PGliteAdapter, setDatabase } from '../server/db.mjs';
import { handle } from '../server/app.mjs';
import { GradeCalculator, susScore } from '../server/grading.mjs';

const BASE = 'http://localhost/api';
const PASS = 'Sanquim2026!';

class Client {
  constructor() { this.cookie = ''; }
  async call(method, path, body) {
    const headers = { 'content-type': 'application/json', 'x-requested-with': 'sanquim' };
    if (this.cookie) headers.cookie = this.cookie;
    const res = await handle(new Request(BASE + path, { method, headers, body: body ? JSON.stringify(body) : undefined }));
    const set = res.headers.get('set-cookie');
    if (set) this.cookie = set.split(';')[0].endsWith('=') ? '' : set.split(';')[0];
    const data = await res.json();
    return { status: res.status, data };
  }
  get(p) { return this.call('GET', p); }
  post(p, b) { return this.call('POST', p, b || {}); }
  put(p, b) { return this.call('PUT', p, b || {}); }
  del(p) { return this.call('DELETE', p); }
}

const admin = new Client();
let db;

before(async () => {
  db = new Database(new PGliteAdapter(new PGlite()), 'local');
  await db.migrate();
  setDatabase(db);
});

test('cálculo de médias com recuperação e etapas', () => {
  const calc = new GradeCalculator({ terms: [{ key: 'B1', weight: 1 }, { key: 'B2', weight: 1 }], grading: { mode: 'nota_frequencia' } },
    { min_grade: 6, min_attendance: 75, decimals: 1, grade_max: 10, recovery_rule: 'substitui_se_maior', final_exam: true, final_exam_min_average: 3, final_exam_pass_grade: 5 });
  const a = [
    { id: 1, term_key: 'B1', weight: 2, max_score: 10 }, { id: 2, term_key: 'B1', weight: 1, max_score: 20 },
    { id: 3, term_key: 'B2', weight: 1, max_score: 10 }, { id: 4, term_key: 'B2', weight: 1, max_score: 10, is_recovery: true },
  ];
  const r = calc.compute(a, new Map([[1, 5], [2, 16], [3, 4], [4, 7]]), { total: 40, absences: 4 });
  assert.equal(r.terms.B1.final, 6);       // (5*2 + 8*1)/3 = 6
  assert.equal(r.terms.B2.final, 7);       // recuperação 7 substitui 4
  assert.equal(r.average, 6.5);
  assert.equal(r.attendance, 90);
  assert.equal(r.situation, 'aprovado');
  const low = calc.compute(a, new Map([[1, 2], [2, 6], [3, 3]]), { total: 40, absences: 20 });
  assert.equal(low.situation, 'reprovado_frequencia');
  assert.equal(susScore([5, 1, 5, 1, 5, 1, 5, 1, 5, 1]), 100);
});

test('configuração inicial com dados de demonstração', async () => {
  let r = await admin.get('/public');
  assert.equal(r.status, 200);
  assert.equal(r.data.needs_setup, true);
  r = await admin.post('/setup', { name: 'Hazael Admin', email: 'admin@sanquim.com', password: PASS, demo: true });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.ok(admin.cookie);
  r = await admin.post('/setup', { name: 'Outro', email: 'x@x.com', password: PASS });
  assert.equal(r.status, 403);
  r = await admin.get('/auth/me');
  assert.equal(r.data.is_admin, true);
});

test('proteção CSRF e sessão', async () => {
  const res = await handle(new Request(`${BASE}/e/students`, { method: 'POST', headers: { cookie: admin.cookie, 'content-type': 'application/json' }, body: '{}' }));
  assert.equal(res.status, 403);
  const anon = new Client();
  assert.equal((await anon.get('/e/students')).status, 401);
});

test('painel e listas', async () => {
  const d = await admin.get('/dashboard');
  assert.equal(d.status, 200, JSON.stringify(d.data));
  assert.ok(d.data.staff.byCourse.length >= 5);
  assert.ok(Array.isArray(d.data.staff.risk));
  const s = await admin.get('/e/students?q=silva&size=5');
  assert.equal(s.status, 200);
  const m = await admin.get('/meta');
  assert.ok(m.data.entities.students.fields.length > 10);
});

test('cadastro de aluno: validação, criação, edição, auditoria', async () => {
  let r = await admin.post('/e/students', { name: 'Teste', cpf: '111.111.111-11' });
  assert.equal(r.status, 400);
  r = await admin.post('/e/students', { name: 'João da Silva Teste', cpf: '529.982.247-25', birth_date: '2010-05-04', extra: { cf_transporte: true } });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.match(r.data.ra, /^SQ\d+/);
  assert.equal(r.data.cpf, '52998224725');
  assert.equal(r.data.extra.cf_transporte, true);
  const id = r.data.id;
  r = await admin.post('/e/students', { name: 'Duplicado', cpf: '52998224725' });
  assert.equal(r.status, 409);
  r = await admin.put(`/e/students/${id}`, { status: 'trancado' });
  assert.equal(r.data.status, 'trancado');
  r = await admin.put(`/e/students/${id}`, { status: 'xyz' });
  assert.equal(r.status, 400);
  const a = await admin.get(`/audit?entity=students&entity_id=${id}`);
  assert.ok(a.data.rows.find((x) => x.action === 'editar'));
  r = await admin.del(`/e/students/${id}`);
  assert.equal(r.status, 200);
});

let cs;
test('notas e frequência', async () => {
  const list = await admin.get('/class-subjects?module=notas');
  assert.ok(list.data.length > 20);
  cs = list.data.find((x) => x.class_name.startsWith('1ª série') && x.subject_code === 'MAT');
  const g = await admin.get(`/gradebook/${cs.id}`);
  assert.equal(g.status, 200);
  assert.ok(g.data.assessments.length >= 7);
  const first = g.data.roster[0];
  const prova = g.data.assessments.find((a) => a.name === 'Prova B1');
  let r = await admin.put(`/gradebook/${cs.id}/grades`, { grades: [{ assessment_id: prova.id, enrollment_id: first.enrollment_id, score: 9.5 }] });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  r = await admin.put(`/gradebook/${cs.id}/grades`, { grades: [{ assessment_id: prova.id, enrollment_id: first.enrollment_id, score: 11 }] });
  assert.equal(r.status, 400);
  r = await admin.post(`/gradebook/${cs.id}/assessments`, { term_key: 'B4', name: 'Seminário', weight: 1, max_score: 10 });
  assert.equal(r.status, 200);
  r = await admin.post(`/attendance/${cs.id}/lessons`, { lesson_date: '2026-11-30', term_key: 'B4', lesson_count: 2, topic: 'Funções', records: [{ enrollment_id: first.enrollment_id, present: false }] });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.absents, 1);
  const att = await admin.get(`/attendance/${cs.id}`);
  assert.ok(att.data.lessons.length > 0);
});

test('professor só vê o que é dele', async () => {
  const prof = new Client();
  let r = await prof.post('/auth/login', { login: 'professora@sanquim.demo', password: PASS });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const mine = await prof.get('/class-subjects?module=notas');
  assert.ok(mine.data.length > 0);
  const me = (await prof.get('/auth/me')).data.user;
  const all = (await admin.get('/class-subjects?module=notas')).data;
  const other = all.find((x) => x.teacher_id !== me.teacher_id && !mine.data.find((m) => m.id === x.id));
  r = await prof.get(`/gradebook/${other.id}`);
  assert.equal(r.status, 403);
  r = await prof.get('/e/students?size=200');
  assert.ok(r.data.total < (await admin.get('/e/students?size=1')).data.total);
  r = await prof.get('/users');
  assert.equal(r.status, 403);
  r = await prof.get('/tutoring/overview');
  assert.equal(r.status, 200);
  assert.ok(r.data.rows.length > 0);
  const d = await prof.get('/dashboard');
  assert.ok(d.data.teacher.classSubjects.length > 0);
});

test('aluno: boletim e histórico só dele', async () => {
  const al = new Client();
  await al.post('/auth/login', { login: 'aluno@sanquim.demo', password: PASS });
  const my = await al.get('/my');
  assert.ok(my.data.enrollments.length >= 2);
  const enr = my.data.enrollments[0];
  let r = await al.get(`/report-card/${enr.id}`);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.ok(r.data.subjects.length > 5);
  const t = await al.get(`/students/${my.data.student.id}/transcript`);
  assert.equal(t.status, 200);
  assert.ok(t.data.enrollments.find((e) => e.year_name === '2025' && !e.live));
  r = await al.get(`/students/${my.data.student.id + 1}/transcript`);
  assert.equal(r.status, 403);
  r = await al.get('/e/students');
  assert.equal(r.status, 403);
  const d = await al.get('/dashboard');
  assert.ok(d.data.mine.length > 0);
});

test('perfis, usuários e troca de senha obrigatória', async () => {
  let r = await admin.post('/roles', { name: 'Voluntário leitor', home: 'teacher', permissions: { dashboard: { ver: true }, alunos: { ver: true, escopo: 'proprios' }, inexistente: { ver: true } } });
  assert.equal(r.status, 200);
  assert.equal(r.data.permissions.inexistente, undefined);
  const roles = (await admin.get('/roles')).data;
  const sec = roles.find((x) => x.name === 'Secretaria');
  r = await admin.post('/users', { name: 'Nova Secretária', email: 'nova@sanquim.com', role_id: sec.id });
  assert.ok(r.data.temp_password);
  const u = new Client();
  r = await u.post('/auth/login', { login: 'nova@sanquim.com', password: r.data.temp_password });
  assert.equal(r.status, 200);
  r = await u.get('/e/students');
  assert.equal(r.status, 403);
  assert.equal(r.data.code, 'must_change_password');
  const adminRole = roles.find((x) => x.is_system);
  r = await admin.put(`/roles/${adminRole.id}`, { name: 'x', permissions: {} });
  assert.equal(r.status, 400);
});

test('bloqueio após tentativas erradas', async () => {
  const c = new Client();
  for (let i = 0; i < 5; i++) await c.post('/auth/login', { login: 'secretaria@sanquim.demo', password: 'errada123' });
  const r = await c.post('/auth/login', { login: 'secretaria@sanquim.demo', password: PASS });
  assert.equal(r.status, 423);
});

test('configurações, relatórios, encerramento e SUS', async () => {
  let r = await admin.put('/settings/academic', { min_grade: 5, min_attendance: 75 });
  assert.equal(r.status, 200);
  r = await admin.put('/settings/custom_fields', { students: [{ label: 'Tamanho da camiseta', type: 'select', options: 'P,M,G' }] });
  assert.equal(r.data.students[0].name, 'cf_tamanho_da_camiseta');
  const classes = (await admin.get('/e/classes?size=50')).data.rows;
  const c = classes.find((x) => x.name === '6º ano A – Tarde');
  for (const p of ['/reports/students', `/reports/class-results/${c.id}`, '/reports/subject-performance', '/reports/impact', `/reports/syllabus/${c.course_id}`]) {
    r = await admin.get(`${p}?export=1`);
    assert.equal(r.status, 200, `${p}: ${JSON.stringify(r.data)}`);
  }
  r = await admin.post(`/classes/${c.id}/close`);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  r = await admin.post(`/classes/${c.id}/reopen`);
  assert.equal(r.status, 200);
  r = await admin.post('/sus', { answers: [4, 2, 4, 2, 4, 2, 4, 2, 4, 2] });
  assert.equal(r.data.score, 75);
  r = await admin.get('/usability/summary');
  assert.ok(r.data.sus.n >= 5);
  r = await admin.get('/audit?size=5');
  assert.ok(r.data.total > 20);
});
