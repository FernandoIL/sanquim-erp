// Boletim e histórico escolar.
import { html, mount, on } from '../core/dom.js';
import { api } from '../core/api.js';
import { go } from '../core/router.js';
import { store, can, isStudent, listBadge } from '../core/store.js';
import { ic, toastError, pageHeader, badge, emptyState, loading, kpi } from '../core/ui.js';
import { fmtGrade, fmtPct, fmtDate, fmtCPF } from '../core/format.js';
import { fieldHtml, bindForm } from '../core/form.js';
import { reportCardPdf, transcriptPdf } from './reports.js';

/** Escolha de aluno (para a secretaria/coordenação). */
function studentPicker(view, title, subtitle, onPick) {
  mount(view, html`${pageHeader({ title, subtitle })}
    <div class="card" style="max-width:640px"><div data-pick>${fieldHtml({ name: 'student', label: 'Aluno', type: 'ref', ref: 'students', help: 'Digite pelo menos 2 letras do nome.' }, null)}</div><div data-out class="mt-3"></div></div>`);
  bindForm(view);
  view.querySelector('[data-pick]').addEventListener('combo-change', (e) => onPick(e.detail.id, view.querySelector('[data-out]')));
}

// ---------------------------------------------------------------------------
export async function reportCardIndex(view) {
  if (isStudent()) {
    const my = await api.get('/my');
    if (my.enrollments.length === 1) return go(`/boletim/${my.enrollments[0].id}`, { replace: true });
    mount(view, html`${pageHeader({ title: 'Meu boletim', subtitle: 'Escolha a turma.' })}
      ${my.enrollments.length ? html`<div class="grid grid-3">${my.enrollments.map((e) => html`<a class="card" href="#/boletim/${e.id}"><h3>${e.class_name}</h3><p class="small muted">${e.course_name} · ${e.year_name}</p>${listBadge('enrollment_status', e.status)}</a>`)}</div>`
        : emptyState('Nenhuma matrícula encontrada')}`);
    return;
  }
  studentPicker(view, 'Boletim', 'Escolha o aluno para ver os boletins de cada turma. Para imprimir os boletins de uma turma inteira, use Relatórios.', async (id, out) => {
    mount(out, loading());
    try {
      const enr = await api.get(`/students/${id}/enrollments`);
      mount(out, enr.length ? html`<div class="list">${enr.map((e) => html`<a class="list-link" href="#/boletim/${e.id}">${ic('file-text')}<span class="grow"><b>${e.class_name}</b><span>${e.course_name} · ${e.year_name}</span></span>${listBadge('enrollment_status', e.status)}${ic('chevron-right', 'sm')}</a>`)}</div>`
        : emptyState('Este aluno não tem matrículas'));
    } catch (e) { toastError(e); }
  });
}

export async function reportCardPage(view, { params, setTitle }) {
  const rc = await api.get(`/report-card/${params.id}`);
  setTitle?.(`Boletim · ${rc.student.name}`);
  const terms = rc.rules.terms;
  const hasRF = rc.rules.mode === 'nota_frequencia' && rc.rules.final_exam;
  const min = rc.rules.min_grade;
  const low = (v) => rc.rules.mode === 'nota_frequencia' && v !== null && v !== undefined && v < min;
  mount(view, html`
    ${pageHeader({
      title: isStudent() ? 'Meu boletim' : `Boletim · ${rc.student.name}`,
      subtitle: `${rc.class.name} · ${rc.class.course_name} · Ano letivo ${rc.class.year_name} · RA ${rc.student.ra || '—'}`,
      crumbs: isStudent() ? [] : [{ label: 'Boletim', href: '/boletim' }, ...(can('alunos') ? [{ label: rc.student.name, href: `/alunos/${rc.student.id}` }] : []), { label: rc.class.name }],
      actions: html`${can('boletim', 'exportar') ? html`<button class="btn btn-primary" data-pdf>${ic('file-down')}Baixar PDF</button>` : ''}
        ${can('historico') ? html`<a class="btn btn-secondary" href="#/historico/${rc.student.id}">${ic('scroll-text')}Histórico</a>` : ''}`,
    })}
    <div class="grid grid-3 mb-3">
      ${rc.rules.mode !== 'frequencia' ? kpi({ label: rc.rules.mode === 'acompanhamento' ? 'Média dos simulados' : 'Média geral', value: fmtGrade(rc.average), sub: rc.rules.mode === 'nota_frequencia' ? `Mínimo para aprovação: ${fmtGrade(min)}` : 'Acompanhamento, sem reprovação', iconName: 'award', tone: 'teal' }) : ''}
      ${kpi({ label: 'Frequência', value: fmtPct(rc.attendance), sub: `Mínimo: ${fmtPct(rc.rules.min_attendance)}`, iconName: 'calendar-check', tone: rc.attendance !== null && rc.attendance < rc.rules.min_attendance ? 'red' : '' })}
      <div class="card"><div class="kpi"><div><div class="lbl">Situação</div><div class="mt-1">${badge(rc.overall.label, rc.overall.tone)}</div><div class="sub mt-1">${rc.class.status === 'encerrada' ? 'Resultado final' : 'Parcial: a turma está em andamento'}</div></div><div class="ico">${ic('badge-check', 'lg')}</div></div></div>
    </div>
    <div class="card pad-0"><div class="sheet" style="max-height:none"><table><thead><tr><th class="stick">Disciplina</th>${terms.map((t) => html`<th>${t.name}</th>`)}${hasRF ? html`<th>Rec. final</th>` : ''}<th>Média final</th><th>Faltas</th><th>Frequência</th><th>Situação</th></tr></thead><tbody>
      ${rc.subjects.map((s) => html`<tr><td class="stick">${s.subject_name}<div class="xs muted" style="font-weight:400">${s.teacher_name || ''}</div></td>
        ${terms.map((t) => { const x = s.terms[t.key]; const replaced = x.rec !== null && x.rec > (x.avg ?? -1); return html`<td class="center"><span class="grade ${low(x.final) ? 'low' : ''}" title="${x.avg !== null ? `Média ${fmtGrade(x.avg)}` : ''}${x.rec !== null ? ` · Recuperação ${fmtGrade(x.rec)}` : ''}">${fmtGrade(x.final)}${replaced ? '*' : ''}</span></td>`; })}
        ${hasRF ? html`<td class="center">${fmtGrade(s.rf)}</td>` : ''}
        <td class="calc"><span class="grade ${low(s.final_average) ? 'low' : ''}">${fmtGrade(s.final_average)}</span></td>
        <td class="center">${s.absences}</td><td class="center">${fmtPct(s.attendance)}</td><td>${badge(s.situation_label, s.tone)}</td></tr>`)}
    </tbody></table></div></div>
    <p class="xs muted mt-1">* Nota da etapa substituída pela recuperação. Passe o mouse sobre a nota para ver a média original. ${rc.rules.mode === 'nota_frequencia' ? `Aprovação: média ≥ ${fmtGrade(min)} e frequência ≥ ${fmtPct(rc.rules.min_attendance)}.` : ''}</p>`);
  on(view, 'click', '[data-pdf]', () => reportCardPdf(rc).catch(toastError));
}

// ---------------------------------------------------------------------------
export async function transcriptIndex(view) {
  if (isStudent()) return go(`/historico/${store.user.student_id}`, { replace: true });
  studentPicker(view, 'Histórico escolar', 'Escolha o aluno para consultar e emitir o histórico escolar.', (id) => go(`/historico/${id}`));
}

export async function transcriptPage(view, { params, setTitle }) {
  const t = await api.get(`/students/${params.id}/transcript`);
  const s = t.student;
  setTitle?.(`Histórico · ${s.name}`);
  mount(view, html`
    ${pageHeader({
      title: isStudent() ? 'Meu histórico escolar' : `Histórico escolar · ${s.name}`,
      subtitle: `RA ${s.ra || '—'}${s.birth_date ? ` · Nascimento ${fmtDate(s.birth_date)}` : ''}${s.cpf ? ` · CPF ${fmtCPF(s.cpf)}` : ''}${s.preceptor_name ? ` · Preceptor(a): ${s.preceptor_name}` : ''}`,
      crumbs: isStudent() ? [] : [{ label: 'Histórico', href: '/historico' }, ...(can('alunos') ? [{ label: s.name, href: `/alunos/${s.id}` }] : [])],
      actions: can('historico', 'exportar') ? html`<button class="btn btn-primary" data-pdf>${ic('file-down')}Emitir PDF</button>` : '',
    })}
    ${t.enrollments.length ? t.enrollments.map((e) => html`<div class="card pad-0 mb-3">
      <div class="card-head" style="padding:18px 20px 0"><div><h3>${e.year_name} · ${e.course_name}</h3><p>${e.class_name}${e.level ? ` · ${e.level}` : ''}${e.shift ? ` · ${e.shift}` : ''}</p></div>
        <div class="row">${e.live ? badge('Em andamento (parcial)', 'teal') : badge('Encerrado', 'gray')}${e.overall ? badge(e.overall.label, e.overall.tone || 'gray') : ''}</div></div>
      <div class="table-wrap"><table class="table responsive compact"><thead><tr><th>Área</th><th>Componente curricular</th><th>C.H.</th><th>Média final</th><th>Frequência</th><th>Situação</th></tr></thead><tbody>
        ${e.subjects.map((x) => html`<tr><td data-label="Área" class="muted">${x.area || '—'}</td><td data-label="Componente" class="strong">${x.subject_name}</td><td data-label="C.H.">${x.workload_hours ?? '—'}</td>
          <td data-label="Média final"><span class="grade">${fmtGrade(x.final_average)}</span></td><td data-label="Frequência">${fmtPct(x.attendance)}</td><td data-label="Situação">${x.situation_label}</td></tr>`)}
      </tbody></table></div><div class="pager"><span>Carga horária total: <b>${e.total_workload || '—'} h</b></span></div></div>`)
      : emptyState('Sem registros', 'Este aluno ainda não tem matrículas.')}`);
  on(view, 'click', '[data-pdf]', () => transcriptPdf(t).catch(toastError));
}
