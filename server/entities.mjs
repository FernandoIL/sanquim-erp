// =====================================================================
// Definição dos cadastros (entidades). É a "fonte da verdade" para:
//   - a API genérica (listar, filtrar, criar, editar, excluir, auditar)
//   - as telas de lista e formulário no front-end (recebidas via /api/meta)
//
// PARA PERSONALIZAR:
//   - Campo novo SEM mexer no banco: use "Configurações > Campos personalizados".
//   - Campo novo COM coluna no banco: crie uma migração (ALTER TABLE ... ADD COLUMN)
//     e adicione o campo aqui. O formulário e a lista se ajustam sozinhos.
//
// Tipos de campo: text, textarea, markdown, email, phone, cpf, cep, uf, date,
// number, integer, money, boolean, select, multiselect, tags, ref, multiref, color.
// =====================================================================
import { badRequest } from './http.mjs';
import { DEFAULT_TERMS } from './defaults.mjs';

// ---- trechos de SQL para o escopo "próprios" ------------------------------
const teacherClassIds = (P, tid) =>
  `(SELECT cs.class_id FROM class_subjects cs WHERE cs.teacher_id = ${P(tid)}
    UNION SELECT c.id FROM classes c WHERE c.homeroom_teacher_id = ${P(tid)})`;

/** Alunos visíveis para o usuário com escopo "próprios". */
export function studentScopeSql(ctx, P, alias = 't') {
  const u = ctx.user;
  if (u.student_id) return `${alias}.id = ${P(u.student_id)}`;
  if (u.teacher_id) {
    return `(${alias}.preceptor_id = ${P(u.teacher_id)} OR EXISTS (SELECT 1 FROM enrollments e WHERE e.student_id = ${alias}.id AND e.class_id IN ${teacherClassIds(P, u.teacher_id)}))`;
  }
  return 'false';
}

/** Turmas visíveis para o usuário com escopo "próprios". */
export function classScopeSql(ctx, P, alias = 't') {
  const u = ctx.user;
  if (u.teacher_id) return `${alias}.id IN ${teacherClassIds(P, u.teacher_id)}`;
  if (u.student_id) return `EXISTS (SELECT 1 FROM enrollments e WHERE e.class_id = ${alias}.id AND e.student_id = ${P(u.student_id)})`;
  return 'false';
}

const sec = (name) => ({ section: name });

export const ENTITIES = {
  // -------------------------------------------------------------------------
  students: {
    table: 'students', module: 'alunos', label: 'Aluno', plural: 'Alunos', icon: 'users',
    title: 'name', defaultSort: 'name', detail: true, customFields: 'students', auditReads: true,
    joins: 'LEFT JOIN teachers pr ON pr.id = t.preceptor_id',
    fields: [
      { name: 'ra', label: 'Matrícula (RA)', type: 'text', list: true, search: true, readonly: true, help: 'Gerado automaticamente.', ...sec('Identificação') },
      { name: 'name', label: 'Nome completo', type: 'text', required: true, list: true, search: true, sort: true, col: 2, ...sec('Identificação') },
      { name: 'social_name', label: 'Nome social', type: 'text', ...sec('Identificação') },
      { name: 'birth_date', label: 'Data de nascimento', type: 'date', sort: true, ...sec('Identificação') },
      { name: 'cpf', label: 'CPF', type: 'cpf', search: true, ...sec('Identificação') },
      { name: 'rg', label: 'RG', type: 'text', ...sec('Identificação') },
      { name: 'status', label: 'Situação', type: 'select', options: 'list:student_status', required: true, default: 'ativo', list: true, filter: true, badge: true, ...sec('Identificação') },
      { name: 'email', label: 'E-mail', type: 'email', search: true, ...sec('Contato e endereço') },
      { name: 'phone', label: 'Telefone / WhatsApp', type: 'phone', list: true, ...sec('Contato e endereço') },
      { name: 'cep', label: 'CEP', type: 'cep', help: 'Preenche o endereço automaticamente.', ...sec('Contato e endereço') },
      { name: 'street', label: 'Rua', type: 'text', col: 2, ...sec('Contato e endereço') },
      { name: 'number', label: 'Número', type: 'text', ...sec('Contato e endereço') },
      { name: 'complement', label: 'Complemento', type: 'text', ...sec('Contato e endereço') },
      { name: 'district', label: 'Bairro', type: 'text', ...sec('Contato e endereço') },
      { name: 'city', label: 'Cidade', type: 'text', default: 'Mogi Mirim', ...sec('Contato e endereço') },
      { name: 'state', label: 'UF', type: 'uf', default: 'SP', ...sec('Contato e endereço') },
      { name: 'guardian_name', label: 'Nome do responsável', type: 'text', search: true, col: 2, ...sec('Responsável') },
      { name: 'guardian_relation', label: 'Parentesco', type: 'select', options: 'list:guardian_relation', ...sec('Responsável') },
      { name: 'guardian_phone', label: 'Telefone do responsável', type: 'phone', ...sec('Responsável') },
      { name: 'guardian_email', label: 'E-mail do responsável', type: 'email', ...sec('Responsável') },
      { name: 'guardian_cpf', label: 'CPF do responsável', type: 'cpf', ...sec('Responsável') },
      { name: 'preceptor_id', label: 'Preceptor(a)', type: 'ref', ref: 'teachers', filter: true, help: 'Professor que faz a tutoria individual mensal do aluno.', ...sec('Acompanhamento personalizado') },
      { name: 'preceptor_name', label: 'Preceptor(a)', virtual: true, expr: 'pr.name', list: true, sort: true },
      { name: 'origin_school', label: 'Escola de origem', type: 'text', ...sec('Acompanhamento personalizado') },
      { name: 'special_needs', label: 'Necessidades específicas', type: 'textarea', help: 'Laudos, adaptações, alergias ou cuidados.', ...sec('Acompanhamento personalizado') },
      { name: 'notes', label: 'Observações', type: 'textarea', ...sec('Acompanhamento personalizado') },
      { name: 'lgpd_consent', label: 'Termo de consentimento LGPD assinado', type: 'boolean', ...sec('Acompanhamento personalizado') },
      { name: 'current_classes', label: 'Turma atual', virtual: true, list: true,
        expr: `(SELECT string_agg(c.name, ', ' ORDER BY c.name) FROM enrollments e JOIN classes c ON c.id = e.class_id WHERE e.student_id = t.id AND e.status IN ('cursando','recuperacao'))` },
    ],
    filters: {
      class_id: (v, P) => `EXISTS (SELECT 1 FROM enrollments e WHERE e.student_id = t.id AND e.class_id = ${P(Number(v))})`,
      course_id: (v, P) => `EXISTS (SELECT 1 FROM enrollments e JOIN classes c ON c.id = e.class_id WHERE e.student_id = t.id AND c.course_id = ${P(Number(v))} AND e.status IN ('cursando','recuperacao'))`,
      no_class: (v) => (v === '1' ? `NOT EXISTS (SELECT 1 FROM enrollments e WHERE e.student_id = t.id AND e.status IN ('cursando','recuperacao'))` : null),
    },
    scope: studentScopeSql,
    async afterWrite(ctx, row) {
      if (row.ra) return;
      const a = ctx.settings.academic;
      const year = new Date().getFullYear();
      const ra = `${a.ra_prefix || ''}${year}${String(row.id).padStart(a.ra_digits || 5, '0')}`;
      await ctx.db.query('UPDATE students SET ra = $1 WHERE id = $2', [ra, row.id]);
      row.ra = ra;
    },
  },

  // -------------------------------------------------------------------------
  teachers: {
    table: 'teachers', module: 'professores', label: 'Professor(a)', plural: 'Professores e voluntários', icon: 'graduation-cap',
    title: 'name', defaultSort: 'name', detail: true, customFields: 'teachers',
    fields: [
      { name: 'name', label: 'Nome completo', type: 'text', required: true, list: true, search: true, sort: true, col: 2, ...sec('Dados pessoais') },
      { name: 'cpf', label: 'CPF', type: 'cpf', ...sec('Dados pessoais') },
      { name: 'email', label: 'E-mail', type: 'email', list: true, search: true, ...sec('Dados pessoais') },
      { name: 'phone', label: 'Telefone / WhatsApp', type: 'phone', ...sec('Dados pessoais') },
      { name: 'bond', label: 'Vínculo', type: 'select', options: 'list:teacher_bond', required: true, default: 'voluntario', list: true, filter: true, badge: true, ...sec('Atuação') },
      { name: 'start_date', label: 'Início no Sanquim', type: 'date', ...sec('Atuação') },
      { name: 'subject_ids', label: 'Disciplinas que leciona', type: 'multiref', ref: 'subjects', col: 2, ...sec('Atuação') },
      { name: 'availability', label: 'Disponibilidade', type: 'multiselect', options: 'list:shifts', ...sec('Atuação') },
      { name: 'is_preceptor', label: 'Atua como preceptor(a) / tutor(a)', type: 'boolean', filter: true, ...sec('Atuação') },
      { name: 'education', label: 'Formação', type: 'text', col: 2, ...sec('Atuação') },
      { name: 'bio', label: 'Mini currículo', type: 'textarea', col: 3, ...sec('Atuação') },
      { name: 'active', label: 'Ativo', type: 'boolean', default: true, filter: true, list: true, ...sec('Atuação') },
      { name: 'open_classes', label: 'Turmas abertas', virtual: true, list: true, sort: true,
        expr: `(SELECT count(DISTINCT cs.class_id)::int FROM class_subjects cs JOIN classes c ON c.id = cs.class_id WHERE cs.teacher_id = t.id AND c.status = 'aberta')` },
      { name: 'tutees', label: 'Tutorados', virtual: true, list: true,
        expr: `(SELECT count(*)::int FROM students s WHERE s.preceptor_id = t.id AND s.status = 'ativo')` },
    ],
    filters: {
      subject_id: (v, P) => `t.subject_ids @> ${P(JSON.stringify([Number(v)]))}::jsonb`,
    },
  },

  // -------------------------------------------------------------------------
  courses: {
    table: 'courses', module: 'cursos', label: 'Curso', plural: 'Cursos', icon: 'library',
    title: 'name', defaultSort: 'name', detail: true,
    fields: [
      { name: 'code', label: 'Código', type: 'text', required: true, list: true, search: true, maxLength: 20 },
      { name: 'name', label: 'Nome do curso', type: 'text', required: true, list: true, search: true, sort: true, col: 2 },
      { name: 'kind', label: 'Tipo', type: 'select', options: 'list:course_kind', required: true, default: 'regular', list: true, filter: true },
      { name: 'levels', label: 'Séries / etapas', type: 'tags', help: 'Ex.: 1ª série, 2ª série. Tecle Enter para adicionar.', col: 2 },
      { name: 'shifts', label: 'Turnos', type: 'multiselect', options: 'list:shifts' },
      { name: 'target', label: 'Público-alvo', type: 'text', col: 2 },
      { name: 'duration', label: 'Duração', type: 'text' },
      { name: 'description', label: 'Descrição', type: 'textarea', col: 3 },
      { name: 'is_free', label: 'Gratuito (aluno paga só o material)', type: 'boolean', default: true },
      { name: 'color', label: 'Cor nos gráficos', type: 'color', default: '#2C7A7A' },
      { name: 'active', label: 'Ativo', type: 'boolean', default: true, list: true, filter: true },
      { name: 'terms', label: 'Etapas de avaliação', type: 'terms', hidden: true },
      { name: 'grading', label: 'Regras de avaliação', type: 'grading', hidden: true },
      { name: 'open_classes', label: 'Turmas abertas', virtual: true, list: true,
        expr: `(SELECT count(*)::int FROM classes c WHERE c.course_id = t.id AND c.status = 'aberta')` },
      { name: 'subjects_count', label: 'Disciplinas na matriz', virtual: true, list: true,
        expr: `(SELECT count(DISTINCT subject_id)::int FROM course_subjects x WHERE x.course_id = t.id)` },
    ],
    validate(data) {
      if (data.terms !== undefined) {
        const terms = typeof data.terms === 'string' ? JSON.parse(data.terms) : data.terms;
        if (!Array.isArray(terms) || terms.length === 0 || terms.length > 12) throw badRequest('Informe de 1 a 12 etapas de avaliação.');
        const keys = new Set();
        const clean = terms.map((t, i) => {
          const key = String(t.key || `E${i + 1}`).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
          if (!key || key === 'RF' || keys.has(key)) throw badRequest(`Código de etapa inválido ou repetido: ${key || '(vazio)'}.`);
          keys.add(key);
          const weight = Number(t.weight ?? 1);
          if (!Number.isFinite(weight) || weight < 0 || weight > 100) throw badRequest('Peso da etapa inválido.');
          return { key, name: String(t.name || key).slice(0, 60), weight };
        });
        data.terms = JSON.stringify(clean);
      }
      if (data.grading !== undefined) {
        const g = typeof data.grading === 'string' ? JSON.parse(data.grading) : (data.grading || {});
        const out = { mode: ['nota_frequencia', 'frequencia', 'acompanhamento'].includes(g.mode) ? g.mode : 'nota_frequencia' };
        for (const k of ['min_grade', 'min_attendance']) if (g[k] !== '' && g[k] != null && Number.isFinite(Number(g[k]))) out[k] = Number(g[k]);
        if (['substitui_se_maior', 'media_se_maior', 'nenhuma'].includes(g.recovery_rule)) out.recovery_rule = g.recovery_rule;
        if (typeof g.final_exam === 'boolean') out.final_exam = g.final_exam;
        data.grading = JSON.stringify(out);
      }
    },
    async prepare(ctx, data, existing) {
      if (existing) return;
      // curso novo: etapas e regra padrão conforme o tipo
      const kind = data.kind || 'regular';
      if (!data.terms) data.terms = JSON.stringify(DEFAULT_TERMS[kind === 'preparatorio' ? 'ciclos' : kind === 'livre' ? 'modulos' : 'bimestral']);
      if (!data.grading) data.grading = JSON.stringify({ mode: kind === 'preparatorio' ? 'acompanhamento' : kind === 'livre' ? 'frequencia' : 'nota_frequencia' });
    },
    async canDelete(ctx, row) {
      const n = await ctx.db.value('SELECT count(*)::int FROM classes WHERE course_id = $1', [row.id]);
      if (n > 0) throw badRequest('Este curso tem turmas. Desative-o em vez de excluir.');
    },
  },

  // -------------------------------------------------------------------------
  subjects: {
    table: 'subjects', module: 'disciplinas', label: 'Disciplina', plural: 'Disciplinas e ementas', icon: 'book-open',
    title: 'name', defaultSort: 'name', detail: true,
    fields: [
      { name: 'code', label: 'Código', type: 'text', required: true, list: true, search: true, maxLength: 20, ...sec('Identificação') },
      { name: 'name', label: 'Nome', type: 'text', required: true, list: true, search: true, sort: true, col: 2, ...sec('Identificação') },
      { name: 'area', label: 'Área do conhecimento', type: 'select', options: 'list:knowledge_areas', list: true, filter: true, ...sec('Identificação') },
      { name: 'workload_hours', label: 'Carga horária anual (h)', type: 'integer', min: 0, max: 2000, list: true, ...sec('Identificação') },
      { name: 'active', label: 'Ativa', type: 'boolean', default: true, filter: true, ...sec('Identificação') },
      { name: 'syllabus', label: 'Ementa', type: 'markdown', col: 3, ...sec('Plano de ensino') },
      { name: 'objectives', label: 'Objetivos', type: 'markdown', col: 3, ...sec('Plano de ensino') },
      { name: 'program', label: 'Conteúdo programático', type: 'markdown', col: 3, ...sec('Plano de ensino') },
      { name: 'methodology', label: 'Metodologia', type: 'markdown', col: 3, ...sec('Plano de ensino') },
      { name: 'evaluation', label: 'Critérios de avaliação', type: 'markdown', col: 3, ...sec('Plano de ensino') },
      { name: 'bibliography', label: 'Bibliografia', type: 'markdown', col: 3, ...sec('Plano de ensino') },
      { name: 'courses_codes', label: 'Cursos', virtual: true, list: true,
        expr: `(SELECT string_agg(DISTINCT c.code, ', ') FROM course_subjects x JOIN courses c ON c.id = x.course_id WHERE x.subject_id = t.id)` },
    ],
    filters: {
      course_id: (v, P) => `EXISTS (SELECT 1 FROM course_subjects x WHERE x.subject_id = t.id AND x.course_id = ${P(Number(v))})`,
    },
    async canDelete(ctx, row) {
      const n = await ctx.db.value('SELECT count(*)::int FROM class_subjects WHERE subject_id = $1', [row.id]);
      if (n > 0) throw badRequest('Esta disciplina já foi usada em turmas. Desative-a em vez de excluir.');
    },
  },

  // -------------------------------------------------------------------------
  school_years: {
    table: 'school_years', module: 'anos_letivos', label: 'Ano letivo', plural: 'Anos letivos', icon: 'calendar-days',
    title: 'name', defaultSort: 'name', defaultDir: 'desc',
    fields: [
      { name: 'name', label: 'Ano letivo', type: 'text', required: true, list: true, sort: true, placeholder: '2026' },
      { name: 'start_date', label: 'Início', type: 'date', list: true },
      { name: 'end_date', label: 'Término', type: 'date', list: true },
      { name: 'status', label: 'Situação', type: 'select', options: 'list:year_status', default: 'aberto', list: true, badge: true },
      { name: 'is_current', label: 'Ano letivo atual', type: 'boolean', list: true },
      { name: 'notes', label: 'Observações', type: 'textarea', col: 3 },
    ],
    async afterWrite(ctx, row) {
      if (row.is_current) await ctx.db.query('UPDATE school_years SET is_current = false WHERE id <> $1 AND is_current', [row.id]);
    },
  },

  // -------------------------------------------------------------------------
  classes: {
    table: 'classes', module: 'turmas', label: 'Turma', plural: 'Turmas', icon: 'school',
    title: 'name', defaultSort: 'name', detail: true, customFields: 'classes',
    joins: `JOIN courses co ON co.id = t.course_id JOIN school_years y ON y.id = t.school_year_id LEFT JOIN teachers ht ON ht.id = t.homeroom_teacher_id`,
    fields: [
      { name: 'name', label: 'Nome da turma', type: 'text', required: true, list: true, search: true, sort: true, placeholder: '1ª série A – Manhã', col: 2 },
      { name: 'code', label: 'Código', type: 'text', search: true },
      { name: 'course_id', label: 'Curso', type: 'ref', ref: 'courses', required: true, filter: true },
      { name: 'course_name', label: 'Curso', virtual: true, expr: 'co.name', list: true, sort: true },
      { name: 'school_year_id', label: 'Ano letivo', type: 'ref', ref: 'school_years', required: true, filter: true },
      { name: 'year_name', label: 'Ano', virtual: true, expr: 'y.name', list: true, sort: true },
      { name: 'level', label: 'Série / etapa', type: 'text', list: true, help: 'Use uma das séries do curso.' },
      { name: 'shift', label: 'Turno', type: 'select', options: 'list:shifts', list: true, filter: true },
      { name: 'room', label: 'Sala', type: 'text' },
      { name: 'capacity', label: 'Vagas', type: 'integer', min: 0, max: 500 },
      { name: 'homeroom_teacher_id', label: 'Professor(a) responsável', type: 'ref', ref: 'teachers' },
      { name: 'homeroom_name', label: 'Responsável', virtual: true, expr: 'ht.name' },
      { name: 'schedule', label: 'Horário', type: 'textarea', col: 3, placeholder: 'Seg a sex, 7h30 às 12h10' },
      { name: 'status', label: 'Situação', type: 'select', options: [{ value: 'aberta', label: 'Aberta' }, { value: 'encerrada', label: 'Encerrada' }], readonly: true, list: true, filter: true, badge: true },
      { name: 'enrolled_count', label: 'Alunos', virtual: true, list: true, sort: true,
        expr: `(SELECT count(*)::int FROM enrollments e WHERE e.class_id = t.id AND e.status NOT IN ('transferido','desistente'))` },
      { name: 'course_color', virtual: true, expr: 'co.color' },
    ],
    scope: classScopeSql,
    async canDelete(ctx, row) {
      const n = await ctx.db.value('SELECT count(*)::int FROM enrollments WHERE class_id = $1', [row.id]);
      if (n > 0) throw badRequest('A turma tem alunos matriculados. Remova as matrículas ou encerre a turma.');
    },
  },

  // -------------------------------------------------------------------------
  enrollments: {
    table: 'enrollments', module: 'matriculas', label: 'Matrícula', plural: 'Matrículas e material didático', icon: 'clipboard-list',
    title: 'student_name', defaultSort: 'student_name', noCreate: true,
    joins: `JOIN students st ON st.id = t.student_id JOIN classes c ON c.id = t.class_id JOIN school_years y ON y.id = c.school_year_id JOIN courses co ON co.id = c.course_id`,
    fields: [
      { name: 'student_name', label: 'Aluno', virtual: true, expr: 'st.name', list: true, sort: true, searchExpr: 'st.name' },
      { name: 'student_ra', label: 'RA', virtual: true, expr: 'st.ra', list: true, searchExpr: 'st.ra' },
      { name: 'class_name', label: 'Turma', virtual: true, expr: 'c.name', list: true, sort: true },
      { name: 'year_name', label: 'Ano', virtual: true, expr: 'y.name', list: true },
      { name: 'class_id', label: 'Turma', type: 'ref', ref: 'classes', readonly: true, filter: true },
      { name: 'student_id', label: 'Aluno', type: 'ref', ref: 'students', readonly: true },
      { name: 'enrolled_at', label: 'Data da matrícula', type: 'date', list: true },
      { name: 'status', label: 'Situação', type: 'select', options: 'list:enrollment_status', required: true, list: true, filter: true, badge: true },
      { name: 'material_status', label: 'Material didático', type: 'select', options: 'list:material_status', required: true, list: true, filter: true, badge: true },
      { name: 'material_amount', label: 'Valor do material (R$)', type: 'money', min: 0, list: true },
      { name: 'notes', label: 'Observações', type: 'textarea', col: 3 },
    ],
    filters: {
      school_year_id: (v, P) => `c.school_year_id = ${P(Number(v))}`,
      course_id: (v, P) => `c.course_id = ${P(Number(v))}`,
    },
  },

  // -------------------------------------------------------------------------
  tutoring_sessions: {
    table: 'tutoring_sessions', module: 'tutoria', label: 'Registro de tutoria', plural: 'Tutoria e família', icon: 'heart-handshake',
    title: 'student_name', defaultSort: 'session_date', defaultDir: 'desc',
    joins: 'JOIN students st ON st.id = t.student_id LEFT JOIN teachers pr ON pr.id = t.preceptor_id',
    fields: [
      { name: 'student_id', label: 'Aluno', type: 'ref', ref: 'students', required: true, filter: true },
      { name: 'student_name', label: 'Aluno', virtual: true, expr: 'st.name', list: true, sort: true, searchExpr: 'st.name' },
      { name: 'kind', label: 'Tipo de encontro', type: 'select', options: 'list:tutoring_kinds', required: true, default: 'tutoria', list: true, filter: true, badge: true },
      { name: 'session_date', label: 'Data', type: 'date', required: true, list: true, sort: true },
      { name: 'preceptor_id', label: 'Preceptor(a)', type: 'ref', ref: 'teachers', filter: true },
      { name: 'preceptor_name', label: 'Preceptor(a)', virtual: true, expr: 'pr.name', list: true },
      { name: 'topics', label: 'Temas tratados', type: 'multiselect', options: 'list:tutoring_topics', col: 3 },
      { name: 'attendees', label: 'Presentes', type: 'text', col: 2, help: 'Em reuniões com a família: quem participou.' },
      { name: 'next_date', label: 'Próximo encontro', type: 'date', list: true },
      { name: 'summary', label: 'Resumo da conversa', type: 'textarea', col: 3 },
      { name: 'goals', label: 'Metas combinadas', type: 'textarea', col: 3 },
      { name: 'confidential', label: 'Conteúdo sigiloso (só preceptor e coordenação)', type: 'boolean', col: 3 },
    ],
    scope(ctx, P) {
      if (ctx.user.teacher_id) return `(t.preceptor_id = ${P(ctx.user.teacher_id)} OR st.preceptor_id = ${P(ctx.user.teacher_id)})`;
      return 'false';
    },
    async prepare(ctx, data, existing) {
      const studentId = data.student_id ?? existing?.student_id;
      if (!existing && (data.preceptor_id === null || data.preceptor_id === undefined)) {
        const pid = await ctx.db.value('SELECT preceptor_id FROM students WHERE id = $1', [studentId]);
        data.preceptor_id = pid ?? ctx.user.teacher_id ?? null;
      }
      if (ctx.perms.scope('tutoria', existing ? 'editar' : 'criar') === 'proprios') {
        const ok = await ctx.db.value(
          'SELECT count(*)::int FROM students WHERE id = $1 AND preceptor_id = $2', [studentId, ctx.user.teacher_id]);
        if (!ok) throw badRequest('Você só pode registrar tutoria dos seus tutorados.');
      }
      data.created_by = existing ? undefined : ctx.user.id;
    },
    redact(ctx, row) {
      if (!row.confidential) return row;
      const own = ctx.user.teacher_id && row.preceptor_id === ctx.user.teacher_id;
      if (own || ctx.perms.can('tutoria', 'editar') && ctx.perms.scope('tutoria', 'editar') === 'todos') return row;
      return { ...row, summary: '🔒 Conteúdo sigiloso', goals: '🔒 Conteúdo sigiloso' };
    },
  },

  // -------------------------------------------------------------------------
  usability_sessions: {
    table: 'usability_sessions', module: 'usabilidade', label: 'Sessão de teste', plural: 'Sessões de teste de usabilidade', icon: 'timer',
    title: 'task', defaultSort: 'session_date', defaultDir: 'desc',
    fields: [
      { name: 'session_date', label: 'Data', type: 'date', required: true, list: true, sort: true },
      { name: 'participant', label: 'Participante', type: 'text', required: true, list: true, search: true },
      { name: 'profile', label: 'Perfil', type: 'select', options: [{ value: 'Aluno', label: 'Aluno' }, { value: 'Professor', label: 'Professor' }, { value: 'Administrativo', label: 'Administrativo' }], list: true, filter: true },
      { name: 'task', label: 'Tarefa', type: 'text', required: true, list: true, search: true, filter: true, col: 2 },
      { name: 'duration_seconds', label: 'Tempo (segundos)', type: 'integer', min: 0, list: true },
      { name: 'success', label: 'Concluiu a tarefa', type: 'boolean', default: true, list: true },
      { name: 'errors', label: 'Nº de erros', type: 'integer', min: 0, default: 0, list: true },
      { name: 'notes', label: 'Observações do moderador', type: 'textarea', col: 3 },
    ],
    async prepare(ctx, data, existing) { if (!existing) data.created_by = ctx.user.id; },
  },
};

// Campos internos que podem ser gravados mesmo sem estar no formulário
export const INTERNAL_WRITABLE = new Set(['created_by']);

/** Versão das definições segura para enviar ao navegador (sem SQL/funções). */
export function publicEntities() {
  const out = {};
  for (const [key, def] of Object.entries(ENTITIES)) {
    out[key] = {
      key, module: def.module, label: def.label, plural: def.plural, icon: def.icon, title: def.title,
      defaultSort: def.defaultSort, defaultDir: def.defaultDir || 'asc', detail: !!def.detail,
      customFields: def.customFields || null, noCreate: !!def.noCreate,
      fields: def.fields.map(({ expr, searchExpr, ...f }) => f),
      filters: Object.keys(def.filters || {}),
    };
  }
  return out;
}
