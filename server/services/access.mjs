// Verificações de acesso por escopo ("todos" x "próprios") para turmas, disciplinas e alunos.
import { forbidden, notFound } from '../http.mjs';
import { classScopeSql, studentScopeSql } from '../entities.mjs';

function binder() {
  const params = [];
  return { params, P: (v) => { params.push(v); return `$${params.length}`; } };
}

/** Garante acesso à turma no módulo/ação. Retorna o escopo. */
export async function assertClass(ctx, classId, module, action = 'ver') {
  const scope = ctx.perms.scope(module, action);
  if (!scope) throw forbidden();
  if (scope === 'todos') return scope;
  const { params, P } = binder();
  const ok = await ctx.db.value(`SELECT count(*)::int FROM classes t WHERE t.id = ${P(Number(classId))} AND (${classScopeSql(ctx, P)})`, params);
  if (!ok) throw forbidden('Esta turma não está entre as suas.');
  return scope;
}

/** Disciplina da turma: no escopo "próprios" só o professor da disciplina (ou o responsável pela turma, para ver). */
export async function assertClassSubject(ctx, csId, module, action = 'ver') {
  const scope = ctx.perms.scope(module, action);
  if (!scope) throw forbidden();
  const cs = await ctx.db.one(
    `SELECT cs.*, c.homeroom_teacher_id, c.status AS class_status, c.name AS class_name
       FROM class_subjects cs JOIN classes c ON c.id = cs.class_id WHERE cs.id = $1`, [Number(csId)]);
  if (!cs) throw notFound('Disciplina da turma não encontrada.');
  if (scope === 'proprios') {
    const tid = ctx.user.teacher_id;
    const own = tid && (cs.teacher_id === tid || (action === 'ver' && cs.homeroom_teacher_id === tid));
    if (!own) throw forbidden('Esta disciplina não está atribuída a você.');
  }
  return { scope, cs };
}

export async function assertStudent(ctx, studentId, module, action = 'ver') {
  const scope = ctx.perms.scope(module, action);
  if (!scope) throw forbidden();
  if (scope === 'todos') return scope;
  const { params, P } = binder();
  const ok = await ctx.db.value(`SELECT count(*)::int FROM students t WHERE t.id = ${P(Number(studentId))} AND (${studentScopeSql(ctx, P)})`, params);
  if (!ok) throw forbidden('Este aluno não está entre os seus.');
  return scope;
}

export async function assertEnrollment(ctx, enrollmentId, module, action = 'ver') {
  const e = await ctx.db.one('SELECT id, student_id, class_id FROM enrollments WHERE id = $1', [Number(enrollmentId)]);
  if (!e) throw notFound('Matrícula não encontrada.');
  const scope = ctx.perms.scope(module, action);
  if (!scope) throw forbidden();
  if (scope === 'proprios') {
    if (ctx.user.student_id) {
      if (e.student_id !== ctx.user.student_id) throw forbidden();
    } else {
      await assertClass(ctx, e.class_id, 'turmas', 'ver').catch(() => { throw forbidden('Esta matrícula não é de uma turma sua.'); });
    }
  }
  return e;
}
