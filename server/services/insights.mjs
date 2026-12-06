// Painel (dashboard) e relatórios.
import { Audit } from '../audit.mjs';
import { badRequest, forbidden, notFound, toId } from '../http.mjs';
import { studentScopeSql, classScopeSql } from '../entities.mjs';
import { ClassResults } from './academic.mjs';
import { GradebookService } from './gradebook.mjs';
import { assertClassSubject } from './access.mjs';

async function currentYear(ctx, id) {
  if (id) return ctx.db.one('SELECT * FROM school_years WHERE id = $1', [Number(id)]);
  return (await ctx.db.one('SELECT * FROM school_years WHERE is_current ORDER BY name DESC LIMIT 1'))
    || ctx.db.one('SELECT * FROM school_years ORDER BY name DESC LIMIT 1');
}

const logExport = (ctx, summary) => (ctx.query.export ? Audit.log(ctx, { module: 'relatorios', action: 'exportar', summary }) : null);

export const InsightsService = {
  async dashboard(ctx) {
    if (!ctx.perms.can('dashboard', 'ver')) throw forbidden();
    const db = ctx.db;
    const year = await currentYear(ctx, ctx.query.school_year_id);
    const out = { year, home: ctx.user.role_home, sections: [] };

    // ---- Aluno / responsável
    if (ctx.user.student_id) {
      const enrs = await db.query(
        `SELECT e.id, e.class_id FROM enrollments e JOIN classes c ON c.id = e.class_id
          WHERE e.student_id = $1 AND c.school_year_id = $2 ORDER BY c.name`, [ctx.user.student_id, year?.id || 0]);
      out.mine = [];
      for (const e of enrs) {
        const r = await ClassResults.load(ctx, e.class_id, { enrollmentId: e.id });
        const enr = r.enrollments[0];
        out.mine.push({
          enrollment_id: e.id, class_name: r.class.name, course_name: r.class.course_name, mode: r.rules.mode,
          average: enr.average, attendance: enr.attendance, overall: enr.overall, min_grade: r.rules.min_grade, min_attendance: r.rules.min_attendance,
          subjects: r.subjects.map((s) => ({ name: s.subject_name, teacher: s.teacher_name, average: enr.results[s.id].final_average, attendance: enr.results[s.id].attendance, tone: enr.results[s.id].tone, situation_label: enr.results[s.id].situation_label })),
        });
      }
      const s = await db.one(`SELECT s.name, p.name AS preceptor_name FROM students s LEFT JOIN teachers p ON p.id = s.preceptor_id WHERE s.id = $1`, [ctx.user.student_id]);
      out.student = s;
      out.next_tutoring = await db.value(`SELECT min(next_date) FROM tutoring_sessions WHERE student_id = $1 AND next_date >= current_date`, [ctx.user.student_id]);
      return out;
    }

    // ---- Professor
    if (ctx.user.teacher_id) {
      const save = ctx.query;
      ctx.query = { module: ctx.perms.can('notas', 'ver') ? 'notas' : 'frequencia', school_year_id: year?.id };
      const all = (ctx.perms.can('notas', 'ver') || ctx.perms.can('frequencia', 'ver')) ? await GradebookService.classSubjects(ctx) : [];
      ctx.query = save;
      out.teacher = {
        classSubjects: all.filter((c) => c.teacher_id === ctx.user.teacher_id),
        tutees: ctx.perms.can('tutoria', 'ver') ? await db.query(
          `SELECT s.id, s.name, (SELECT max(session_date) FROM tutoring_sessions x WHERE x.student_id = s.id AND x.kind = 'tutoria') AS last_tutoring,
                  (SELECT min(next_date) FROM tutoring_sessions x WHERE x.student_id = s.id AND x.next_date >= current_date) AS next_date
             FROM students s WHERE s.preceptor_id = $1 AND s.status = 'ativo' ORDER BY s.name`, [ctx.user.teacher_id]) : [],
        tutoring_days: Number(ctx.settings.academic.tutoring_frequency_days) || 30,
      };
    }

    // ---- Gestão (quem vê todos os alunos)
    if (ctx.perms.scope('alunos', 'ver') === 'todos' || ctx.perms.scope('turmas', 'ver') === 'todos') {
      const yid = year?.id || 0;
      const [students, byCourse, byShift, teachers, classes, material, birthdays] = await Promise.all([
        db.query(`SELECT status, count(*)::int AS n FROM students GROUP BY status`),
        db.query(`SELECT co.id, co.name, co.code, co.color, count(DISTINCT e.student_id)::int AS n
                    FROM courses co LEFT JOIN classes c ON c.course_id = co.id AND c.school_year_id = $1
               LEFT JOIN enrollments e ON e.class_id = c.id AND e.status NOT IN ('transferido','desistente')
                   WHERE co.active GROUP BY co.id ORDER BY n DESC, co.name`, [yid]),
        db.query(`SELECT COALESCE(c.shift, 'Sem turno') AS shift, count(DISTINCT e.student_id)::int AS n
                    FROM enrollments e JOIN classes c ON c.id = e.class_id
                   WHERE c.school_year_id = $1 AND e.status NOT IN ('transferido','desistente') GROUP BY 1 ORDER BY n DESC`, [yid]),
        db.query(`SELECT bond, count(*)::int AS n FROM teachers WHERE active GROUP BY bond`),
        db.query(`SELECT status, count(*)::int AS n FROM classes WHERE school_year_id = $1 GROUP BY status`, [yid]),
        db.query(`SELECT e.material_status, count(*)::int AS n, COALESCE(sum(e.material_amount), 0)::numeric AS amount
                    FROM enrollments e JOIN classes c ON c.id = e.class_id WHERE c.school_year_id = $1 AND e.status NOT IN ('transferido','desistente')
                   GROUP BY 1`, [yid]),
        db.query(`SELECT id, name, birth_date FROM students WHERE status = 'ativo' AND birth_date IS NOT NULL
                     AND extract(month FROM birth_date) = extract(month FROM current_date) ORDER BY extract(day FROM birth_date) LIMIT 30`),
      ]);
      out.staff = { students, byCourse, byShift, teachers, classes, material, birthdays };

      // alunos em atenção (turmas abertas de cursos com nota)
      const open = await db.query(
        `SELECT c.id FROM classes c JOIN courses co ON co.id = c.course_id
          WHERE c.school_year_id = $1 AND c.status = 'aberta' AND COALESCE(co.grading->>'mode', 'nota_frequencia') <> 'acompanhamento'`, [yid]);
      const risk = [];
      for (const c of open.slice(0, 40)) {
        const r = await ClassResults.load(ctx, c.id);
        for (const e of r.enrollments) {
          if (['transferido', 'desistente'].includes(e.status)) continue;
          for (const s of r.subjects) {
            const x = e.results[s.id];
            if (['em_risco', 'recuperacao_final', 'reprovado', 'reprovado_frequencia'].includes(x.situation)) {
              risk.push({ student_id: e.student_id, student: e.name, class_name: r.class.name, subject: s.subject_name, average: x.final_average, attendance: x.attendance, situation_label: x.situation_label, tone: x.tone });
            }
          }
        }
      }
      risk.sort((a, b) => (a.average ?? 99) - (b.average ?? 99));
      out.staff.risk = risk.slice(0, 50);
      out.staff.risk_students = new Set(risk.map((r) => r.student_id)).size;

      if (ctx.perms.scope('tutoria', 'ver') === 'todos') {
        const t = await GradebookService.tutoringOverview({ ...ctx, query: {} });
        out.staff.tutoring = t.stats;
      }
    }

    if (ctx.perms.can('auditoria', 'ver')) {
      out.activity = await db.query(`SELECT id, at, user_name, action, module, summary FROM audit_log ORDER BY at DESC LIMIT 8`);
    }
    return out;
  },

  // ---- Relatórios --------------------------------------------------------------
  async studentsList(ctx) {
    const scope = ctx.perms.scope('relatorios', 'ver');
    if (!scope) throw forbidden();
    const params = [];
    const P = (v) => { params.push(v); return `$${params.length}`; };
    const where = [];
    const q = ctx.query;
    if (q.status) where.push(`t.status = ${P(q.status)}`);
    if (q.class_id) where.push(`EXISTS (SELECT 1 FROM enrollments e WHERE e.student_id = t.id AND e.class_id = ${P(Number(q.class_id))} AND e.status NOT IN ('transferido','desistente'))`);
    if (q.course_id) where.push(`EXISTS (SELECT 1 FROM enrollments e JOIN classes c ON c.id = e.class_id WHERE e.student_id = t.id AND c.course_id = ${P(Number(q.course_id))} AND e.status IN ('cursando','recuperacao'))`);
    if (scope === 'proprios') where.push(`(${studentScopeSql(ctx, P)})`);
    const rows = await ctx.db.query(
      `SELECT t.id, t.ra, t.name, t.birth_date, t.phone, t.email, t.guardian_name, t.guardian_phone, t.status,
              (SELECT string_agg(c.name, ', ') FROM enrollments e JOIN classes c ON c.id = e.class_id WHERE e.student_id = t.id AND e.status IN ('cursando','recuperacao')) AS classes,
              p.name AS preceptor_name
         FROM students t LEFT JOIN teachers p ON p.id = t.preceptor_id
        ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY t.name LIMIT 3000`, params);
    await logExport(ctx, `Gerou lista de alunos (${rows.length})`);
    return { rows };
  },

  async classResults(ctx) {
    const id = toId(ctx.params.id);
    const scope = ctx.perms.scope('relatorios', 'ver');
    if (!scope) throw forbidden();
    if (scope === 'proprios') {
      const params = [];
      const P = (v) => { params.push(v); return `$${params.length}`; };
      const ok = await ctx.db.value(`SELECT count(*)::int FROM classes t WHERE t.id = ${P(id)} AND (${classScopeSql(ctx, P)})`, params);
      if (!ok) throw forbidden();
    }
    const data = await ClassResults.load(ctx, id);
    await logExport(ctx, `Gerou ata de resultados da turma ${data.class.name}`);
    return data;
  },

  async attendanceDiary(ctx) {
    const csId = toId(ctx.params.id);
    if (!ctx.perms.can('relatorios', 'ver') && !ctx.perms.can('frequencia', 'ver')) throw forbidden();
    await assertClassSubject(ctx, csId, ctx.perms.can('frequencia', 'ver') ? 'frequencia' : 'relatorios', 'ver');
    const overview = await GradebookService.attendanceOverview(ctx);
    const records = await ctx.db.query(
      `SELECT a.lesson_id, a.enrollment_id, a.present, a.justified FROM attendance a JOIN lessons l ON l.id = a.lesson_id WHERE l.class_subject_id = $1`, [csId]);
    await logExport(ctx, `Gerou diário de classe de ${overview.classSubject.subject_name} – ${overview.classSubject.class_name}`);
    return { ...overview, records };
  },

  async subjectPerformance(ctx) {
    const scope = ctx.perms.scope('relatorios', 'ver');
    if (!scope) throw forbidden();
    const year = await currentYear(ctx, ctx.query.school_year_id);
    if (!year) throw notFound('Nenhum ano letivo cadastrado.');
    const params = [year.id];
    let extra = '';
    if (scope === 'proprios') {
      const P = (v) => { params.push(v); return `$${params.length}`; };
      extra = ` AND (${classScopeSql(ctx, P, 'c')})`;
    }
    const classes = await ctx.db.query(`SELECT c.id FROM classes c WHERE c.school_year_id = $1${extra} ORDER BY c.name`, params);
    const rows = [];
    for (const c of classes) {
      const r = await ClassResults.load(ctx, c.id);
      const active = r.enrollments.filter((e) => !['transferido', 'desistente'].includes(e.status));
      for (const s of r.subjects) {
        const avgs = active.map((e) => e.results[s.id].final_average).filter((v) => v !== null);
        const atts = active.map((e) => e.results[s.id].attendance).filter((v) => v !== null);
        const below = avgs.filter((v) => v < r.rules.min_grade).length;
        rows.push({
          class_name: r.class.name, course_name: r.class.course_name, subject: s.subject_name, teacher: s.teacher_name, mode: r.rules.mode,
          students: active.length, average: avgs.length ? Math.round((avgs.reduce((a, b) => a + b, 0) / avgs.length) * 10) / 10 : null,
          below, below_pct: avgs.length ? Math.round((below / avgs.length) * 100) : null,
          attendance: atts.length ? Math.round((atts.reduce((a, b) => a + b, 0) / atts.length) * 10) / 10 : null,
        });
      }
    }
    await logExport(ctx, `Gerou desempenho por disciplina (${year.name})`);
    return { year, rows };
  },

  /** Indicadores de impacto social (útil para a página de Transparência da ONG). */
  async impact(ctx) {
    if (ctx.perms.scope('relatorios', 'ver') !== 'todos') throw forbidden('Este relatório exige acesso a todos os dados.');
    const year = await currentYear(ctx, ctx.query.school_year_id);
    if (!year) throw notFound('Nenhum ano letivo cadastrado.');
    const yid = year.id;
    const db = ctx.db;
    const [perCourse, totals, volunteers, hours, tutoring, material, outcomes, cities] = await Promise.all([
      db.query(`SELECT co.name, co.kind, count(DISTINCT e.student_id)::int AS students, count(DISTINCT c.id)::int AS classes
                  FROM enrollments e JOIN classes c ON c.id = e.class_id JOIN courses co ON co.id = c.course_id
                 WHERE c.school_year_id = $1 GROUP BY co.id ORDER BY students DESC`, [yid]),
      db.one(`SELECT count(DISTINCT e.student_id)::int AS students, count(*)::int AS enrollments,
                     count(*) FILTER (WHERE e.status IN ('desistente'))::int AS dropouts
                FROM enrollments e JOIN classes c ON c.id = e.class_id WHERE c.school_year_id = $1`, [yid]),
      db.query(`SELECT bond, count(DISTINCT t.id)::int AS n FROM teachers t JOIN class_subjects cs ON cs.teacher_id = t.id
                  JOIN classes c ON c.id = cs.class_id WHERE c.school_year_id = $1 GROUP BY bond`, [yid]),
      db.query(`SELECT t.bond, COALESCE(sum(l.lesson_count), 0)::int AS lessons FROM lessons l JOIN class_subjects cs ON cs.id = l.class_subject_id
                  JOIN classes c ON c.id = cs.class_id LEFT JOIN teachers t ON t.id = cs.teacher_id
                 WHERE c.school_year_id = $1 GROUP BY t.bond`, [yid]),
      db.query(`SELECT kind, count(*)::int AS n, count(DISTINCT student_id)::int AS students FROM tutoring_sessions
                 WHERE session_date BETWEEN COALESCE($1::date, '1900-01-01') AND COALESCE($2::date, '2999-12-31') GROUP BY kind`, [year.start_date, year.end_date]),
      db.query(`SELECT e.material_status, count(*)::int AS n FROM enrollments e JOIN classes c ON c.id = e.class_id WHERE c.school_year_id = $1 GROUP BY 1`, [yid]),
      db.query(`SELECT e.final_situation, count(*)::int AS n FROM enrollments e JOIN classes c ON c.id = e.class_id
                 WHERE c.school_year_id = $1 AND e.final_situation IS NOT NULL GROUP BY 1`, [yid]),
      db.query(`SELECT COALESCE(NULLIF(s.city, ''), 'Não informado') AS city, count(DISTINCT s.id)::int AS n
                  FROM students s JOIN enrollments e ON e.student_id = s.id JOIN classes c ON c.id = e.class_id
                 WHERE c.school_year_id = $1 GROUP BY 1 ORDER BY n DESC LIMIT 10`, [yid]),
    ]);
    await logExport(ctx, `Gerou relatório de impacto social (${year.name})`);
    return { year, perCourse, totals, volunteers, hours, tutoring, material, outcomes, cities };
  },

  async syllabus(ctx) {
    if (!ctx.perms.can('disciplinas', 'ver') && !ctx.perms.can('cursos', 'ver')) throw forbidden();
    const id = toId(ctx.params.id);
    const course = await ctx.db.one('SELECT * FROM courses WHERE id = $1', [id]);
    if (!course) throw notFound();
    const subjects = await ctx.db.query(
      `SELECT DISTINCT ON (s.id) s.*, x.workload_hours AS matrix_workload, x.level, x.position
         FROM course_subjects x JOIN subjects s ON s.id = x.subject_id WHERE x.course_id = $1 ORDER BY s.id, x.position`, [id]);
    subjects.sort((a, b) => a.position - b.position || a.name.localeCompare(b.name));
    const matrix = await ctx.db.query(
      `SELECT x.level, s.name, COALESCE(x.workload_hours, s.workload_hours) AS workload_hours
         FROM course_subjects x JOIN subjects s ON s.id = x.subject_id WHERE x.course_id = $1 ORDER BY x.level, x.position`, [id]);
    await logExport(ctx, `Gerou ementário do curso ${course.name}`);
    return { course, subjects, matrix };
  },
};

export { currentYear, badRequest };
