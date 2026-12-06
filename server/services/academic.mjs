// Turmas, matrículas, matriz curricular, resultados, boletim e histórico.
import { GradeCalculator, SITUATIONS } from '../grading.mjs';
import { Audit } from '../audit.mjs';
import { badRequest, forbidden, notFound, toId } from '../http.mjs';
import { EntityRepository } from '../repository.mjs';
import { assertClass, assertEnrollment, assertStudent } from './access.mjs';

// ---------------------------------------------------------------------------
// Resultados de uma turma (carrega tudo em poucas consultas e calcula)
// ---------------------------------------------------------------------------
export class ClassResults {
  static async load(ctx, classId, { enrollmentId = null, closing = false } = {}) {
    const db = ctx.db;
    const cls = await db.one(
      `SELECT c.*, co.name AS course_name, co.code AS course_code, co.kind AS course_kind, co.terms, co.grading,
              y.name AS year_name, y.status AS year_status, ht.name AS homeroom_name
         FROM classes c JOIN courses co ON co.id = c.course_id JOIN school_years y ON y.id = c.school_year_id
    LEFT JOIN teachers ht ON ht.id = c.homeroom_teacher_id
        WHERE c.id = $1`, [classId]);
    if (!cls) throw notFound('Turma não encontrada.');

    const subjects = await db.query(
      `SELECT cs.id, cs.subject_id, cs.teacher_id, COALESCE(cs.workload_hours, s.workload_hours) AS workload_hours,
              s.name AS subject_name, s.code AS subject_code, s.area, t.name AS teacher_name
         FROM class_subjects cs JOIN subjects s ON s.id = cs.subject_id LEFT JOIN teachers t ON t.id = cs.teacher_id
        WHERE cs.class_id = $1 ORDER BY s.area NULLS LAST, s.name`, [classId]);

    const eParams = enrollmentId ? [classId, enrollmentId] : [classId];
    const enrollments = await db.query(
      `SELECT e.id, e.student_id, e.status, e.material_status, e.enrolled_at, st.name, st.ra
         FROM enrollments e JOIN students st ON st.id = e.student_id
        WHERE e.class_id = $1 ${enrollmentId ? 'AND e.id = $2' : ''} ORDER BY st.name`, eParams);

    const assessments = await db.query(
      `SELECT a.id, a.class_subject_id, a.term_key, a.weight, a.max_score, a.is_recovery
         FROM assessments a JOIN class_subjects cs ON cs.id = a.class_subject_id WHERE cs.class_id = $1`, [classId]);

    const grades = await db.query(
      `SELECT g.assessment_id, g.enrollment_id, g.score
         FROM grades g JOIN assessments a ON a.id = g.assessment_id JOIN class_subjects cs ON cs.id = a.class_subject_id
        WHERE cs.class_id = $1 ${enrollmentId ? 'AND g.enrollment_id = $2' : ''}`, eParams);

    const justifiedCounts = !!ctx.settings.academic.justified_absence_counts;
    const att = await db.query(
      `SELECT l.class_subject_id, a.enrollment_id, SUM(l.lesson_count)::int AS total,
              SUM(CASE WHEN NOT a.present AND ($2::boolean OR NOT a.justified) THEN l.lesson_count ELSE 0 END)::int AS absences
         FROM attendance a JOIN lessons l ON l.id = a.lesson_id JOIN class_subjects cs ON cs.id = l.class_subject_id
        WHERE cs.class_id = $1 GROUP BY 1, 2`, [classId, justifiedCounts]);

    const calc = new GradeCalculator(cls, ctx.settings.academic);
    const byCs = new Map();
    for (const a of assessments) {
      if (!byCs.has(a.class_subject_id)) byCs.set(a.class_subject_id, []);
      byCs.get(a.class_subject_id).push(a);
    }
    const scoresByEnr = new Map();
    for (const g of grades) {
      if (!scoresByEnr.has(g.enrollment_id)) scoresByEnr.set(g.enrollment_id, new Map());
      scoresByEnr.get(g.enrollment_id).set(g.assessment_id, g.score);
    }
    const attMap = new Map(att.map((r) => [`${r.class_subject_id}:${r.enrollment_id}`, r]));

    const rows = enrollments.map((e) => {
      const scores = scoresByEnr.get(e.id) || new Map();
      const results = {};
      let lessons = 0, absences = 0, avgSum = 0, avgN = 0;
      for (const s of subjects) {
        const r = calc.compute(byCs.get(s.id) || [], scores, attMap.get(`${s.id}:${e.id}`), { closing });
        results[s.id] = r;
        lessons += r.lessons; absences += r.absences;
        if (r.final_average !== null) { avgSum += r.final_average; avgN++; }
      }
      const overall = GradeCalculator.overall(Object.values(results), calc.mode);
      return {
        ...e, results, overall,
        average: avgN ? calc.round(avgSum / avgN) : null,
        attendance: lessons ? Math.round(((lessons - absences) / lessons) * 1000) / 10 : null,
        lessons, absences,
      };
    });

    return {
      class: cls,
      rules: { mode: calc.mode, terms: calc.terms, min_grade: calc.minGrade, min_attendance: calc.minAttendance, final_exam: calc.finalExam, recovery_rule: calc.recoveryRule },
      subjects,
      enrollments: rows,
    };
  }
}

// ---------------------------------------------------------------------------
export const AcademicService = {
  async classFull(ctx) {
    const id = toId(ctx.params.id);
    await assertClass(ctx, id, 'turmas', 'ver');
    const repo = new EntityRepository('classes', ctx);
    const cls = await repo.getUnscoped(id);
    const course = await ctx.db.one('SELECT id, name, code, levels, shifts, terms, grading FROM courses WHERE id = $1', [cls.course_id]);
    const subjects = await ctx.db.query(
      `SELECT cs.id, cs.subject_id, cs.teacher_id, cs.workload_hours, s.name AS subject_name, s.code AS subject_code, s.area,
              s.workload_hours AS default_workload, t.name AS teacher_name,
              (SELECT count(*)::int FROM assessments a WHERE a.class_subject_id = cs.id) AS assessments_count,
              (SELECT count(*)::int FROM lessons l WHERE l.class_subject_id = cs.id) AS lessons_count
         FROM class_subjects cs JOIN subjects s ON s.id = cs.subject_id LEFT JOIN teachers t ON t.id = cs.teacher_id
        WHERE cs.class_id = $1 ORDER BY s.name`, [id]);
    const seeStudents = ctx.perms.can('alunos', 'ver') || ctx.perms.can('matriculas', 'ver') || ctx.perms.can('turmas', 'ver');
    const enrollments = seeStudents && !ctx.user.student_id ? await ctx.db.query(
      `SELECT e.id, e.student_id, e.status, e.enrolled_at, e.material_status, e.material_amount, e.final_average, e.final_situation,
              st.name AS student_name, st.ra, st.phone, st.status AS student_status
         FROM enrollments e JOIN students st ON st.id = e.student_id
        WHERE e.class_id = $1 ORDER BY st.name`, [id]) : [];
    return { class: cls, course, subjects, enrollments };
  },

  async addSubject(ctx) {
    const classId = toId(ctx.params.id);
    if (!ctx.perms.can('turmas', 'editar')) throw forbidden();
    const { subject_id, teacher_id, workload_hours } = ctx.body || {};
    if (!subject_id) throw badRequest('Escolha a disciplina.');
    const row = await ctx.db.one(
      `INSERT INTO class_subjects (class_id, subject_id, teacher_id, workload_hours) VALUES ($1, $2, $3, $4) RETURNING id`,
      [classId, Number(subject_id), teacher_id ? Number(teacher_id) : null, workload_hours ? Number(workload_hours) : null]);
    await Audit.log(ctx, { module: 'turmas', action: 'criar', entity: 'class_subjects', entity_id: row.id, summary: `Adicionou disciplina à turma ${classId}`, after: ctx.body });
    return row;
  },

  async updateSubject(ctx) {
    const id = toId(ctx.params.id);
    if (!ctx.perms.can('turmas', 'editar')) throw forbidden();
    const before = await ctx.db.one('SELECT * FROM class_subjects WHERE id = $1', [id]);
    if (!before) throw notFound();
    const { teacher_id, workload_hours } = ctx.body || {};
    await ctx.db.query('UPDATE class_subjects SET teacher_id = $1, workload_hours = $2 WHERE id = $3',
      [teacher_id ? Number(teacher_id) : null, workload_hours ? Number(workload_hours) : null, id]);
    const after = await ctx.db.one('SELECT * FROM class_subjects WHERE id = $1', [id]);
    await Audit.log(ctx, { module: 'turmas', action: 'editar', entity: 'class_subjects', entity_id: id, summary: 'Alterou professor/carga horária da disciplina da turma', before, after, diff: true });
    return after;
  },

  async removeSubject(ctx) {
    const id = toId(ctx.params.id);
    if (!ctx.perms.can('turmas', 'editar')) throw forbidden();
    const before = await ctx.db.one('SELECT * FROM class_subjects WHERE id = $1', [id]);
    if (!before) throw notFound();
    const used = await ctx.db.value('SELECT (SELECT count(*) FROM assessments WHERE class_subject_id = $1) + (SELECT count(*) FROM lessons WHERE class_subject_id = $1)', [id]);
    if (Number(used) > 0) throw badRequest('Esta disciplina já tem avaliações ou aulas registradas e não pode ser removida.');
    await ctx.db.query('DELETE FROM class_subjects WHERE id = $1', [id]);
    await Audit.log(ctx, { module: 'turmas', action: 'excluir', entity: 'class_subjects', entity_id: id, summary: 'Removeu disciplina da turma', before });
    return { ok: true };
  },

  /** Cria as disciplinas da turma a partir da matriz curricular e sugere professores. */
  async subjectsFromMatrix(ctx) {
    const classId = toId(ctx.params.id);
    if (!ctx.perms.can('turmas', 'editar')) throw forbidden();
    const cls = await ctx.db.one('SELECT * FROM classes WHERE id = $1', [classId]);
    if (!cls) throw notFound();
    let matrix = await ctx.db.query(
      'SELECT subject_id, workload_hours FROM course_subjects WHERE course_id = $1 AND level = $2 ORDER BY position', [cls.course_id, cls.level || '']);
    if (!matrix.length) {
      matrix = await ctx.db.query(
        'SELECT DISTINCT ON (subject_id) subject_id, workload_hours FROM course_subjects WHERE course_id = $1 ORDER BY subject_id, position', [cls.course_id]);
    }
    if (!matrix.length) throw badRequest('O curso desta turma ainda não tem matriz curricular. Cadastre em Cursos > Matriz curricular.');
    const teachers = await ctx.db.query(
      `SELECT t.id, t.subject_ids, t.availability,
              (SELECT count(*)::int FROM class_subjects cs JOIN classes c ON c.id = cs.class_id WHERE cs.teacher_id = t.id AND c.status = 'aberta') AS load
         FROM teachers t WHERE t.active ORDER BY load, t.name`);
    let created = 0;
    await ctx.db.tx(async (db) => {
      for (const m of matrix) {
        const candidates = teachers.filter((t) => (t.subject_ids || []).includes(m.subject_id));
        const best = candidates.find((t) => !cls.shift || (t.availability || []).includes(cls.shift)) || candidates[0];
        const r = await db.query(
          `INSERT INTO class_subjects (class_id, subject_id, teacher_id, workload_hours) VALUES ($1, $2, $3, $4)
           ON CONFLICT (class_id, subject_id) DO NOTHING RETURNING id`,
          [classId, m.subject_id, best?.id ?? null, m.workload_hours]);
        if (r.length) { created++; if (best) best.load++; }
      }
    });
    await Audit.log(ctx, { module: 'turmas', action: 'editar', entity: 'classes', entity_id: classId, summary: `Gerou ${created} disciplinas da turma pela matriz curricular` });
    return { created };
  },

  async enroll(ctx) {
    const classId = toId(ctx.params.id);
    if (!ctx.perms.can('matriculas', 'criar')) throw forbidden();
    const ids = [...new Set((ctx.body?.student_ids || []).map(Number).filter((n) => Number.isInteger(n) && n > 0))];
    if (!ids.length) throw badRequest('Selecione ao menos um aluno.');
    const cls = await ctx.db.one('SELECT c.*, co.is_free FROM classes c JOIN courses co ON co.id = c.course_id WHERE c.id = $1', [classId]);
    if (!cls) throw notFound();
    if (cls.status === 'encerrada') throw badRequest('Turma encerrada. Reabra para matricular.');
    const status = ctx.body.material_status || 'pendente';
    const amount = ctx.body.material_amount !== undefined && ctx.body.material_amount !== '' ? Number(ctx.body.material_amount) : null;
    const rows = await ctx.db.query(
      `INSERT INTO enrollments (student_id, class_id, material_status, material_amount)
       SELECT x.id, $1, $2, $3 FROM unnest($4::bigint[]) AS x(id)
       ON CONFLICT (student_id, class_id) DO NOTHING RETURNING id, student_id`,
      [classId, status, amount, ids]);
    await ctx.db.query(`UPDATE students SET status = 'ativo', updated_at = now() WHERE id = ANY($1::bigint[]) AND status = 'pre_matricula'`, [ids]);
    const count = await ctx.db.value(`SELECT count(*)::int FROM enrollments WHERE class_id = $1 AND status NOT IN ('transferido','desistente')`, [classId]);
    const warnings = [];
    if (cls.capacity && count > cls.capacity) warnings.push(`A turma passou da capacidade (${count}/${cls.capacity}).`);
    const dup = await ctx.db.query(
      `SELECT st.name, c2.name AS other FROM enrollments e JOIN students st ON st.id = e.student_id JOIN classes c2 ON c2.id = e.class_id
        WHERE e.student_id = ANY($1::bigint[]) AND e.class_id <> $2 AND e.status = 'cursando'
          AND c2.school_year_id = $3 AND c2.course_id = $4`, [ids, classId, cls.school_year_id, cls.course_id]);
    for (const d of dup) warnings.push(`${d.name} também está cursando ${d.other}.`);
    await Audit.log(ctx, { module: 'matriculas', action: 'criar', entity: 'enrollments', entity_id: classId, summary: `Matriculou ${rows.length} aluno(s) na turma ${cls.name}`, after: { student_ids: rows.map((r) => r.student_id) } });
    return { created: rows.length, skipped: ids.length - rows.length, warnings };
  },

  async unenroll(ctx) {
    const id = toId(ctx.params.id);
    if (!ctx.perms.can('matriculas', 'excluir')) throw forbidden();
    const e = await ctx.db.one(
      `SELECT e.*, st.name AS student_name, c.name AS class_name FROM enrollments e JOIN students st ON st.id = e.student_id
         JOIN classes c ON c.id = e.class_id WHERE e.id = $1`, [id]);
    if (!e) throw notFound();
    const used = await ctx.db.value(`SELECT (SELECT count(*) FROM grades WHERE enrollment_id = $1 AND score IS NOT NULL) + (SELECT count(*) FROM attendance WHERE enrollment_id = $1)`, [id]);
    if (Number(used) > 0) throw badRequest('Este aluno já tem notas ou frequência nesta turma. Altere a situação para "Transferido" ou "Desistente" em vez de excluir.');
    await ctx.db.query('DELETE FROM enrollments WHERE id = $1', [id]);
    await Audit.log(ctx, { module: 'matriculas', action: 'excluir', entity: 'enrollments', entity_id: id, summary: `Removeu ${e.student_name} da turma ${e.class_name}`, before: e });
    return { ok: true };
  },

  async results(ctx) {
    const id = toId(ctx.params.id);
    const scope = ctx.perms.scope('turmas', 'ver') || ctx.perms.scope('relatorios', 'ver');
    if (!scope) throw forbidden();
    if (ctx.user.student_id) throw forbidden();
    await assertClass(ctx, id, ctx.perms.scope('turmas', 'ver') ? 'turmas' : 'relatorios', 'ver');
    return ClassResults.load(ctx, id);
  },

  /** Encerra a turma: congela resultados por disciplina e atualiza situação das matrículas. */
  async closeClass(ctx) {
    const id = toId(ctx.params.id);
    if (!ctx.perms.can('turmas', 'editar')) throw forbidden();
    const { data, summary } = await closeClassCore(ctx, id);
    await Audit.log(ctx, { module: 'turmas', action: 'encerrar', entity: 'classes', entity_id: id, summary: `Encerrou a turma ${data.class.name}`, after: summary });
    return { ok: true, summary };
  },

  async reopenClass(ctx) {
    const id = toId(ctx.params.id);
    if (!ctx.perms.can('turmas', 'editar')) throw forbidden();
    await ctx.db.tx(async (db) => {
      await db.query('DELETE FROM enrollment_results WHERE enrollment_id IN (SELECT id FROM enrollments WHERE class_id = $1)', [id]);
      await db.query(`UPDATE enrollments SET status = 'cursando', final_average = NULL, final_attendance = NULL, final_situation = NULL, updated_at = now()
                       WHERE class_id = $1 AND status NOT IN ('transferido','desistente')`, [id]);
      await db.query(`UPDATE classes SET status = 'aberta', closed_at = NULL, updated_at = now() WHERE id = $1`, [id]);
    });
    await Audit.log(ctx, { module: 'turmas', action: 'reabrir', entity: 'classes', entity_id: id, summary: `Reabriu a turma ${id}` });
    return { ok: true };
  },
};

/** Núcleo do encerramento (também usado pelos dados de demonstração). */
export async function closeClassCore(ctx, id) {
  {
    const data = await ClassResults.load(ctx, id, { closing: true });
    if (data.class.status === 'encerrada') throw badRequest('A turma já está encerrada.');
    const toEnrollStatus = (code) => ({
      aprovado: 'aprovado', aprovado_rf: 'aprovado', certificado: 'concluido', concluido: 'concluido',
      reprovado: 'reprovado', reprovado_frequencia: 'reprovado', frequencia_insuficiente: 'reprovado',
      recuperacao_final: 'recuperacao',
    }[code] || 'concluido');
    const snapshot = [];
    const updates = [];
    for (const e of data.enrollments) {
      if (['transferido', 'desistente'].includes(e.status)) continue;
      for (const s of data.subjects) {
        const r = e.results[s.id];
        snapshot.push({ enrollment_id: e.id, subject_id: s.subject_id, subject_name: s.subject_name, area: s.area, workload_hours: s.workload_hours, final_average: r.final_average, attendance: r.attendance, situation: r.situation });
      }
      updates.push({ id: e.id, final_average: e.average, final_attendance: e.attendance, final_situation: e.overall.code, status: toEnrollStatus(e.overall.code) });
    }
    await ctx.db.tx(async (db) => {
      await db.query('DELETE FROM enrollment_results WHERE enrollment_id IN (SELECT id FROM enrollments WHERE class_id = $1)', [id]);
      if (snapshot.length) {
        await db.query(
          `INSERT INTO enrollment_results (enrollment_id, subject_id, subject_name, area, workload_hours, final_average, attendance, situation)
           SELECT * FROM jsonb_to_recordset($1::jsonb) AS x(enrollment_id bigint, subject_id bigint, subject_name text, area text, workload_hours int, final_average numeric, attendance numeric, situation text)`,
          [JSON.stringify(snapshot)]);
      }
      if (updates.length) {
        await db.query(
          `UPDATE enrollments e SET final_average = x.final_average, final_attendance = x.final_attendance,
                  final_situation = x.final_situation, status = x.status, updated_at = now()
             FROM jsonb_to_recordset($1::jsonb) AS x(id bigint, final_average numeric, final_attendance numeric, final_situation text, status text)
            WHERE e.id = x.id`, [JSON.stringify(updates)]);
      }
      await db.query(`UPDATE classes SET status = 'encerrada', closed_at = now(), updated_at = now() WHERE id = $1`, [id]);
    });
    const summary = updates.reduce((acc, u) => { acc[u.status] = (acc[u.status] || 0) + 1; return acc; }, {});
    return { data, summary };
  }
}

Object.assign(AcademicService, {
  // ---- Matriz curricular --------------------------------------------------
  async getMatrix(ctx) {
    if (!ctx.perms.can('cursos', 'ver') && !ctx.perms.can('disciplinas', 'ver')) throw forbidden();
    const id = toId(ctx.params.id);
    return ctx.db.query(
      `SELECT x.id, x.subject_id, x.level, x.workload_hours, x.position, s.name AS subject_name, s.code AS subject_code, s.area,
              s.workload_hours AS default_workload, (s.syllabus IS NOT NULL AND s.syllabus <> '') AS has_syllabus
         FROM course_subjects x JOIN subjects s ON s.id = x.subject_id WHERE x.course_id = $1 ORDER BY x.level, x.position, s.name`, [id]);
  },

  async saveMatrix(ctx) {
    if (!ctx.perms.can('cursos', 'editar')) throw forbidden();
    const id = toId(ctx.params.id);
    const items = Array.isArray(ctx.body?.items) ? ctx.body.items : null;
    if (!items) throw badRequest('Envie a lista de disciplinas.');
    const clean = items.map((i, pos) => ({
      subject_id: Number(i.subject_id), level: String(i.level ?? '').slice(0, 60),
      workload_hours: i.workload_hours === '' || i.workload_hours == null ? null : Number(i.workload_hours),
      position: Number.isFinite(Number(i.position)) ? Number(i.position) : pos,
    })).filter((i) => Number.isInteger(i.subject_id) && i.subject_id > 0);
    const before = await AcademicService.getMatrix(ctx);
    await ctx.db.tx(async (db) => {
      await db.query('DELETE FROM course_subjects WHERE course_id = $1', [id]);
      if (clean.length) {
        await db.query(
          `INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position)
           SELECT $1, x.subject_id, x.level, x.workload_hours, x.position
             FROM jsonb_to_recordset($2::jsonb) AS x(subject_id bigint, level text, workload_hours int, position int)
           ON CONFLICT DO NOTHING`, [id, JSON.stringify(clean)]);
      }
    });
    await Audit.log(ctx, { module: 'cursos', action: 'editar', entity: 'course_subjects', entity_id: id, summary: `Atualizou a matriz curricular do curso ${id} (${clean.length} itens)`,
      before: { itens: before.map((b) => `${b.level} · ${b.subject_name}`) }, after: { itens: clean.length } });
    return AcademicService.getMatrix(ctx);
  },

  // ---- Boletim ------------------------------------------------------------
  async reportCard(ctx) {
    const enrId = toId(ctx.params.id);
    const e = await assertEnrollment(ctx, enrId, 'boletim', 'ver');
    const data = await ClassResults.load(ctx, e.class_id, { enrollmentId: enrId });
    const enr = data.enrollments[0];
    if (!enr) throw notFound();
    const student = await ctx.db.one('SELECT id, name, ra, birth_date, guardian_name FROM students WHERE id = $1', [e.student_id]);
    await Audit.log(ctx, { module: 'boletim', action: 'consultar', entity: 'enrollments', entity_id: enrId, summary: `Consultou boletim de ${student.name} (${data.class.name})` });
    return {
      student, class: data.class, rules: data.rules,
      subjects: data.subjects.map((s) => ({ ...s, ...enr.results[s.id] })),
      overall: enr.overall, average: enr.average, attendance: enr.attendance, enrollment: { id: enr.id, status: enr.status },
    };
  },

  /** Matrículas de um aluno (para escolher o boletim). */
  async studentEnrollments(ctx) {
    const sid = toId(ctx.params.id);
    await assertStudent(ctx, sid, ctx.perms.can('boletim', 'ver') ? 'boletim' : 'alunos', 'ver');
    return ctx.db.query(
      `SELECT e.id, e.status, e.enrolled_at, e.material_status, e.material_amount, e.final_average, e.final_situation,
              c.id AS class_id, c.name AS class_name, c.status AS class_status, co.name AS course_name, y.name AS year_name
         FROM enrollments e JOIN classes c ON c.id = e.class_id JOIN courses co ON co.id = c.course_id
         JOIN school_years y ON y.id = c.school_year_id
        WHERE e.student_id = $1 ORDER BY y.name DESC, c.name`, [sid]);
  },

  // ---- Histórico escolar --------------------------------------------------
  async transcript(ctx) {
    const sid = toId(ctx.params.id);
    await assertStudent(ctx, sid, 'historico', 'ver');
    const student = await ctx.db.one(
      `SELECT s.*, p.name AS preceptor_name FROM students s LEFT JOIN teachers p ON p.id = s.preceptor_id WHERE s.id = $1`, [sid]);
    if (!student) throw notFound();
    const enrollments = await ctx.db.query(
      `SELECT e.id, e.class_id, e.status, e.enrolled_at, e.final_average, e.final_attendance, e.final_situation,
              c.name AS class_name, c.level, c.shift, c.status AS class_status, co.name AS course_name, co.code AS course_code,
              co.kind AS course_kind, y.name AS year_name
         FROM enrollments e JOIN classes c ON c.id = e.class_id JOIN courses co ON co.id = c.course_id
         JOIN school_years y ON y.id = c.school_year_id
        WHERE e.student_id = $1 ORDER BY y.name, co.name`, [sid]);
    const frozen = enrollments.length ? await ctx.db.query(
      `SELECT * FROM enrollment_results WHERE enrollment_id = ANY($1::bigint[]) ORDER BY area NULLS LAST, subject_name`,
      [enrollments.map((e) => e.id)]) : [];
    const out = [];
    for (const e of enrollments) {
      let subjects = frozen.filter((f) => f.enrollment_id === e.id).map((f) => ({
        subject_name: f.subject_name, area: f.area, workload_hours: f.workload_hours, final_average: f.final_average,
        attendance: f.attendance, situation: f.situation, situation_label: SITUATIONS[f.situation]?.label || f.situation,
      }));
      let overall = e.final_situation ? { code: e.final_situation, ...(SITUATIONS[e.final_situation] || {}) } : null;
      let live = false;
      if (!subjects.length) {
        live = true;
        const data = await ClassResults.load(ctx, e.class_id, { enrollmentId: e.id });
        const enr = data.enrollments[0];
        subjects = data.subjects.map((s) => ({
          subject_name: s.subject_name, area: s.area, workload_hours: s.workload_hours,
          final_average: enr.results[s.id].final_average, attendance: enr.results[s.id].attendance,
          situation: enr.results[s.id].situation, situation_label: enr.results[s.id].situation_label,
        }));
        overall = enr.overall;
      }
      out.push({ ...e, subjects, overall, live, total_workload: subjects.reduce((a, s) => a + (s.workload_hours || 0), 0) });
    }
    await Audit.log(ctx, { module: 'historico', action: 'consultar', entity: 'students', entity_id: sid, summary: `Consultou histórico escolar de ${student.name}` });
    // dados sensíveis (observações internas, laudos) não saem no histórico
    const { extra, notes, special_needs, ...safe } = student;
    return { student: safe, enrollments: out };
  },

  /** Para o aluno/responsável logado: suas matrículas. */
  async mine(ctx) {
    if (!ctx.user.student_id) return { student: null, enrollments: [] };
    const student = await ctx.db.one('SELECT id, name, ra FROM students WHERE id = $1', [ctx.user.student_id]);
    const enrollments = await ctx.db.query(
      `SELECT e.id, e.status, c.id AS class_id, c.name AS class_name, co.name AS course_name, y.name AS year_name, y.is_current
         FROM enrollments e JOIN classes c ON c.id = e.class_id JOIN courses co ON co.id = c.course_id JOIN school_years y ON y.id = c.school_year_id
        WHERE e.student_id = $1 ORDER BY y.name DESC, c.name`, [ctx.user.student_id]);
    return { student, enrollments };
  },
});
