// Diário de classe: chamada (presente / falta / falta justificada), conteúdo e frequência.
import { html, mount, on, esc } from '../core/dom.js';
import { api } from '../core/api.js';
import { setGuard } from '../core/router.js';
import { can, listLabel } from '../core/store.js';
import { ic, toast, toastError, confirmDialog, pageHeader, badge, emptyState, tabsHtml } from '../core/ui.js';
import { fmtDate, fmtPct, today } from '../core/format.js';
import { attendancePdf } from './reports.js';

export async function attendancePage(view, { params, query, setTitle }) {
  const csId = Number(params.id);
  let data = await api.get(`/attendance/${csId}`);
  const cs = data.classSubject;
  setTitle?.(`Frequência · ${cs.subject_name}`);
  let tab = query.aba || (data.canEdit ? 'chamada' : 'aulas');
  let editing = null; // aula em edição
  let marks = new Map(); // enrollment_id -> 'P' | 'F' | 'J'
  let dirty = false;
  setGuard(() => dirty);

  const activeRoster = () => data.roster.filter((r) => !['transferido', 'desistente'].includes(r.status));
  const resetMarks = (records) => {
    marks = new Map(activeRoster().map((r) => [r.enrollment_id, 'P']));
    for (const rec of records || []) marks.set(rec.enrollment_id, rec.present ? 'P' : rec.justified ? 'J' : 'F');
  };
  resetMarks();

  mount(view, html`
    ${pageHeader({
      title: `${cs.subject_name} · ${cs.class_name}`,
      subtitle: html`${cs.course_name} · ${cs.year_name} · Professor(a): <b>${cs.teacher_name || '—'}</b>`,
      crumbs: [{ label: 'Frequência', href: '/frequencia' }, { label: cs.class_name, href: `/turmas/${cs.class_id}` }, { label: cs.subject_name }],
      actions: html`${can('relatorios', 'exportar') || can('frequencia', 'exportar') ? html`<button class="btn btn-secondary" data-pdf>${ic('printer')}Diário em PDF</button>` : ''}
        ${can('notas') ? html`<a class="btn btn-ghost" href="#/notas/${csId}">${ic('notebook-pen')}Notas</a>` : ''}`,
    })}
    ${cs.class_status === 'encerrada' ? html`<div class="alert warn mb-2">${ic('lock')}<div>Turma encerrada: a frequência está bloqueada.</div></div>` : ''}
    <div data-tabs></div><div data-panel></div>`);
  const panel = view.querySelector('[data-panel]');

  const tabs = () => [
    ...(data.canEdit ? [{ key: 'chamada', label: editing ? `Editando aula de ${fmtDate(editing.lesson_date)}` : 'Nova chamada', icon: 'list-checks' }] : []),
    { key: 'aulas', label: 'Aulas registradas', icon: 'calendar-days', count: data.lessons.length },
    { key: 'resumo', label: 'Frequência por aluno', icon: 'users' },
  ];

  const render = () => {
    view.querySelector('[data-tabs]').innerHTML = String(tabsHtml(tabs(), tab));
    if (tab === 'chamada') renderRoll();
    else if (tab === 'aulas') renderLessons();
    else renderSummary();
  };

  const counts = () => { let f = 0, j = 0; for (const v of marks.values()) { if (v === 'F') f++; if (v === 'J') j++; } return { f, j, p: marks.size - f - j }; };

  const renderRoll = () => {
    const roster = activeRoster();
    const l = editing || {};
    const c = counts();
    if (!roster.length) { mount(panel, emptyState('Nenhum aluno ativo na turma')); return; }
    mount(panel, html`<div class="grid grid-3">
      <div class="card"><h3 class="mb-2">Dados da aula</h3><form class="stack" data-lesson>
        <div class="field"><label for="l_date">Data</label><input class="input" type="date" id="l_date" value="${l.lesson_date || today()}" max="${today()}"></div>
        <div class="field"><label for="l_term">Etapa</label><select class="select" id="l_term">${data.terms.map((t) => html`<option value="${t.key}" ${(l.term_key || lastTerm()) === t.key ? 'selected' : ''}>${t.name}</option>`)}</select></div>
        <div class="field"><label for="l_count">Nº de aulas (tempos)</label><input class="input" type="number" id="l_count" min="1" max="10" value="${l.lesson_count || 1}"></div>
        <div class="field"><label for="l_topic">Conteúdo trabalhado</label><input class="input" id="l_topic" value="${l.topic || ''}" placeholder="Ex.: Funções do 1º grau"></div>
        <div class="field"><label for="l_notes">Observações</label><textarea class="textarea" id="l_notes" rows="2">${l.notes || ''}</textarea></div>
      </form></div>
      <div class="card span-2"><div class="card-head"><div><h3>Chamada</h3><p><span class="badge green">${c.p} presente(s)</span> <span class="badge red">${c.f} falta(s)</span> <span class="badge yellow">${c.j} justificada(s)</span></p></div>
        <div class="row"><button class="btn btn-ghost btn-sm" data-all="P">${ic('check', 'sm')}Todos presentes</button></div></div>
        <div class="roll">${roster.map((r) => { const m = marks.get(r.enrollment_id) || 'P'; return html`<div class="roll-item ${m !== 'P' ? 'absent' : ''} ${m === 'J' ? 'justified' : ''}" data-row="${r.enrollment_id}">
          <span class="nm" title="${r.name}">${r.name}</span>
          <div class="pf" role="group" aria-label="Presença de ${r.name}">
            <button type="button" class="${m === 'P' ? 'on p' : ''}" data-mark="P" data-e="${r.enrollment_id}" aria-pressed="${m === 'P'}" title="Presente">P</button>
            <button type="button" class="${m === 'F' ? 'on f' : ''}" data-mark="F" data-e="${r.enrollment_id}" aria-pressed="${m === 'F'}" title="Falta">F</button>
            <button type="button" class="${m === 'J' ? 'on j' : ''}" data-mark="J" data-e="${r.enrollment_id}" aria-pressed="${m === 'J'}" title="Falta justificada">J</button></div></div>`; })}</div>
        <div class="row end mt-3">${editing ? html`<button class="btn btn-ghost" data-cancel-edit>Cancelar edição</button>` : ''}<button class="btn btn-primary" data-save-lesson>${ic('save')}${editing ? 'Salvar alterações' : 'Salvar chamada'}</button></div>
      </div></div>`);
    panel.querySelector('[data-lesson]').addEventListener('input', () => { dirty = true; });
  };

  const lastTerm = () => data.lessons[0]?.term_key || data.terms[0]?.key;

  const renderLessons = () => {
    mount(panel, data.lessons.length ? html`<div class="card pad-0"><div class="table-wrap"><table class="table responsive"><thead><tr><th>Data</th><th>Etapa</th><th>Aulas</th><th>Conteúdo</th><th>Faltas</th><th></th></tr></thead><tbody>
      ${data.lessons.map((l) => html`<tr><td data-label="Data" class="strong">${fmtDate(l.lesson_date)}</td><td data-label="Etapa">${data.terms.find((t) => t.key === l.term_key)?.name || l.term_key}</td><td data-label="Aulas">${l.lesson_count}</td>
        <td data-label="Conteúdo">${l.topic || '—'}</td><td data-label="Faltas">${l.absent_count ? badge(l.absent_count, 'red') : badge('0', 'green')}</td>
        <td class="actions">${data.canEdit ? html`<button class="btn btn-ghost btn-sm" data-edit-lesson="${l.id}">${ic('pencil', 'sm')}Editar</button>` : ''}
          ${data.canEdit && can('frequencia', 'excluir') ? html`<button class="btn btn-ghost btn-icon btn-sm" data-del-lesson="${l.id}" aria-label="Excluir aula">${ic('trash-2', 'sm')}</button>` : ''}</td></tr>`)}
    </tbody></table></div><div class="pager"><span>Total: ${data.taught_hours} aula(s) dada(s)${cs.workload_hours ? ` de ${cs.workload_hours} h previstas` : ''}</span></div></div>`
      : emptyState('Nenhuma aula registrada', data.canEdit ? 'Use a aba "Nova chamada" para registrar a primeira aula.' : ''));
  };

  const renderSummary = () => {
    const min = data.min_attendance;
    mount(panel, html`<div class="card pad-0"><div class="table-wrap"><table class="table responsive"><thead><tr><th>Aluno</th><th>Aulas</th><th>Faltas</th><th>Justificadas</th><th>Frequência</th><th></th></tr></thead><tbody>
      ${data.roster.map((r) => { const s = data.summary[r.enrollment_id] || {}; const low = s.pct !== null && s.pct !== undefined && s.pct < min; return html`<tr><td data-label="Aluno" class="strong">${r.name}${['transferido', 'desistente'].includes(r.status) ? html` <span class="xs muted">(${listLabel('enrollment_status', r.status)})</span>` : ''}</td>
        <td data-label="Aulas">${s.total ?? 0}</td><td data-label="Faltas">${s.absences ?? 0}</td><td data-label="Justificadas">${s.justified ?? 0}</td>
        <td data-label="Frequência"><b class="${low ? 'grade low' : ''}">${fmtPct(s.pct)}</b></td><td data-label="">${low ? badge('Abaixo do mínimo', 'red') : s.pct !== undefined && s.pct !== null ? badge('Regular', 'green') : ''}</td></tr>`; })}
    </tbody></table></div><div class="pager"><span>Frequência mínima: ${fmtPct(min)} · ${data.taught_hours} aula(s) dada(s)</span></div></div>`);
  };

  const reload = async () => { data = await api.get(`/attendance/${csId}`); };

  on(view, 'click', '[data-tab]', (e, b) => { tab = b.dataset.tab; render(); });
  on(panel, 'click', '[data-mark]', (e, b) => {
    marks.set(Number(b.dataset.e), b.dataset.mark);
    dirty = true;
    const row = b.closest('.roll-item');
    row.classList.toggle('absent', b.dataset.mark !== 'P');
    row.classList.toggle('justified', b.dataset.mark === 'J');
    row.querySelectorAll('[data-mark]').forEach((x) => { const on1 = x === b; x.className = on1 ? `on ${x.dataset.mark.toLowerCase()}` : ''; x.setAttribute('aria-pressed', String(on1)); });
    const c = counts();
    panel.querySelector('.card-head p').innerHTML = `<span class="badge green">${c.p} presente(s)</span> <span class="badge red">${c.f} falta(s)</span> <span class="badge yellow">${c.j} justificada(s)</span>`;
  });
  on(panel, 'click', '[data-all]', () => { for (const k of marks.keys()) marks.set(k, 'P'); dirty = true; renderRoll(); });
  on(panel, 'click', '[data-cancel-edit]', () => { editing = null; resetMarks(); dirty = false; render(); });
  on(panel, 'click', '[data-save-lesson]', async (e, b) => {
    const body = {
      lesson_date: panel.querySelector('#l_date').value, term_key: panel.querySelector('#l_term').value,
      lesson_count: panel.querySelector('#l_count').value, topic: panel.querySelector('#l_topic').value.trim(), notes: panel.querySelector('#l_notes').value.trim(),
      records: [...marks.entries()].map(([enrollment_id, m]) => ({ enrollment_id, present: m === 'P', justified: m === 'J' })),
    };
    if (!body.lesson_date) { toast('Informe a data da aula.', 'warn'); return; }
    if (!editing && data.lessons.some((l) => l.lesson_date === body.lesson_date) && !(await confirmDialog({ title: 'Já existe aula nesta data', message: 'Já há uma chamada registrada neste dia para esta disciplina. Registrar outra mesmo assim (ex.: aula dupla em outro horário)?', confirmLabel: 'Registrar outra' }))) return;
    b.disabled = true;
    try {
      const r = editing ? await api.put(`/lessons/${editing.id}`, body) : await api.post(`/attendance/${csId}/lessons`, body);
      toast(`Chamada salva: ${r.absents} falta(s).`, 'success');
      dirty = false; editing = null;
      await reload(); resetMarks(); tab = 'aulas'; render();
    } catch (err) { toastError(err); b.disabled = false; }
  });
  on(panel, 'click', '[data-edit-lesson]', async (e, b) => {
    try {
      const r = await api.get(`/lessons/${b.dataset.editLesson}`);
      editing = r.lesson; resetMarks(r.records); tab = 'chamada'; render();
    } catch (err) { toastError(err); }
  });
  on(panel, 'click', '[data-del-lesson]', async (e, b) => {
    if (!(await confirmDialog({ title: 'Excluir esta aula?', message: 'A chamada e as faltas desta aula serão apagadas (fica registrado na auditoria).', confirmLabel: 'Excluir', danger: true }))) return;
    try { await api.del(`/lessons/${b.dataset.delLesson}`); toast('Aula excluída.', 'success'); await reload(); render(); } catch (err) { toastError(err); }
  });
  on(view, 'click', '[data-pdf]', () => attendancePdf(csId).catch(toastError));
  render();
  return () => setGuard(null);
}

export { esc };
