// Lançamento de notas, diário de classe (frequência) e visão geral da tutoria.
import { GradeCalculator } from '../grading.mjs';
import { Audit } from '../audit.mjs';
import { badRequest, forbidden, notFound, toId } from '../http.mjs';
import { assertClassSubject } from './access.mjs';

async function csContext(ctx, csId) {
  const cs = await ctx.db.one(
    `SELECT cs.id, cs.class_id, cs.subject_id, cs.teacher_id, COALESCE(cs.workload_hours, s.workload_hours) AS workload_hours,
            s.name AS subject_name, s.code AS subject_code, t.name AS teacher_name,
            c.name AS class_name, c.status AS class_status, c.course_id, co.name AS course_name, co.terms, co.grading,
            y.name AS year_name
       FROM class_subjects cs JOIN subjects s ON s.id = cs.subject_id JOIN classes c ON c.id = cs.class_id
       JOIN courses co ON co.id = c.course_id JOIN school_years y ON y.id = c.school_year_id
  LEFT JOIN teachers t ON t.id = cs.teacher_id WHERE cs.id = $1`, [csId]);
  if (!cs) throw notFound('Disciplina da turma não encontrada.');
  const roster = await ctx.db.query(
    `SELECT e.id AS enrollment_id, e.status, st.id AS student_id, st.name, st.ra
       FROM enrollments e JOIN students st ON st.id = e.student_id
      WHERE e.class_id = $1 ORDER BY st.name`, [cs.class_id]);
  return { cs, roster };
}

const ensureOpen = (cs) => { if (cs.class_status === 'encerrada') throw badRequest('Turma encerrada: reabra a turma para alterar notas ou frequência.'); };
const validTerm = (cs, key) => {
  const keys = (cs.terms || []).map((t) => t.key);
  if (!keys.length) keys.push('U');
  if (key === 'RF' || keys.includes(key)) return key;
  throw badRequest('Etapa de avaliação inválida para este curso.');
};

export const GradebookService = {
  /** Disciplinas de turmas que o usuário pode ver em "notas" ou "frequencia". */
  async classSubjects(ctx) {
    const module = ['notas', 'frequencia'].includes(ctx.query.module) ? ctx.query.module : 'notas';
    const scope = ctx.perms.scope(module, 'ver');
    if (!scope) throw forbidden();
    const params = [];
    const P = (v) => { params.push(v); return `$${params.length}`; };
    const where = [];
    if (ctx.query.school_year_id) where.push(`c.school_year_id = ${P(Number(ctx.query.school_year_id))}`);
    else if (!ctx.query.all_years) where.push(`y.is_current`);
    if (ctx.query.class_id) where.push(`c.id = ${P(Number(ctx.query.class_id))}`);
    if (ctx.query.teacher_id) where.push(`cs.teacher_id = ${P(Number(ctx.query.teacher_id))}`);
    if (scope === 'proprios') where.push(`(cs.teacher_id = ${P(ctx.user.teacher_id || 0)} OR c.homeroom_teacher_id = ${P(ctx.user.teacher_id || 0)})`);
    return ctx.db.query(
      `SELECT cs.id, cs.class_id, c.name AS class_name, c.status AS class_status, c.shift, s.name AS subject_name, s.code AS subject_code,
              t.name AS teacher_name, cs.teacher_id, co.name AS course_name, y.name AS year_name,
              (SELECT count(*)::int FROM enrollments e WHERE e.class_id = c.id AND e.status NOT IN ('transferido','desistente')) AS students,
              (SELECT count(*)::int FROM assessments a WHERE a.class_subject_id = cs.id) AS assessments,
              (SELECT count(*)::int FROM lessons l WHERE l.class_subject_id = cs.id) AS lessons,
              (SELECT max(l.lesson_date) FROM lessons l WHERE l.class_subject_id = cs.id) AS last_lesson
         FROM class_subjects cs JOIN classes c ON c.id = cs.class_id JOIN subjects s ON s.id = cs.subject_id
         JOIN courses co ON co.id = c.course_id JOIN school_years y ON y.id = c.school_year_id
    LEFT JOIN teachers t ON t.id = cs.teacher_id
        WHERE ${where.join(' AND ')}
        ORDER BY c.name, s.name`, params);
  },

  // ---- Notas ---------------------------------------------------------------
  async gradebook(ctx) {
    const csId = toId(ctx.params.id);
    const { scope } = await assertClassSubject(ctx, csId, 'notas', 'ver');
    const { cs, roster } = await csContext(ctx, csId);
    const assessments = await ctx.db.query(
      `SELECT * FROM assessments WHERE class_subject_id = $1 ORDER BY term_key, applied_on NULLS LAST, id`, [csId]);
    const grades = await ctx.db.query(
      `SELECT g.assessment_id, g.enrollment_id, g.score FROM grades g JOIN assessments a ON a.id = g.assessment_id WHERE a.class_subject_id = $1`, [csId]);
    const att = await ctx.db.query(
      `SELECT a.enrollment_id, SUM(l.lesson_count)::int AS total,
              SUM(CASE WHEN NOT a.present AND ($2::boolean OR NOT a.justified) THEN l.lesson_count ELSE 0 END)::int AS absences
         FROM attendance a JOIN lessons l ON l.id = a.lesson_id WHERE l.class_subject_id = $1 GROUP BY a.enrollment_id`,
      [csId, !!ctx.settings.academic.justified_absence_counts]);
    const calc = new GradeCalculator(cs, ctx.settings.academic);
    const scores = new Map();
    const matrix = {};
    for (const g of grades) {
      if (!scores.has(g.enrollment_id)) scores.set(g.enrollment_id, new Map());
      scores.get(g.enrollment_id).set(g.assessment_id, g.score);
      (matrix[g.assessment_id] ||= {})[g.enrollment_id] = g.score;
    }
    const attMap = new Map(att.map((a) => [a.enrollment_id, a]));
    const results = {};
    for (const r of roster) results[r.enrollment_id] = calc.compute(assessments, scores.get(r.enrollment_id) || new Map(), attMap.get(r.enrollment_id));
    return {
      classSubject: cs, roster, assessments, grades: matrix, results,
      rules: { mode: calc.mode, terms: calc.terms, min_grade: calc.minGrade, min_attendance: calc.minAttendance, final_exam: calc.finalExam, recovery_rule: calc.recoveryRule, grade_max: calc.max },
      canEdit: ctx.perms.can('notas', 'editar') && cs.class_status !== 'encerrada' && (scope === 'todos' || cs.teacher_id === ctx.user.teacher_id),
    };
  },

  async createAssessment(ctx) {
    const csId = toId(ctx.params.id);
    await assertClassSubject(ctx, csId, 'notas', 'criar');
    const { cs } = await csContext(ctx, csId);
    ensureOpen(cs);
    const a = parseAssessment(ctx.body, cs);
    const row = await ctx.db.one(
      `INSERT INTO assessments (class_subject_id, term_key, name, kind, weight, max_score, applied_on, is_recovery)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [csId, a.term_key, a.name, a.kind, a.weight, a.max_score, a.applied_on, a.is_recovery]);
    await Audit.log(ctx, { module: 'notas', action: 'criar', entity: 'assessments', entity_id: row.id, summary: `Criou avaliação "${row.name}" em ${cs.subject_name} – ${cs.class_name}`, after: row });
    return row;
  },

  async updateAssessment(ctx) {
    const id = toId(ctx.params.id);
    const before = await ctx.db.one('SELECT * FROM assessments WHERE id = $1', [id]);
    if (!before) throw notFound();
    await assertClassSubject(ctx, before.class_subject_id, 'notas', 'editar');
    const { cs } = await csContext(ctx, before.class_subject_id);
    ensureOpen(cs);
    const a = parseAssessment({ ...before, ...ctx.body }, cs);
    const maxGrade = await ctx.db.value('SELECT max(score) FROM grades WHERE assessment_id = $1', [id]);
    if (maxGrade !== null && Number(maxGrade) > a.max_score) throw badRequest(`Já existe nota ${maxGrade} lançada; o valor máximo não pode ser menor.`);
    const row = await ctx.db.one(
      `UPDATE assessments SET term_key=$1, name=$2, kind=$3, weight=$4, max_score=$5, applied_on=$6, is_recovery=$7, updated_at=now()
        WHERE id=$8 RETURNING *`, [a.term_key, a.name, a.kind, a.weight, a.max_score, a.applied_on, a.is_recovery, id]);
    await Audit.log(ctx, { module: 'notas', action: 'editar', entity: 'assessments', entity_id: id, summary: `Editou avaliação "${row.name}" (${cs.subject_name} – ${cs.class_name})`, before, after: row, diff: true });
    return row;
  },

  async deleteAssessment(ctx) {
    const id = toId(ctx.params.id);
    const before = await ctx.db.one('SELECT * FROM assessments WHERE id = $1', [id]);
    if (!before) throw notFound();
    await assertClassSubject(ctx, before.class_subject_id, 'notas', 'excluir');
    const { cs } = await csContext(ctx, before.class_subject_id);
    ensureOpen(cs);
    const grades = await ctx.db.query('SELECT enrollment_id, score FROM grades WHERE assessment_id = $1', [id]);
    await ctx.db.query('DELETE FROM assessments WHERE id = $1', [id]);
    await Audit.log(ctx, { module: 'notas', action: 'excluir', entity: 'assessments', entity_id: id, summary: `Excluiu avaliação "${before.name}" e ${grades.length} nota(s) (${cs.subject_name} – ${cs.class_name})`, before: { ...before, notas: grades } });
    return { ok: true };
  },

  async saveGrades(ctx) {
    const csId = toId(ctx.params.id);
    await assertClassSubject(ctx, csId, 'notas', 'editar');
    const { cs, roster } = await csContext(ctx, csId);
    ensureOpen(cs);
    const input = Array.isArray(ctx.body?.grades) ? ctx.body.grades : [];
    if (input.length > 5000) throw badRequest('Muitas notas em uma única gravação.');
    const assessments = new Map((await ctx.db.query('SELECT id, name, max_score FROM assessments WHERE class_subject_id = $1', [csId])).map((a) => [a.id, a]));
    const enrolled = new Map(roster.map((r) => [r.enrollment_id, r]));
    const upserts = [];
    const deletes = [];
    for (const g of input) {
      const a = assessments.get(Number(g.assessment_id));
      const e = enrolled.get(Number(g.enrollment_id));
      if (!a || !e) throw badRequest('Nota enviada para avaliação ou aluno que não pertence a esta turma.');
      if (g.score === null || g.score === '' || g.score === undefined) { deletes.push({ assessment_id: a.id, enrollment_id: e.enrollment_id }); continue; }
      const score = Number(String(g.score).replace(',', '.'));
      if (!Number.isFinite(score) || score < 0 || score > Number(a.max_score)) throw badRequest(`Nota inválida para ${e.name} em "${a.name}" (de 0 a ${a.max_score}).`);
      upserts.push({ assessment_id: a.id, enrollment_id: e.enrollment_id, score: Math.round(score * 100) / 100 });
    }
    const before = await ctx.db.query(
      `SELECT g.assessment_id, g.enrollment_id, g.score FROM grades g JOIN assessments a ON a.id = g.assessment_id WHERE a.class_subject_id = $1`, [csId]);
    const beforeMap = new Map(before.map((b) => [`${b.assessment_id}:${b.enrollment_id}`, b.score]));
    const changes = [];
    for (const u of upserts) {
      const old = beforeMap.get(`${u.assessment_id}:${u.enrollment_id}`);
      if (old === undefined || Number(old) !== u.score) changes.push({ aluno: enrolled.get(u.enrollment_id).name, avaliacao: assessments.get(u.assessment_id).name, de: old ?? null, para: u.score });
    }
    for (const d of deletes) {
      const old = beforeMap.get(`${d.assessment_id}:${d.enrollment_id}`);
      if (old !== undefined && old !== null) changes.push({ aluno: enrolled.get(d.enrollment_id).name, avaliacao: assessments.get(d.assessment_id).name, de: old, para: null });
    }
    await ctx.db.tx(async (db) => {
      if (upserts.length) {
        await db.query(
          `INSERT INTO grades (assessment_id, enrollment_id, score, updated_by, updated_at)
           SELECT x.assessment_id, x.enrollment_id, x.score, $2, now() FROM jsonb_to_recordset($1::jsonb) AS x(assessment_id bigint, enrollment_id bigint, score numeric)
           ON CONFLICT (assessment_id, enrollment_id) DO UPDATE SET score = EXCLUDED.score, updated_by = EXCLUDED.updated_by, updated_at = now()`,
          [JSON.stringify(upserts), ctx.user.id]);
      }
      if (deletes.length) {
        await db.query(
          `DELETE FROM grades g USING jsonb_to_recordset($1::jsonb) AS x(assessment_id bigint, enrollment_id bigint)
            WHERE g.assessment_id = x.assessment_id AND g.enrollment_id = x.enrollment_id`, [JSON.stringify(deletes)]);
      }
    });
    if (changes.length) {
      await Audit.log(ctx, { module: 'notas', action: 'lancar_notas', entity: 'class_subjects', entity_id: csId,
        summary: `Alterou ${changes.length} nota(s) em ${cs.subject_name} – ${cs.class_name}`, after: { alteracoes: changes.slice(0, 200) } });
    }
    ctx.params.id = String(csId);
    return { changed: changes.length, gradebook: await GradebookService.gradebook(ctx) };
  },

  // ---- Frequência / diário de classe ----------------------------------------
  async attendanceOverview(ctx) {
    const csId = toId(ctx.params.id);
    const { scope } = await assertClassSubject(ctx, csId, 'frequencia', 'ver');
    const { cs, roster } = await csContext(ctx, csId);
    const lessons = await ctx.db.query(
      `SELECT l.*, (SELECT count(*)::int FROM attendance a WHERE a.lesson_id = l.id AND NOT a.present) AS absent_count
         FROM lessons l WHERE l.class_subject_id = $1 ORDER BY l.lesson_date DESC, l.id DESC`, [csId]);
    const summary = await ctx.db.query(
      `SELECT a.enrollment_id, SUM(l.lesson_count)::int AS total,
              SUM(CASE WHEN NOT a.present THEN l.lesson_count ELSE 0 END)::int AS absences,
              SUM(CASE WHEN NOT a.present AND a.justified THEN l.lesson_count ELSE 0 END)::int AS justified
         FROM attendance a JOIN lessons l ON l.id = a.lesson_id WHERE l.class_subject_id = $1 GROUP BY a.enrollment_id`, [csId]);
    const counts = !!ctx.settings.academic.justified_absence_counts;
    const sum = {};
    for (const s of summary) {
      const abs = counts ? s.absences : s.absences - s.justified;
      sum[s.enrollment_id] = { ...s, counted: abs, pct: s.total ? Math.round(((s.total - abs) / s.total) * 1000) / 10 : null };
    }
    const calc = new GradeCalculator(cs, ctx.settings.academic);
    const taught = lessons.reduce((a, l) => a + l.lesson_count, 0);
    return {
      classSubject: cs, roster, lessons, summary: sum, terms: calc.terms, min_attendance: calc.minAttendance,
      taught_hours: taught,
      canEdit: ctx.perms.can('frequencia', 'editar') && cs.class_status !== 'encerrada' && (scope === 'todos' || cs.teacher_id === ctx.user.teacher_id),
    };
  },

  async getLesson(ctx) {
    const id = toId(ctx.params.id);
    const lesson = await ctx.db.one('SELECT * FROM lessons WHERE id = $1', [id]);
    if (!lesson) throw notFound();
    await assertClassSubject(ctx, lesson.class_subject_id, 'frequencia', 'ver');
    const records = await ctx.db.query('SELECT enrollment_id, present, justified, note FROM attendance WHERE lesson_id = $1', [id]);
    return { lesson, records };
  },

  async saveLesson(ctx) {
    const isNew = !!ctx.params.csId;
    let csId, lessonId, before = null;
    if (isNew) {
      csId = toId(ctx.params.csId);
      await assertClassSubject(ctx, csId, 'frequencia', 'criar');
    } else {
      lessonId = toId(ctx.params.id);
      before = await ctx.db.one('SELECT * FROM lessons WHERE id = $1', [lessonId]);
      if (!before) throw notFound();
      csId = before.class_subject_id;
      await assertClassSubject(ctx, csId, 'frequencia', 'editar');
    }
    const { cs, roster } = await csContext(ctx, csId);
    ensureOpen(cs);
    const b = ctx.body || {};
    if (!/^\d{4}-\d{2}-\d{2}$/.test(b.lesson_date || '')) throw badRequest('Informe a data da aula.');
    const term = validTerm(cs, b.term_key || (cs.terms?.[0]?.key ?? 'U'));
    const count = Math.min(Math.max(parseInt(b.lesson_count, 10) || 1, 1), 10);
    const enrolled = new Set(roster.filter((r) => !['transferido', 'desistente'].includes(r.status)).map((r) => r.enrollment_id));
    const records = (Array.isArray(b.records) ? b.records : [])
      .filter((r) => enrolled.has(Number(r.enrollment_id)))
      .map((r) => ({ enrollment_id: Number(r.enrollment_id), present: r.present !== false, justified: !!r.justified && r.present === false, note: r.note ? String(r.note).slice(0, 300) : null }));
    // quem não veio na lista é considerado presente
    for (const id of enrolled) if (!records.find((r) => r.enrollment_id === id)) records.push({ enrollment_id: id, present: true, justified: false, note: null });

    const lesson = await ctx.db.tx(async (db) => {
      let row;
      if (isNew) {
        row = await db.one(
          `INSERT INTO lessons (class_subject_id, lesson_date, term_key, lesson_count, topic, notes, created_by)
           VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`, [csId, b.lesson_date, term, count, b.topic || null, b.notes || null, ctx.user.id]);
      } else {
        row = await db.one(
          `UPDATE lessons SET lesson_date=$1, term_key=$2, lesson_count=$3, topic=$4, notes=$5, updated_at=now() WHERE id=$6 RETURNING *`,
          [b.lesson_date, term, count, b.topic || null, b.notes || null, lessonId]);
        await db.query('DELETE FROM attendance WHERE lesson_id = $1', [lessonId]);
      }
      await db.query(
        `INSERT INTO attendance (lesson_id, enrollment_id, present, justified, note)
         SELECT $1, x.enrollment_id, x.present, x.justified, x.note FROM jsonb_to_recordset($2::jsonb) AS x(enrollment_id bigint, present boolean, justified boolean, note text)`,
        [row.id, JSON.stringify(records)]);
      return row;
    });
    const absents = records.filter((r) => !r.present).length;
    await Audit.log(ctx, { module: 'frequencia', action: isNew ? 'criar' : 'editar', entity: 'lessons', entity_id: lesson.id,
      summary: `${isNew ? 'Registrou' : 'Editou'} aula de ${lesson.lesson_date} em ${cs.subject_name} – ${cs.class_name} (${absents} falta(s))`,
      before, after: { ...lesson, faltas: records.filter((r) => !r.present).map((r) => roster.find((x) => x.enrollment_id === r.enrollment_id)?.name) }, diff: !isNew });
    return { lesson, absents };
  },

  async deleteLesson(ctx) {
    const id = toId(ctx.params.id);
    const before = await ctx.db.one('SELECT * FROM lessons WHERE id = $1', [id]);
    if (!before) throw notFound();
    await assertClassSubject(ctx, before.class_subject_id, 'frequencia', 'excluir');
    const { cs } = await csContext(ctx, before.class_subject_id);
    ensureOpen(cs);
    await ctx.db.query('DELETE FROM lessons WHERE id = $1', [id]);
    await Audit.log(ctx, { module: 'frequencia', action: 'excluir', entity: 'lessons', entity_id: id, summary: `Excluiu aula de ${before.lesson_date} (${cs.subject_name} – ${cs.class_name})`, before });
    return { ok: true };
  },

  // ---- Tutoria: quem está em dia ---------------------------------------------
  async tutoringOverview(ctx) {
    const scope = ctx.perms.scope('tutoria', 'ver');
    if (!scope) throw forbidden();
    const days = Number(ctx.settings.academic.tutoring_frequency_days) || 30;
    const params = [days];
    const where = [`s.status = 'ativo'`];
    if (scope === 'proprios') { params.push(ctx.user.teacher_id || 0); where.push(`s.preceptor_id = $${params.length}`); }
    else if (ctx.query.preceptor_id) { params.push(Number(ctx.query.preceptor_id)); where.push(`s.preceptor_id = $${params.length}`); }
    if (ctx.query.course_id) {
      params.push(Number(ctx.query.course_id));
      where.push(`EXISTS (SELECT 1 FROM enrollments e JOIN classes c ON c.id = e.class_id WHERE e.student_id = s.id AND e.status = 'cursando' AND c.course_id = $${params.length})`);
    }
    const rows = await ctx.db.query(
      `SELECT s.id, s.name, s.ra, s.preceptor_id, p.name AS preceptor_name, s.guardian_name, s.guardian_phone,
              (SELECT max(session_date) FROM tutoring_sessions x WHERE x.student_id = s.id AND x.kind = 'tutoria') AS last_tutoring,
              (SELECT max(session_date) FROM tutoring_sessions x WHERE x.student_id = s.id AND x.kind = 'reuniao_familia') AS last_family,
              (SELECT min(next_date) FROM tutoring_sessions x WHERE x.student_id = s.id AND x.next_date >= current_date) AS next_date,
              (SELECT count(*)::int FROM tutoring_sessions x WHERE x.student_id = s.id AND x.session_date >= date_trunc('year', current_date)) AS sessions_year,
              (SELECT string_agg(c.name, ', ') FROM enrollments e JOIN classes c ON c.id = e.class_id WHERE e.student_id = s.id AND e.status = 'cursando') AS classes,
              $1::int AS frequency_days
         FROM students s LEFT JOIN teachers p ON p.id = s.preceptor_id
        WHERE ${where.join(' AND ')} AND (s.preceptor_id IS NOT NULL OR ${scope === 'todos' ? 'true' : 'false'})
        ORDER BY (s.preceptor_id IS NULL), p.name, s.name`, params);
    const today = new Date();
    for (const r of rows) {
      if (!r.preceptor_id) r.state = 'sem_preceptor';
      else if (!r.last_tutoring) r.state = 'nunca';
      else {
        const diff = Math.floor((today - new Date(`${r.last_tutoring}T12:00:00`)) / 86400000);
        r.days_since = diff;
        r.state = diff <= days ? 'em_dia' : 'atrasada';
      }
    }
    const count = (s) => rows.filter((r) => r.state === s).length;
    return { rows, stats: { total: rows.length, em_dia: count('em_dia'), atrasada: count('atrasada'), nunca: count('nunca'), sem_preceptor: count('sem_preceptor') }, frequency_days: days };
  },
};

function parseAssessment(b, cs) {
  const name = String(b?.name || '').trim();
  if (!name) throw badRequest('Dê um nome à avaliação (ex.: Prova 1).');
  const weight = Number(String(b.weight ?? 1).replace(',', '.'));
  const max = Number(String(b.max_score ?? 10).replace(',', '.'));
  if (!Number.isFinite(weight) || weight < 0 || weight > 100) throw badRequest('Peso inválido.');
  if (!Number.isFinite(max) || max <= 0 || max > 1000) throw badRequest('Valor máximo inválido.');
  const date = b.applied_on && /^\d{4}-\d{2}-\d{2}$/.test(String(b.applied_on).slice(0, 10)) ? String(b.applied_on).slice(0, 10) : null;
  return {
    term_key: validTerm(cs, String(b.term_key || '')), name: name.slice(0, 80),
    kind: String(b.kind || 'prova').slice(0, 30), weight, max_score: max, applied_on: date,
    is_recovery: b.is_recovery === true || b.is_recovery === 'true',
  };
}
