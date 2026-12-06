// Relatórios acadêmicos em PDF (e CSV). Cada função gera um documento com o cabeçalho da escola.
import { html, mount, on } from '../core/dom.js';
import { api } from '../core/api.js';
import { can, scope, options, listItems, listLabel, school, settings } from '../core/store.js';
import { ic, toast, toastError, pageHeader, downloadFile, toCSV } from '../core/ui.js';
import { createPdf } from '../core/pdf.js';
import { fmtGrade, fmtPct, fmtDate, fmtCPF, fmtInt, mdPlain, today } from '../core/format.js';

const g = (v) => fmtGrade(v);
const slug = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').toLowerCase();

// ---------------------------------------------------------------------------
function reportCardTable(pdf, rc) {
  const terms = rc.rules.terms;
  const hasRF = rc.rules.mode === 'nota_frequencia' && rc.rules.final_exam;
  const head = [['Disciplina', ...terms.map((t) => t.name.replace(/º Bimestre|º Ciclo de simulados/, 'º')), ...(hasRF ? ['Rec. final'] : []), 'Média', 'Faltas', 'Freq.', 'Situação']];
  const body = rc.subjects.map((s) => [
    s.subject_name, ...terms.map((t) => { const x = s.terms?.[t.key]; return x?.rec !== null && x?.rec !== undefined && x.rec > (x.avg ?? -1) ? `${g(x.final)}*` : g(x?.final); }),
    ...(hasRF ? [g(s.rf)] : []), g(s.final_average), String(s.absences ?? 0), fmtPct(s.attendance), s.situation_label,
  ]);
  pdf.y = pdf.autoTable({ startY: pdf.y, head, body, columnStyles: { 0: { cellWidth: 46, fontStyle: 'bold', halign: 'left' } }, styles: { halign: 'center' }, headStyles: { halign: 'center' } }) + 6;
  pdf.paragraph(`Média geral: ${g(rc.average)}    Frequência geral: ${fmtPct(rc.attendance)}    Situação: ${rc.overall.label}`, { bold: true, size: 10 });
  const rules = rc.rules.mode === 'acompanhamento' ? 'Curso preparatório: notas de simulados para acompanhamento, sem reprovação.'
    : rc.rules.mode === 'frequencia' ? `Certificação por frequência mínima de ${fmtPct(rc.rules.min_attendance)}.`
      : `Aprovação com média mínima ${g(rc.rules.min_grade)} e frequência mínima ${fmtPct(rc.rules.min_attendance)}. * nota substituída pela recuperação da etapa.`;
  pdf.paragraph(rules, { size: 8, color: [107, 99, 92] });
}

export async function reportCardPdf(rc) {
  const pdf = await createPdf({ title: 'Boletim escolar', subtitle: `${rc.student.name} · RA ${rc.student.ra || '—'} · ${rc.class.name} · ${rc.class.course_name} · Ano letivo ${rc.class.year_name}` });
  reportCardTable(pdf, rc);
  pdf.signature(['Secretaria escolar', 'Responsável']);
  pdf.finish(`boletim-${slug(rc.student.name)}-${rc.class.year_name}.pdf`);
}

/** Boletins de todos os alunos da turma (uma página por aluno). */
export async function classReportCardsPdf(classId) {
  const r = await api.get(`/reports/class-results/${classId}`, { export: 1 });
  const active = r.enrollments.filter((e) => !['transferido', 'desistente'].includes(e.status));
  if (!active.length) throw new Error('Esta turma não tem alunos ativos.');
  const sub = (e) => `${e.name} · RA ${e.ra || '—'} · ${r.class.name} · ${r.class.course_name} · Ano letivo ${r.class.year_name}`;
  const pdf = await createPdf({ title: 'Boletim escolar', subtitle: sub(active[0]) });
  active.forEach((e, i) => {
    if (i) pdf.newPage('Boletim escolar', sub(e));
    reportCardTable(pdf, {
      rules: r.rules, average: e.average, attendance: e.attendance, overall: e.overall,
      subjects: r.subjects.map((s) => ({ ...s, ...e.results[s.id] })),
    });
    pdf.signature(['Secretaria escolar', 'Responsável']);
  });
  pdf.finish(`boletins-${slug(r.class.name)}.pdf`);
}

export async function transcriptPdf(t) {
  const s = t.student;
  const pdf = await createPdf({ title: 'Histórico escolar', subtitle: `${s.name}${s.social_name ? ` (${s.social_name})` : ''} · RA ${s.ra || '—'}` });
  pdf.y = pdf.autoTable({
    startY: pdf.y, theme: 'plain', styles: { fontSize: 9, cellPadding: 1.2 },
    body: [
      ['Data de nascimento', fmtDate(s.birth_date), 'CPF', s.cpf ? fmtCPF(s.cpf) : '—'],
      ['Responsável', s.guardian_name || '—', 'Naturalidade / cidade', [s.city, s.state].filter(Boolean).join('/') || '—'],
    ],
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 36 }, 2: { fontStyle: 'bold', cellWidth: 40 } },
  }) + 4;
  for (const e of t.enrollments) {
    pdf.paragraph(`${e.year_name} · ${e.course_name} · ${e.class_name}${e.live ? ' (em andamento – resultado parcial)' : ''}`, { bold: true, size: 10.5, color: [44, 122, 122] });
    pdf.y = pdf.autoTable({
      startY: pdf.y, head: [['Área', 'Componente curricular', 'C.H.', 'Média final', 'Freq.', 'Situação']],
      body: e.subjects.map((x) => [x.area || '—', x.subject_name, x.workload_hours ?? '—', g(x.final_average), fmtPct(x.attendance), x.situation_label]),
      foot: [['', 'Carga horária total', String(e.total_workload || '—'), '', '', e.overall?.label || '—']],
      footStyles: { fillColor: [252, 251, 250], textColor: [62, 54, 50], fontStyle: 'bold' },
      columnStyles: { 0: { cellWidth: 38 }, 2: { halign: 'center' }, 3: { halign: 'center' }, 4: { halign: 'center' } },
    }) + 7;
  }
  if (!t.enrollments.length) pdf.paragraph('Nenhuma matrícula registrada.');
  pdf.paragraph(`Documento emitido pelo ${school().system_name || 'Sanquim ERP'} em ${fmtDate(today())}. Resultados de turmas encerradas são definitivos; turmas em andamento aparecem como parciais.`, { size: 8, color: [107, 99, 92] });
  pdf.signature([`Secretaria escolar${school().secretary ? ` – ${school().secretary}` : ''}`, `Direção${school().director ? ` – ${school().director}` : ''}`]);
  pdf.finish(`historico-${slug(s.name)}.pdf`);
}

export async function classResultsPdf(r) {
  const pdf = await createPdf({ title: 'Ata de resultados', subtitle: `${r.class.name} · ${r.class.course_name} · Ano letivo ${r.class.year_name}${r.class.status === 'encerrada' ? ' · Turma encerrada' : ' · Resultado parcial (turma aberta)'}`, orientation: 'landscape' });
  const codes = r.subjects.map((s) => s.subject_code || s.subject_name.slice(0, 4));
  pdf.y = pdf.autoTable({
    startY: pdf.y, styles: { fontSize: 7.5, halign: 'center', cellPadding: 1.3 },
    head: [['Nº', 'Aluno', ...codes, 'Média', 'Freq.', 'Situação']],
    body: r.enrollments.map((e, i) => [i + 1, e.name, ...r.subjects.map((s) => g(e.results[s.id].final_average)), g(e.average), fmtPct(e.attendance), ['transferido', 'desistente'].includes(e.status) ? listLabel('enrollment_status', e.status) : e.overall.label]),
    columnStyles: { 1: { halign: 'left', cellWidth: 52 } },
  }) + 5;
  pdf.paragraph(`Legenda: ${r.subjects.map((s, i) => `${codes[i]} = ${s.subject_name}`).join(' · ')}`, { size: 7.5, color: [107, 99, 92] });
  pdf.signature(['Professor(a) responsável', 'Coordenação pedagógica', 'Secretaria escolar']);
  pdf.finish(`ata-${slug(r.class.name)}.pdf`);
}

export async function attendancePdf(csId) {
  const d = await api.get(`/reports/attendance/${csId}`, { export: 1 });
  const cs = d.classSubject;
  const pdf = await createPdf({ title: 'Diário de classe', subtitle: `${cs.subject_name} · ${cs.class_name} · ${cs.course_name} · ${cs.year_name} · Professor(a): ${cs.teacher_name || '—'}`, orientation: 'landscape' });
  const lessons = [...d.lessons].reverse();
  const rec = new Map(d.records.map((r) => [`${r.lesson_id}:${r.enrollment_id}`, r]));
  const chunk = 22;
  for (let i = 0; i < Math.max(1, lessons.length); i += chunk) {
    const part = lessons.slice(i, i + chunk);
    pdf.y = pdf.autoTable({
      startY: pdf.y, styles: { fontSize: 7, halign: 'center', cellPadding: 1 },
      head: [['Aluno', ...part.map((l) => fmtDate(l.lesson_date).slice(0, 5)), ...(i + chunk >= lessons.length ? ['Faltas', 'Freq.'] : [])]],
      body: d.roster.map((r) => {
        const s = d.summary[r.enrollment_id] || {};
        return [r.name, ...part.map((l) => { const x = rec.get(`${l.id}:${r.enrollment_id}`); return !x ? '–' : x.present ? '•' : x.justified ? 'J' : 'F'; }), ...(i + chunk >= lessons.length ? [String(s.counted ?? 0), fmtPct(s.pct)] : [])];
      }),
      columnStyles: { 0: { halign: 'left', cellWidth: 55 } },
    }) + 5;
  }
  pdf.paragraph('Legenda: • presente · F falta · J falta justificada', { size: 8, color: [107, 99, 92] });
  pdf.y += 2;
  pdf.y = pdf.autoTable({ startY: pdf.y, head: [['Data', 'Etapa', 'Aulas', 'Conteúdo trabalhado', 'Faltas']], body: lessons.map((l) => [fmtDate(l.lesson_date), d.terms.find((t) => t.key === l.term_key)?.name || l.term_key, l.lesson_count, l.topic || '—', l.absent_count]), columnStyles: { 3: { cellWidth: 140 } } }) + 4;
  pdf.signature(['Professor(a)', 'Coordenação pedagógica']);
  pdf.finish(`diario-${slug(cs.subject_name)}-${slug(cs.class_name)}.pdf`);
}

export async function syllabusPdf(courseId) {
  const d = await api.get(`/reports/syllabus/${courseId}`, { export: 1 });
  const pdf = await createPdf({ title: `Ementário · ${d.course.name}`, subtitle: [d.course.description, d.course.target ? `Público-alvo: ${d.course.target}` : '', d.course.duration ? `Duração: ${d.course.duration}` : ''].filter(Boolean).join(' · ') });
  if (d.matrix.length) {
    pdf.paragraph('Matriz curricular', { bold: true, size: 11, color: [44, 122, 122] });
    pdf.y = pdf.autoTable({ startY: pdf.y, head: [['Série / etapa', 'Componente curricular', 'C.H. anual']], body: d.matrix.map((m) => [m.level || '—', m.name, m.workload_hours ?? '—']), columnStyles: { 2: { halign: 'center' } } }) + 8;
  }
  writeSubjects(pdf, d.subjects);
  pdf.finish(`ementario-${slug(d.course.code || d.course.name)}.pdf`);
}

function writeSubjects(pdf, subjects) {
  const H = pdf.doc.internal.pageSize.getHeight();
  for (const s of subjects) {
    if (pdf.y > H - 60) { pdf.doc.addPage(); pdf.y = 18; }
    pdf.paragraph(`${s.name}${s.code ? ` (${s.code})` : ''}`, { bold: true, size: 12, color: [62, 54, 50], gap: 5.5 });
    pdf.paragraph(`Área: ${s.area || '—'} · Carga horária: ${s.matrix_workload ?? s.workload_hours ?? '—'} h`, { size: 8.5, color: [107, 99, 92] });
    for (const [label, key] of [['Ementa', 'syllabus'], ['Objetivos', 'objectives'], ['Conteúdo programático', 'program'], ['Metodologia', 'methodology'], ['Critérios de avaliação', 'evaluation'], ['Bibliografia', 'bibliography']]) {
      if (!s[key]) continue;
      pdf.y += 1;
      pdf.paragraph(label, { bold: true, size: 9.5, color: [44, 122, 122] });
      pdf.paragraph(mdPlain(s[key]), { size: 9 });
    }
    pdf.y += 5;
  }
}

export async function subjectPlanPdf(s) {
  const pdf = await createPdf({ title: `Plano de ensino · ${s.name}`, subtitle: `Código ${s.code || '—'} · ${s.area || ''}` });
  writeSubjects(pdf, [s]);
  pdf.finish(`plano-de-ensino-${slug(s.code || s.name)}.pdf`);
}

// ---------------------------------------------------------------------------
async function studentsListPdf(rows, desc) {
  const pdf = await createPdf({ title: 'Lista de alunos', subtitle: desc, orientation: 'landscape' });
  pdf.y = pdf.autoTable({ startY: pdf.y, head: [['Nº', 'RA', 'Aluno', 'Nascimento', 'Telefone', 'Responsável', 'Tel. responsável', 'Turma(s)', 'Situação']],
    body: rows.map((r, i) => [i + 1, r.ra || '—', r.name, fmtDate(r.birth_date), r.phone || '—', r.guardian_name || '—', r.guardian_phone || '—', r.classes || '—', listLabel('student_status', r.status)]),
    styles: { fontSize: 7.8 } });
  pdf.finish(`lista-alunos-${today()}.pdf`);
}

async function performancePdf(d) {
  const pdf = await createPdf({ title: 'Desempenho por disciplina', subtitle: `Ano letivo ${d.year.name} · média mínima ${g(settings().academic?.min_grade)}`, orientation: 'landscape' });
  pdf.y = pdf.autoTable({ startY: pdf.y, head: [['Turma', 'Disciplina', 'Professor(a)', 'Alunos', 'Média da turma', 'Abaixo da média', 'Frequência média']],
    body: d.rows.map((r) => [r.class_name, r.subject, r.teacher || '—', r.students, r.mode === 'frequencia' ? 'n/a' : g(r.average), r.mode === 'nota_frequencia' ? `${r.below} (${r.below_pct ?? 0}%)` : 'n/a', fmtPct(r.attendance)]),
    columnStyles: { 3: { halign: 'center' }, 4: { halign: 'center' }, 5: { halign: 'center' }, 6: { halign: 'center' } } });
  pdf.finish(`desempenho-${d.year.name}.pdf`);
}

async function impactPdf(d) {
  const sc = school();
  const pdf = await createPdf({ title: `Relatório de impacto social · ${d.year.name}`, subtitle: `${sc.legal_name || sc.name}${sc.cnpj ? ` · CNPJ ${sc.cnpj}` : ''} · ${sc.mission || ''}` });
  const bond = (b) => d.volunteers.find((v) => v.bond === b)?.n || 0;
  const hours = (b) => d.hours.filter((h) => (b ? h.bond === b : true)).reduce((a, h) => a + h.lessons, 0);
  const tut = (k) => d.tutoring.find((x) => x.kind === k) || { n: 0, students: 0 };
  pdf.y = pdf.autoTable({ startY: pdf.y, theme: 'plain', styles: { fontSize: 10.5, cellPadding: 2 }, columnStyles: { 0: { fontStyle: 'bold', cellWidth: 110 }, 1: { halign: 'right', textColor: [44, 122, 122], fontStyle: 'bold' } },
    body: [
      ['Pessoas atendidas (alunos únicos)', fmtInt(d.totals.students)],
      ['Matrículas no ano', fmtInt(d.totals.enrollments)],
      ['Professores voluntários atuando', fmtInt(bond('voluntario'))],
      ['Aulas ministradas (tempos)', fmtInt(hours())],
      ['…das quais por voluntários', fmtInt(hours('voluntario'))],
      ['Tutorias individuais realizadas', `${fmtInt(tut('tutoria').n)} (${fmtInt(tut('tutoria').students)} alunos)`],
      ['Reuniões com famílias', `${fmtInt(tut('reuniao_familia').n)} (${fmtInt(tut('reuniao_familia').students)} famílias)`],
      ['Alunos isentos do material didático', fmtInt(d.material.find((m) => m.material_status === 'isento')?.n || 0)],
      ['Desistências', fmtInt(d.totals.dropouts)],
    ] }) + 6;
  pdf.paragraph('Atendimento por curso', { bold: true, size: 11, color: [44, 122, 122] });
  pdf.y = pdf.autoTable({ startY: pdf.y, head: [['Curso', 'Tipo', 'Turmas', 'Alunos']], body: d.perCourse.map((c) => [c.name, listLabel('course_kind', c.kind), c.classes, c.students]) }) + 6;
  if (d.outcomes.length) {
    pdf.paragraph('Resultados das turmas encerradas', { bold: true, size: 11, color: [44, 122, 122] });
    const label = { aprovado: 'Aprovados', aprovado_rf: 'Aprovados após recuperação', reprovado: 'Reprovados', reprovado_frequencia: 'Reprovados por frequência', concluido: 'Concluíram (preparatórios)', certificado: 'Certificados (cursos livres)', frequencia_insuficiente: 'Frequência insuficiente', recuperacao_final: 'Em recuperação' };
    pdf.y = pdf.autoTable({ startY: pdf.y, head: [['Resultado', 'Alunos']], body: d.outcomes.map((o) => [label[o.final_situation] || o.final_situation, o.n]) }) + 6;
  }
  if (d.cities.length) {
    pdf.paragraph('Origem dos alunos', { bold: true, size: 11, color: [44, 122, 122] });
    pdf.y = pdf.autoTable({ startY: pdf.y, head: [['Cidade', 'Alunos']], body: d.cities.map((c) => [c.city, c.n]) }) + 6;
  }
  pdf.paragraph('Dados extraídos automaticamente do sistema de gestão acadêmica. Adequado para prestação de contas e para a página de Transparência.', { size: 8, color: [107, 99, 92] });
  pdf.finish(`impacto-social-${d.year.name}.pdf`);
}

// ---------------------------------------------------------------------------
export async function reportsPage(view) {
  const exp = can('relatorios', 'exportar');
  const all = scope('relatorios') === 'todos';
  const [classes, years, courses] = await Promise.all([options('classes', { fresh: true }).catch(() => []), options('school_years').catch(() => []), options('courses').catch(() => [])]);
  const cs = can('frequencia') || can('relatorios') ? await api.get('/class-subjects', { module: can('frequencia') ? 'frequencia' : 'notas' }).catch(() => []) : [];
  const sel = (id, items, { blank, map = (x) => ({ v: x.id, l: `${x.label}${x.sub ? ` · ${x.sub}` : ''}`, s: x.sub === 'atual' }) } = {}) => html`<select class="select" id="${id}">${blank ? html`<option value="">${blank}</option>` : ''}${items.map((x) => { const o = map(x); return html`<option value="${o.v}" ${o.s ? 'selected' : ''}>${o.l}</option>`; })}</select>`;
  const card = (key, iconName, title, desc, body, buttons) => html`<div class="card" data-report="${key}"><div class="row nowrap mb-2" style="align-items:flex-start"><div class="kpi"><div class="ico teal">${ic(iconName, 'lg')}</div></div><div class="grow"><h3>${title}</h3><p class="small muted" style="margin:2px 0 0">${desc}</p></div></div>
    <div class="stack">${body}<div class="row end">${buttons}</div></div></div>`;
  const pdfBtn = (k, label = 'Gerar PDF') => (exp ? html`<button class="btn btn-primary btn-sm" data-go="${k}">${ic('file-down', 'sm')}${label}</button>` : html`<span class="xs muted">Sem permissão para exportar.</span>`);

  mount(view, html`
    ${pageHeader({ title: 'Relatórios', subtitle: 'Documentos em PDF prontos para imprimir ou enviar, com o cabeçalho da escola. Toda geração fica registrada na auditoria.' })}
    <div class="grid grid-2">
      ${card('boletins', 'file-text', 'Boletins da turma', 'Um boletim por aluno, com notas por etapa, frequência e situação.', html`<div class="field"><label for="r_cls1">Turma</label>${sel('r_cls1', classes)}</div>`, pdfBtn('boletins'))}
      ${card('ata', 'award', 'Ata de resultados', 'Mapa da turma: média final por disciplina, frequência e situação de cada aluno.', html`<div class="field"><label for="r_cls2">Turma</label>${sel('r_cls2', classes)}</div>`, pdfBtn('ata'))}
      ${card('lista', 'users', 'Lista de alunos', 'Com contatos do aluno e do responsável. Útil para chamada impressa e reuniões.', html`<div class="grid grid-2">
          <div class="field"><label for="r_cls3">Turma</label>${sel('r_cls3', classes, { blank: 'Todas' })}</div>
          <div class="field"><label for="r_st">Situação</label><select class="select" id="r_st"><option value="">Todas</option>${listItems('student_status').map((s) => html`<option value="${s.value}" ${s.value === 'ativo' ? 'selected' : ''}>${s.label}</option>`)}</select></div></div>`,
        html`${exp ? html`<button class="btn btn-secondary btn-sm" data-go="lista-csv">${ic('download', 'sm')}CSV</button>` : ''}${pdfBtn('lista')}`)}
      ${card('diario', 'calendar-check', 'Diário de classe', 'Chamada por aula (presença/falta/justificada), conteúdo trabalhado e frequência final.', html`<div class="field"><label for="r_cs">Turma e disciplina</label>${sel('r_cs', cs, { map: (x) => ({ v: x.id, l: `${x.class_name} · ${x.subject_name}` }) })}</div>`, pdfBtn('diario'))}
      ${card('desempenho', 'chart-column', 'Desempenho por disciplina', 'Média da turma, quantos estão abaixo da média e frequência média, por disciplina.', html`<div class="field"><label for="r_y1">Ano letivo</label>${sel('r_y1', years)}</div>`, pdfBtn('desempenho'))}
      ${all ? card('impacto', 'hand-heart', 'Impacto social (Transparência)', 'Pessoas atendidas, aulas dadas por voluntários, tutorias, reuniões com famílias e resultados. Ideal para a prestação de contas da ONG.', html`<div class="field"><label for="r_y2">Ano letivo</label>${sel('r_y2', years)}</div>`, pdfBtn('impacto')) : ''}
      ${can('disciplinas') || can('cursos') ? card('ementario', 'book-open', 'Ementário do curso', 'Matriz curricular e plano de ensino de todas as disciplinas (ementa, objetivos, conteúdo e bibliografia).', html`<div class="field"><label for="r_co">Curso</label>${sel('r_co', courses)}</div>`, pdfBtn('ementario')) : ''}
      ${can('historico') ? card('historico', 'scroll-text', 'Histórico escolar', 'Emitido por aluno, com todas as matrículas e resultados.', html`<p class="small muted">Abra a tela de histórico e escolha o aluno.</p>`, html`<a class="btn btn-secondary btn-sm" href="#/historico">${ic('arrow-right', 'sm')}Abrir histórico</a>`) : ''}
    </div>`);

  on(view, 'click', '[data-go]', async (e, b) => {
    const k = b.dataset.go;
    const v = (id) => view.querySelector(`#${id}`)?.value;
    b.disabled = true;
    const old = b.innerHTML;
    b.innerHTML = `${ic('loader-circle', 'spin sm')}Gerando…`;
    try {
      if (k === 'boletins') { if (!v('r_cls1')) throw new Error('Escolha a turma.'); await classReportCardsPdf(v('r_cls1')); }
      else if (k === 'ata') { if (!v('r_cls2')) throw new Error('Escolha a turma.'); await classResultsPdf(await api.get(`/reports/class-results/${v('r_cls2')}`, { export: 1 })); }
      else if (k === 'lista' || k === 'lista-csv') {
        const r = await api.get('/reports/students', { class_id: v('r_cls3'), status: v('r_st'), export: 1 });
        const desc = `${v('r_cls3') ? classes.find((c) => String(c.id) === v('r_cls3'))?.label : 'Todas as turmas'} · ${v('r_st') ? listLabel('student_status', v('r_st')) : 'todas as situações'} · ${r.rows.length} aluno(s)`;
        if (k === 'lista') await studentsListPdf(r.rows, desc);
        else downloadFile(`lista-alunos-${today()}.csv`, toCSV(r.rows, [{ key: 'ra', label: 'RA' }, { key: 'name', label: 'Aluno' }, { label: 'Nascimento', value: (x) => fmtDate(x.birth_date) }, { key: 'phone', label: 'Telefone' }, { key: 'email', label: 'E-mail' }, { key: 'guardian_name', label: 'Responsável' }, { key: 'guardian_phone', label: 'Tel. responsável' }, { key: 'classes', label: 'Turmas' }, { key: 'preceptor_name', label: 'Preceptor' }, { label: 'Situação', value: (x) => listLabel('student_status', x.status) }]), 'text/csv;charset=utf-8');
      }
      else if (k === 'diario') { if (!v('r_cs')) throw new Error('Escolha a turma e a disciplina.'); await attendancePdf(v('r_cs')); }
      else if (k === 'desempenho') await performancePdf(await api.get('/reports/subject-performance', { school_year_id: v('r_y1'), export: 1 }));
      else if (k === 'impacto') await impactPdf(await api.get('/reports/impact', { school_year_id: v('r_y2'), export: 1 }));
      else if (k === 'ementario') { if (!v('r_co')) throw new Error('Escolha o curso.'); await syllabusPdf(v('r_co')); }
      toast('Documento gerado.', 'success');
    } catch (err) { toastError(err); }
    b.disabled = false; b.innerHTML = old;
  });
}
