// =====================================================================
// Dados de demonstração (opcionais, escolhidos na configuração inicial).
// Cria professores voluntários, alunos fictícios, turmas de 2026, notas,
// frequência, tutorias e uma turma de 2025 já encerrada (para o histórico).
// Todos os nomes são fictícios.
// =====================================================================
import { Settings } from './settings.mjs';
import { closeClassCore } from './services/academic.mjs';

function rng(seed = 20260601) {
  let a = seed;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

async function bulk(db, table, rows, types, chunk = 1500) {
  const cols = Object.keys(types);
  for (let i = 0; i < rows.length; i += chunk) {
    await db.query(
      `INSERT INTO ${table} (${cols.join(', ')}) SELECT ${cols.join(', ')} FROM jsonb_to_recordset($1::jsonb) AS x(${cols.map((c) => `${c} ${types[c]}`).join(', ')})`,
      [JSON.stringify(rows.slice(i, i + chunk))]);
  }
}

const iso = (d) => d.toISOString().slice(0, 10);
const addDays = (s, n) => { const d = new Date(`${s}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return iso(d); };

const TEACHERS = [
  { name: 'Ana Paula Ferreira', bond: 'voluntario', subjects: ['LP', 'LIT', 'RED'], availability: ['Manhã', 'Noite', 'Sábado'], is_preceptor: true, education: 'Licenciatura em Letras' },
  { name: 'Carlos Eduardo Ramos', bond: 'voluntario', subjects: ['MAT', 'FIN'], availability: ['Manhã', 'Tarde', 'Sábado'], is_preceptor: true, education: 'Licenciatura em Matemática' },
  { name: 'Juliana Martins Costa', bond: 'contratado', subjects: ['BIO', 'CIE', 'QUI'], availability: ['Manhã', 'Tarde', 'Noite'], is_preceptor: true, education: 'Ciências Biológicas' },
  { name: 'Rafael Augusto Lima', bond: 'voluntario', subjects: ['FIS', 'MAT'], availability: ['Noite', 'Sábado'], is_preceptor: false, education: 'Engenharia Mecânica' },
  { name: 'Mariana Souza Prado', bond: 'voluntario', subjects: ['HIS', 'FIL', 'SOC'], availability: ['Manhã', 'Noite'], is_preceptor: true, education: 'Licenciatura em História' },
  { name: 'Pe. Lucas Andrade', bond: 'voluntario', subjects: ['FIL', 'PV'], availability: ['Manhã', 'Tarde'], is_preceptor: true, education: 'Filosofia e Teologia' },
  { name: 'Beatriz Oliveira Nunes', bond: 'contratado', subjects: ['GEO', 'HIS'], availability: ['Manhã', 'Tarde', 'Sábado'], is_preceptor: true, education: 'Licenciatura em Geografia' },
  { name: 'Thiago Henrique Alves', bond: 'voluntario', subjects: ['ING'], availability: ['Manhã', 'Tarde', 'Noite'], is_preceptor: false, education: 'Letras – Inglês' },
  { name: 'Fernanda Ribeiro', bond: 'voluntario', subjects: ['ART', 'TEA', 'HART'], availability: ['Tarde', 'Sábado'], is_preceptor: false, education: 'Artes Visuais' },
  { name: 'Gustavo Pereira Santos', bond: 'contratado', subjects: ['EF'], availability: ['Manhã', 'Tarde'], is_preceptor: false, education: 'Educação Física' },
  { name: 'Renata Vieira Campos', bond: 'parceiro', subjects: ['EMP', 'FIN'], availability: ['Noite'], is_preceptor: false, education: 'Administração (parceria ACIMM)' },
  { name: 'Paulo Sérgio Moreira', bond: 'voluntario', subjects: ['TMUS', 'PMUS'], availability: ['Sábado'], is_preceptor: false, education: 'Licenciatura em Música' },
  { name: 'Camila Duarte Rocha', bond: 'voluntario', subjects: ['QUI', 'CIE'], availability: ['Noite', 'Sábado'], is_preceptor: true, education: 'Química' },
  { name: 'Eduardo Tavares', bond: 'voluntario', subjects: ['MAT', 'FIS'], availability: ['Tarde', 'Sábado'], is_preceptor: true, education: 'Licenciatura em Física' },
];

const FIRST = ['Ana', 'Beatriz', 'Bruno', 'Camila', 'Carlos', 'Daniel', 'Davi', 'Eduarda', 'Enzo', 'Felipe', 'Gabriel', 'Gabriela', 'Giovana', 'Guilherme', 'Heitor', 'Helena', 'Isabela', 'Isadora', 'João Pedro', 'Júlia', 'Kauã', 'Larissa', 'Laura', 'Leonardo', 'Letícia', 'Lucas', 'Luiza', 'Manuela', 'Maria Clara', 'Maria Eduarda', 'Matheus', 'Miguel', 'Nicolas', 'Pedro Henrique', 'Rafaela', 'Samuel', 'Sofia', 'Thiago', 'Valentina', 'Vitor', 'Yasmin', 'Arthur', 'Lívia', 'Otávio', 'Pietra', 'Rodrigo', 'Clara', 'Emanuel'];
const LAST = ['Almeida', 'Barbosa', 'Cardoso', 'Carvalho', 'Castro', 'Correia', 'Dias', 'Fernandes', 'Freitas', 'Gomes', 'Lopes', 'Machado', 'Mendes', 'Monteiro', 'Nascimento', 'Pinto', 'Ribeiro', 'Rocha', 'Santana', 'Silva', 'Soares', 'Teixeira', 'Vieira', 'Moraes', 'Batista', 'Campos'];
const CITIES = ['Mogi Mirim', 'Mogi Mirim', 'Mogi Mirim', 'Mogi Mirim', 'Mogi Guaçu', 'Itapira'];
const DISTRICTS = ['Centro', 'Jardim Santa Helena', 'Parque da Imprensa', 'Jardim Guaçu Mirim', 'Vila Dias', 'Jardim Paulista', 'Linda Chaib'];
const SUMMARIES = [
  'Conversamos sobre a rotina de estudos em casa. Combinamos um horário fixo de 1h por dia.',
  'Aluno relatou dificuldade em Matemática. Encaminhado para monitoria de sábado.',
  'Bom momento em casa e na escola. Reforçamos a meta de leitura mensal.',
  'Refletimos sobre responsabilidade e convivência com os colegas.',
  'Falamos sobre o vestibulinho e as opções de curso técnico.',
  'Aluno mais motivado depois da visita ao museu. Metas do bimestre revisadas.',
  'Família presente e participativa. Combinado acompanhamento das tarefas.',
];

export async function seedDemo(db, passwordHash) {
  const r = rng();
  const pick = (arr) => arr[Math.floor(r() * arr.length)];
  const settings = await Settings.all(db, true);
  const subj = Object.fromEntries((await db.query('SELECT id, code FROM subjects')).map((s) => [s.code, s.id]));
  const courses = Object.fromEntries((await db.query('SELECT * FROM courses')).map((c) => [c.code, c]));
  await db.query(`INSERT INTO school_years (name, start_date, end_date, status, is_current) VALUES ('2025', '2025-02-03', '2025-12-12', 'encerrado', false) ON CONFLICT (name) DO NOTHING`);
  const years = Object.fromEntries((await db.query('SELECT id, name FROM school_years')).map((y) => [y.name, y.id]));

  // ---- Professores
  await bulk(db, 'teachers', TEACHERS.map((t, i) => ({
    name: t.name, bond: t.bond, subject_ids: t.subjects.map((c) => subj[c]).filter(Boolean), availability: t.availability,
    is_preceptor: t.is_preceptor, education: t.education, email: `${t.name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z]+/g, '.').replace(/^\.|\.$/g, '')}@voluntarios.sanquim.demo`,
    phone: `(19) 9${String(8100 + i * 37).padStart(4, '0')}-${String(1000 + i * 211).slice(-4)}`, start_date: `20${18 + (i % 7)}-03-01`, active: true,
    extra: { cf_termo_voluntariado: t.bond === 'voluntario' },
  })), { name: 'text', bond: 'text', subject_ids: 'jsonb', availability: 'jsonb', is_preceptor: 'boolean', education: 'text', email: 'text', phone: 'text', start_date: 'date', active: 'boolean', extra: 'jsonb' });
  const teachers = await db.query('SELECT id, name, subject_ids, availability, is_preceptor FROM teachers');
  const tByName = Object.fromEntries(teachers.map((t) => [t.name, t]));
  const preceptors = teachers.filter((t) => t.is_preceptor);

  // ---- Alunos (nomes únicos)
  const names = new Set();
  const students = [];
  const groups = [
    { key: 'f6', n: 12, birth: 2014 }, { key: 'f9', n: 11, birth: 2011 }, { key: 'em1', n: 14, birth: 2010 },
    { key: 'em2', n: 12, birth: 2009 }, { key: 'em3', n: 12, birth: 2008 }, { key: 'pvt', n: 8, birth: 2011 },
    { key: 'pve', n: 9, birth: 2006 }, { key: 'emp', n: 10, birth: 1995 }, { key: 'art', n: 9, birth: 1990 },
  ];
  for (const g of groups) {
    for (let i = 0; i < g.n; i++) {
      let name;
      do { name = `${pick(FIRST)} ${pick(LAST)} ${pick(LAST)}`; } while (names.has(name));
      names.add(name);
      const city = pick(CITIES);
      const minor = g.birth > 2007;
      students.push({
        group: g.key, name, birth_date: `${g.birth + (r() < 0.3 ? 1 : 0)}-${String(1 + Math.floor(r() * 12)).padStart(2, '0')}-${String(1 + Math.floor(r() * 27)).padStart(2, '0')}`,
        phone: `(19) 9${String(Math.floor(r() * 9000) + 1000)}-${String(Math.floor(r() * 9000) + 1000)}`,
        city, state: 'SP', district: pick(DISTRICTS), street: `Rua ${pick(LAST)}`, number: String(10 + Math.floor(r() * 900)),
        guardian_name: minor ? `${pick(['Maria', 'Rosana', 'Cláudia', 'José', 'Antônio', 'Patrícia', 'Sandra', 'Marcos'])} ${name.split(' ').slice(-1)[0]}` : null,
        guardian_relation: minor ? pick(['Mãe', 'Mãe', 'Pai', 'Avó/Avô']) : 'O próprio aluno',
        guardian_phone: minor ? `(19) 9${String(Math.floor(r() * 9000) + 1000)}-${String(Math.floor(r() * 9000) + 1000)}` : null,
        status: 'ativo', lgpd_consent: r() < 0.9, ability: 4.5 + r() * 5, assiduity: r() < 0.08 ? 0.3 : 0.02 + r() * 0.1,
        extra: { cf_transporte: r() < 0.3, cf_cadunico: r() < 0.45, cf_como_conheceu: pick(['Igreja', 'Indicação de amigo', 'Redes sociais', 'Escola']) },
      });
    }
  }
  await bulk(db, 'students', students.map(({ group, ability, assiduity, ...s }) => s), {
    name: 'text', birth_date: 'date', phone: 'text', city: 'text', state: 'text', district: 'text', street: 'text', number: 'text',
    guardian_name: 'text', guardian_relation: 'text', guardian_phone: 'text', status: 'text', lgpd_consent: 'boolean', extra: 'jsonb',
  });
  const prefix = settings.academic.ra_prefix || 'SQ';
  await db.query(`UPDATE students SET ra = $1 || '2026' || lpad(id::text, $2, '0') WHERE ra IS NULL`, [prefix, Number(settings.academic.ra_digits) || 5]);
  const sRows = await db.query('SELECT id, name FROM students');
  const sid = Object.fromEntries(sRows.map((s) => [s.name, s.id]));
  for (const s of students) s.id = sid[s.name];
  const byGroup = (k) => students.filter((s) => s.group === k);

  // preceptor para alunos do fundamental e do ensino médio
  const tutees = students.filter((s) => ['f6', 'f9', 'em1', 'em2', 'em3'].includes(s.group));
  tutees.forEach((s, i) => { s.preceptor_id = preceptors[i % preceptors.length].id; });
  await db.query(
    `UPDATE students s SET preceptor_id = x.pid FROM jsonb_to_recordset($1::jsonb) AS x(id bigint, pid bigint) WHERE s.id = x.id`,
    [JSON.stringify(tutees.map((s) => ({ id: s.id, pid: s.preceptor_id })))]);

  // ---- Turmas
  const CLASSES = [
    { name: '6º ano A – Tarde', course: 'FUND2', year: '2026', level: '6º ano', shift: 'Tarde', room: 'Sala 2', capacity: 25, groups: ['f6'], home: 'Eduardo Tavares' },
    { name: '9º ano A – Tarde', course: 'FUND2', year: '2026', level: '9º ano', shift: 'Tarde', room: 'Sala 3', capacity: 25, groups: ['f9'], home: 'Beatriz Oliveira Nunes' },
    { name: '1ª série A – Manhã', course: 'EM', year: '2026', level: '1ª série', shift: 'Manhã', room: 'Sala 4', capacity: 30, groups: ['em1'], home: 'Ana Paula Ferreira' },
    { name: '2ª série A – Manhã', course: 'EM', year: '2026', level: '2ª série', shift: 'Manhã', room: 'Sala 5', capacity: 30, groups: ['em2'], home: 'Mariana Souza Prado' },
    { name: '3ª série B – Noite', course: 'EM', year: '2026', level: '3ª série', shift: 'Noite', room: 'Sala 4', capacity: 30, groups: ['em3'], home: 'Camila Duarte Rocha' },
    { name: 'Pré-Vestibulinho – Sábado', course: 'PVTINHO', year: '2026', level: 'Turma única', shift: 'Sábado', room: 'Salão paroquial', capacity: 40, groups: ['pvt', 'f9'], home: 'Carlos Eduardo Ramos' },
    { name: 'Pré-Vestibular – Noite', course: 'PVEST', year: '2026', level: 'Extensivo', shift: 'Noite', room: 'Sala 6', capacity: 40, groups: ['pve', 'em3'], home: 'Rafael Augusto Lima' },
    { name: 'Empreendedorismo – Noite', course: 'EMPREEND', year: '2026', level: 'Turma única', shift: 'Noite', room: 'Sala 1', capacity: 20, groups: ['emp'], home: 'Renata Vieira Campos' },
    { name: 'História da Arte – Sábado', course: 'HARTE', year: '2026', level: 'Turma única', shift: 'Sábado', room: 'Sala 1', capacity: 25, groups: ['art'], home: 'Fernanda Ribeiro' },
    { name: '1ª série A – Manhã (2025)', course: 'EM', year: '2025', level: '1ª série', shift: 'Manhã', room: 'Sala 4', capacity: 30, groups: ['em2'], home: 'Ana Paula Ferreira', closeAfter: true },
  ];
  await bulk(db, 'classes', CLASSES.map((c) => ({
    name: c.name, course_id: courses[c.course].id, school_year_id: years[c.year], level: c.level, shift: c.shift, room: c.room,
    capacity: c.capacity, homeroom_teacher_id: tByName[c.home]?.id ?? null,
    schedule: { Manhã: 'Segunda a sexta, 7h30 às 12h10', Tarde: 'Segunda a sexta, 13h às 17h30', Noite: 'Segunda a sexta, 19h às 22h30', Sábado: 'Sábados, 8h às 12h' }[c.shift],
  })), { name: 'text', course_id: 'bigint', school_year_id: 'bigint', level: 'text', shift: 'text', room: 'text', capacity: 'int', homeroom_teacher_id: 'bigint', schedule: 'text' });
  const cRows = await db.query('SELECT id, name FROM classes');
  for (const c of CLASSES) c.id = cRows.find((x) => x.name === c.name).id;

  // disciplinas de cada turma pela matriz + professor sugerido
  const load = new Map();
  const csRows = [];
  for (const c of CLASSES) {
    const matrix = await db.query('SELECT subject_id, workload_hours FROM course_subjects WHERE course_id = $1 AND level = $2 ORDER BY position', [courses[c.course].id, c.level]);
    for (const m of matrix) {
      const cands = teachers.filter((t) => (t.subject_ids || []).includes(m.subject_id));
      cands.sort((a, b) => (Number(b.availability.includes(c.shift)) - Number(a.availability.includes(c.shift))) || ((load.get(a.id) || 0) - (load.get(b.id) || 0)));
      const t = cands[0];
      if (t) load.set(t.id, (load.get(t.id) || 0) + 1);
      csRows.push({ class_id: c.id, subject_id: m.subject_id, teacher_id: t?.id ?? null, workload_hours: m.workload_hours });
    }
  }
  await bulk(db, 'class_subjects', csRows, { class_id: 'bigint', subject_id: 'bigint', teacher_id: 'bigint', workload_hours: 'int' });
  const csAll = await db.query('SELECT id, class_id, subject_id FROM class_subjects');

  // ---- Matrículas
  const amount = { FUND2: 280, EM: 350, PVTINHO: 180, PVEST: 220, EMPREEND: 0, HARTE: 0 };
  const enrRows = [];
  for (const c of CLASSES) {
    const members = c.groups.flatMap((g) => byGroup(g)).slice(0, c.capacity);
    for (const s of members) {
      const free = !amount[c.course];
      const roll = r();
      enrRows.push({
        student_id: s.id, class_id: c.id, enrolled_at: c.year === '2025' ? '2025-02-03' : '2026-02-02',
        status: 'cursando', material_status: free ? 'isento' : roll < 0.6 ? 'pago' : roll < 0.82 ? 'isento' : roll < 0.92 ? 'parcial' : 'pendente',
        material_amount: free ? 0 : amount[c.course],
      });
    }
  }
  await bulk(db, 'enrollments', enrRows, { student_id: 'bigint', class_id: 'bigint', enrolled_at: 'date', status: 'text', material_status: 'text', material_amount: 'numeric' });
  const enrAll = await db.query('SELECT id, student_id, class_id FROM enrollments');
  const sById = new Map(students.map((s) => [s.id, s]));

  // ---- Avaliações, notas, aulas e frequência
  const termDates = {
    2026: { B1: '2026-02-09', B2: '2026-04-27', B3: '2026-08-03', B4: '2026-10-05', C1: '2026-03-07', C2: '2026-05-09', C3: '2026-08-15', C4: '2026-10-17', M1: '2026-03-02', M2: '2026-08-03' },
    2025: { B1: '2025-02-10', B2: '2025-04-28', B3: '2025-08-04', B4: '2025-10-06' },
  };
  const assessments = [];
  const lessons = [];
  for (const c of CLASSES) {
    const course = courses[c.course];
    const mode = course.grading?.mode || 'nota_frequencia';
    const dates = termDates[c.year];
    const past = c.year === '2025';
    for (const cs of csAll.filter((x) => x.class_id === c.id)) {
      for (const t of course.terms) {
        const start = dates[t.key];
        if (!start) continue;
        if (!past && start > '2026-12-06') continue;
        if (mode === 'nota_frequencia') {
          assessments.push({ class_subject_id: cs.id, term_key: t.key, name: `Prova ${t.key}`, kind: 'prova', weight: 2, max_score: 10, applied_on: addDays(start, 40), is_recovery: false });
          assessments.push({ class_subject_id: cs.id, term_key: t.key, name: `Trabalho ${t.key}`, kind: 'trabalho', weight: 1, max_score: 10, applied_on: addDays(start, 30), is_recovery: false });
          if (t.key === 'B2') assessments.push({ class_subject_id: cs.id, term_key: t.key, name: 'Recuperação B2', kind: 'recuperacao', weight: 1, max_score: 10, applied_on: addDays(start, 55), is_recovery: true });
        } else if (mode === 'acompanhamento' && t.key !== 'C4') {
          assessments.push({ class_subject_id: cs.id, term_key: t.key, name: `Simulado ${t.key.slice(1)}`, kind: 'simulado', weight: 1, max_score: 10, applied_on: addDays(start, 50), is_recovery: false });
        }
        const nLessons = mode === 'frequencia' ? 4 : 2;
        for (let k = 0; k < nLessons; k++) {
          const d = addDays(start, 7 + k * 14);
          if (!past && d > '2026-12-05') continue;
          lessons.push({ class_subject_id: cs.id, lesson_date: d, term_key: t.key, lesson_count: 2, topic: `Aula ${k + 1} – ${t.name}` });
        }
      }
    }
  }
  await bulk(db, 'assessments', assessments, { class_subject_id: 'bigint', term_key: 'text', name: 'text', kind: 'text', weight: 'numeric', max_score: 'numeric', applied_on: 'date', is_recovery: 'boolean' });
  await bulk(db, 'lessons', lessons, { class_subject_id: 'bigint', lesson_date: 'date', term_key: 'text', lesson_count: 'int', topic: 'text' });
  const aAll = await db.query('SELECT a.id, a.class_subject_id, a.term_key, a.name, a.is_recovery, cs.class_id FROM assessments a JOIN class_subjects cs ON cs.id = a.class_subject_id');
  const lAll = await db.query('SELECT l.id, l.class_subject_id, cs.class_id FROM lessons l JOIN class_subjects cs ON cs.id = l.class_subject_id');

  const enrByClass = new Map();
  for (const e of enrAll) { if (!enrByClass.has(e.class_id)) enrByClass.set(e.class_id, []); enrByClass.get(e.class_id).push(e); }
  const grades = [];
  const clamp = (v) => Math.max(0, Math.min(10, Math.round(v * 2) / 2));
  for (const a of aAll) {
    const pendingB4 = a.term_key === 'B4' && a.name.startsWith('Trabalho') && !CLASSES.find((c) => c.id === a.class_id).closeAfter;
    if (pendingB4) continue; // trabalho do 4º bimestre ainda não lançado (mostra pendência)
    for (const e of enrByClass.get(a.class_id) || []) {
      const s = sById.get(e.student_id);
      const base = s.ability + (r() - 0.5) * 3;
      if (a.is_recovery) {
        if (s.ability < 6.2) grades.push({ assessment_id: a.id, enrollment_id: e.id, score: clamp(base + 1.5) });
        continue;
      }
      grades.push({ assessment_id: a.id, enrollment_id: e.id, score: clamp(base) });
    }
  }
  await bulk(db, 'grades', grades, { assessment_id: 'bigint', enrollment_id: 'bigint', score: 'numeric' }, 3000);

  const att = [];
  for (const l of lAll) {
    for (const e of enrByClass.get(l.class_id) || []) {
      const s = sById.get(e.student_id);
      const absent = r() < s.assiduity;
      att.push({ lesson_id: l.id, enrollment_id: e.id, present: !absent, justified: absent && r() < 0.25 });
    }
  }
  await bulk(db, 'attendance', att, { lesson_id: 'bigint', enrollment_id: 'bigint', present: 'boolean', justified: 'boolean' }, 4000);

  // ---- Tutoria mensal e reuniões com a família
  const tut = [];
  const TOPICS = ['familia', 'valores', 'estudos', 'metas', 'convivencia', 'emocional', 'vestibular'];
  for (const s of tutees) {
    const lastMonth = r() < 0.2 ? 9 : r() < 0.1 ? 10 : 11; // alguns ficam "atrasados"
    for (let m = 2; m <= lastMonth; m++) {
      if (m < lastMonth && r() < 0.12) continue;
      const day = m === 11 ? 12 + Math.floor(r() * 14) : 5 + Math.floor(r() * 18);
      const date = `2026-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      tut.push({
        student_id: s.id, preceptor_id: s.preceptor_id, session_date: date, kind: 'tutoria',
        topics: [pick(TOPICS), pick(TOPICS)].filter((v, i, a) => a.indexOf(v) === i), summary: pick(SUMMARIES),
        goals: pick(['Estudar 1h por dia com cronograma.', 'Entregar todas as tarefas da semana.', 'Ler um livro por mês.', 'Fazer 2 simulados por mês.', 'Participar da monitoria de sábado.']),
        next_date: m === lastMonth && lastMonth === 11 ? '2026-12-14' : null, confidential: r() < 0.05,
      });
    }
    for (const date of ['2026-03-21', '2026-08-22']) {
      tut.push({ student_id: s.id, preceptor_id: s.preceptor_id, session_date: date, kind: 'reuniao_familia', topics: ['familia', 'estudos'],
        summary: 'Reunião com a família para acompanhar o desenvolvimento e alinhar combinados.', goals: 'Acompanhar a agenda de estudos em casa.',
        attendees: s.guardian_name ? `${s.guardian_name} (${s.guardian_relation})` : 'Aluno', next_date: null, confidential: false });
    }
  }
  await bulk(db, 'tutoring_sessions', tut, { student_id: 'bigint', preceptor_id: 'bigint', session_date: 'date', kind: 'text', topics: 'jsonb', summary: 'text', goals: 'text', attendees: 'text', next_date: 'date', confidential: 'boolean' });

  // ---- Turma de 2025 encerrada (alimenta o histórico escolar)
  for (const c of CLASSES.filter((x) => x.closeAfter)) await closeClassCore({ db, settings }, c.id);

  // ---- Usuários de demonstração (mesma senha do administrador)
  const roles = Object.fromEntries((await db.query('SELECT id, name FROM roles')).map((x) => [x.name, x.id]));
  const demoStudent = byGroup('em2')[0];
  const demoTeacher = tByName['Ana Paula Ferreira'];
  await bulk(db, 'users', [
    { name: 'Secretaria (demonstração)', email: 'secretaria@sanquim.demo', role_id: roles['Secretaria'], teacher_id: null, student_id: null, password_hash: passwordHash },
    { name: 'Coordenação (demonstração)', email: 'coordenacao@sanquim.demo', role_id: roles['Coordenação pedagógica'], teacher_id: null, student_id: null, password_hash: passwordHash },
    { name: `${demoTeacher.name} (demonstração)`, email: 'professora@sanquim.demo', role_id: roles['Professor'], teacher_id: demoTeacher.id, student_id: null, password_hash: passwordHash },
    { name: `${demoStudent.name} (demonstração)`, email: 'aluno@sanquim.demo', role_id: roles['Aluno'], teacher_id: null, student_id: demoStudent.id, password_hash: passwordHash },
  ], { name: 'text', email: 'text', role_id: 'bigint', teacher_id: 'bigint', student_id: 'bigint', password_hash: 'text' });

  // ---- Algumas respostas SUS e sessões de teste (exemplo do método da equipe)
  await bulk(db, 'sus_responses', [
    { role_name: 'Secretaria', answers: [5, 1, 4, 2, 5, 1, 5, 1, 4, 2], score: 90, comment: 'Matricular ficou rápido.' },
    { role_name: 'Professor', answers: [4, 2, 4, 2, 4, 2, 4, 2, 4, 2], score: 75, comment: 'Lançar notas pelo celular ajudou.' },
    { role_name: 'Aluno', answers: [4, 1, 5, 1, 4, 2, 5, 1, 5, 1], score: 92.5, comment: null },
    { role_name: 'Professor', answers: [3, 2, 4, 3, 4, 2, 4, 2, 3, 3], score: 65, comment: 'Demorei para achar a frequência.' },
  ], { role_name: 'text', answers: 'jsonb', score: 'numeric', comment: 'text' });
  await bulk(db, 'usability_sessions', [
    { session_date: '2026-05-20', participant: 'Participante 01', profile: 'Administrativo', task: 'Cadastrar um aluno', duration_seconds: 142, success: true, errors: 1, notes: 'Procurou o CEP antes do nome.' },
    { session_date: '2026-05-20', participant: 'Participante 02', profile: 'Professor', task: 'Lançar notas de uma prova', duration_seconds: 95, success: true, errors: 0, notes: null },
    { session_date: '2026-05-20', participant: 'Participante 03', profile: 'Professor', task: 'Registrar a frequência do dia', duration_seconds: 210, success: false, errors: 3, notes: 'Não encontrou o menu Frequência.' },
    { session_date: '2026-05-20', participant: 'Participante 04', profile: 'Aluno', task: 'Consultar o boletim', duration_seconds: 38, success: true, errors: 0, notes: null },
  ], { session_date: 'date', participant: 'text', profile: 'text', task: 'text', duration_seconds: 'int', success: 'boolean', errors: 'int', notes: 'text' });
}
