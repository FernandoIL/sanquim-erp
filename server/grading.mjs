// =====================================================================
// Cálculo de médias, frequência e situação final.
// As regras vêm de: Configurações > Regras acadêmicas (padrão da escola)
// e podem ser sobrescritas por curso (Cursos > Regras de avaliação).
// =====================================================================

export const SITUATIONS = {
  cursando: { label: 'Cursando', tone: 'teal' },
  em_risco: { label: 'Cursando – atenção', tone: 'yellow' },
  aprovado: { label: 'Aprovado', tone: 'green' },
  aprovado_rf: { label: 'Aprovado após recuperação', tone: 'green' },
  recuperacao_final: { label: 'Recuperação final', tone: 'yellow' },
  reprovado: { label: 'Reprovado', tone: 'red' },
  reprovado_frequencia: { label: 'Reprovado por frequência', tone: 'red' },
  acompanhamento: { label: 'Em acompanhamento', tone: 'teal' },
  concluido: { label: 'Concluído', tone: 'green' },
  certificado: { label: 'Concluído com certificado', tone: 'green' },
  frequencia_insuficiente: { label: 'Frequência insuficiente', tone: 'red' },
};

const num = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));

export class GradeCalculator {
  /**
   * @param {object} course   { terms, grading }
   * @param {object} academic configurações acadêmicas da escola
   */
  constructor(course, academic = {}) {
    const g = course?.grading || {};
    this.terms = Array.isArray(course?.terms) && course.terms.length ? course.terms : [{ key: 'U', name: 'Etapa única', weight: 1 }];
    this.mode = g.mode || 'nota_frequencia';
    this.max = num(academic.grade_max) || 10;
    this.minGrade = num(g.min_grade) ?? num(academic.min_grade) ?? 6;
    this.minAttendance = num(g.min_attendance) ?? num(academic.min_attendance) ?? 75;
    this.recoveryRule = g.recovery_rule || academic.recovery_rule || 'substitui_se_maior';
    this.finalExam = g.final_exam ?? academic.final_exam ?? true;
    this.finalExamMin = num(academic.final_exam_min_average) ?? 3;
    this.finalExamPass = num(academic.final_exam_pass_grade) ?? 5;
    this.decimals = num(academic.decimals) ?? 1;
    this.rounding = academic.rounding || 'decimal';
  }

  round(v) {
    if (v === null || v === undefined || Number.isNaN(v)) return null;
    if (this.rounding === 'meio_ponto') return Math.round(v * 2) / 2;
    const f = 10 ** this.decimals;
    return Math.round((v + Number.EPSILON) * f) / f;
  }

  /** Converte a nota para a escala da escola (ex.: 8/20 -> 4,0). */
  scale(score, maxScore) {
    const s = num(score);
    if (s === null) return null;
    const m = num(maxScore) || this.max;
    return (s / m) * this.max;
  }

  /**
   * Calcula o resultado de UM aluno em UMA disciplina.
   * @param {Array} assessments [{id, term_key, weight, max_score, is_recovery}]
   * @param {Map}   scores      Map(assessment_id -> nota)
   * @param {object} att        { total, absences } em número de aulas
   * @param {object} opts       { closing: true } ao encerrar a turma
   */
  compute(assessments, scores, att = null, opts = {}) {
    const terms = {};
    let pending = 0;

    for (const t of this.terms) {
      const regular = assessments.filter((a) => a.term_key === t.key && !a.is_recovery);
      const recovery = assessments.filter((a) => a.term_key === t.key && a.is_recovery);
      let sum = 0, sw = 0, graded = 0, plain = 0;
      for (const a of regular) {
        const s = this.scale(scores.get(a.id), a.max_score);
        if (s === null) { pending++; continue; }
        const w = num(a.weight) ?? 1;
        sum += s * w; sw += w; plain += s; graded++;
      }
      const avg = graded ? (sw > 0 ? sum / sw : plain / graded) : null;
      let rec = null;
      for (const a of recovery) {
        const s = this.scale(scores.get(a.id), a.max_score);
        if (s !== null) rec = rec === null ? s : Math.max(rec, s);
      }
      let final = avg;
      if (rec !== null) {
        if (avg === null) final = rec;
        else if (this.recoveryRule === 'substitui_se_maior') final = Math.max(avg, rec);
        else if (this.recoveryRule === 'media_se_maior') final = rec > avg ? (avg + rec) / 2 : avg;
      }
      terms[t.key] = { avg: this.round(avg), rec: this.round(rec), final: this.round(final), assessments: regular.length, graded };
    }

    let sum = 0, sw = 0, filled = 0;
    for (const t of this.terms) {
      const f = terms[t.key].final;
      if (f === null) continue;
      const w = num(t.weight) ?? 1;
      sum += f * w; sw += w; filled++;
    }
    const average = filled ? this.round(sw > 0 ? sum / sw : null) : null;
    const complete = filled === this.terms.length;

    let rf = null;
    for (const a of assessments.filter((x) => x.term_key === 'RF')) {
      const s = this.scale(scores.get(a.id), a.max_score);
      if (s !== null) rf = rf === null ? s : Math.max(rf, s);
    }

    const lessons = att?.total ? Number(att.total) : 0;
    const absences = att?.absences ? Number(att.absences) : 0;
    const attendance = lessons > 0 ? Math.round(((lessons - absences) / lessons) * 1000) / 10 : null;

    const { code, finalAverage } = this.situation({ average, attendance, complete, rf, closing: !!opts.closing });
    const sit = SITUATIONS[code];
    return {
      terms, average, final_average: finalAverage ?? average, rf: this.round(rf),
      attendance, lessons, absences, complete, pending,
      situation: code, situation_label: sit.label, tone: sit.tone,
    };
  }

  situation({ average, attendance, complete, rf, closing }) {
    const lowAtt = attendance !== null && attendance < this.minAttendance;
    if (this.mode === 'acompanhamento') return { code: closing ? 'concluido' : 'acompanhamento' };
    if (this.mode === 'frequencia') {
      if (!closing) return { code: lowAtt ? 'em_risco' : 'cursando' };
      return { code: lowAtt ? 'frequencia_insuficiente' : 'certificado' };
    }
    if (!complete && !closing) {
      const risk = lowAtt || (average !== null && average < this.minGrade);
      return { code: risk ? 'em_risco' : 'cursando' };
    }
    if (lowAtt) return { code: 'reprovado_frequencia' };
    if (average === null) return { code: closing ? 'reprovado' : 'cursando' };
    if (average >= this.minGrade) return { code: 'aprovado' };
    if (this.finalExam && average >= this.finalExamMin) {
      if (rf === null) return { code: closing ? 'reprovado' : 'recuperacao_final' };
      const after = this.round((average + rf) / 2);
      return { code: after >= this.finalExamPass ? 'aprovado_rf' : 'reprovado', finalAverage: after };
    }
    return { code: 'reprovado' };
  }

  /** Situação geral da matrícula a partir das disciplinas. */
  static overall(results, mode) {
    const codes = results.map((r) => r.situation);
    if (!codes.length) return { code: 'cursando', ...SITUATIONS.cursando };
    let code;
    if (mode === 'acompanhamento') code = codes.every((c) => c === 'concluido') ? 'concluido' : 'acompanhamento';
    else if (codes.includes('reprovado_frequencia')) code = 'reprovado_frequencia';
    else if (codes.includes('frequencia_insuficiente')) code = 'frequencia_insuficiente';
    else if (codes.includes('reprovado')) code = 'reprovado';
    else if (codes.includes('recuperacao_final')) code = 'recuperacao_final';
    else if (codes.includes('em_risco')) code = 'em_risco';
    else if (codes.includes('cursando')) code = 'cursando';
    else if (codes.every((c) => c === 'certificado')) code = 'certificado';
    else if (codes.includes('aprovado_rf')) code = 'aprovado_rf';
    else code = 'aprovado';
    return { code, ...SITUATIONS[code] };
  }
}

/** Escore SUS (System Usability Scale): 10 respostas de 1 a 5 -> 0 a 100. */
export function susScore(answers) {
  if (!Array.isArray(answers) || answers.length !== 10) throw new Error('O SUS tem 10 perguntas.');
  let sum = 0;
  answers.forEach((a, i) => {
    const v = Number(a);
    if (!Number.isInteger(v) || v < 1 || v > 5) throw new Error('Respostas devem ir de 1 a 5.');
    sum += i % 2 === 0 ? v - 1 : 5 - v;
  });
  return sum * 2.5;
}

export function susGrade(score) {
  if (score === null || score === undefined) return null;
  // Faixas usuais da literatura do SUS (média de referência = 68)
  if (score > 80.3) return { grade: 'A', label: 'Excelente' };
  if (score >= 68) return { grade: 'B', label: 'Bom (acima da média)' };
  if (score >= 51) return { grade: 'D', label: 'Abaixo da média' };
  return { grade: 'F', label: 'Inaceitável' };
}
