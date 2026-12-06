// Turma: disciplinas e professores, alunos matriculados, resultados e encerramento.
import { html, mount, on, esc, debounce } from '../core/dom.js';
import { api } from '../core/api.js';
import { go } from '../core/router.js';
import { can, options, settings, listBadge, isStudent, clearOptions } from '../core/store.js';
import { ic, toast, toastError, modal, confirmDialog, pageHeader, badge, tabsHtml, emptyState, loading, errorState } from '../core/ui.js';
import { fmtGrade, fmtPct, fmtMoney, fmtDate } from '../core/format.js';
import { entityModal } from './entity.js';
import { classResultsPdf } from './reports.js';

export async function classPage(view, { params, query, setTitle }) {
  const id = Number(params.id);
  let data = await api.get(`/classes/${id}/full`);
  setTitle?.(data.class.name);
  const editable = () => can('turmas', 'editar') && data.class.status === 'aberta';
  const tabs = () => [
    { key: 'disciplinas', label: 'Disciplinas e professores', icon: 'book-open', count: data.subjects.length },
    ...(!isStudent() ? [{ key: 'alunos', label: 'Alunos', icon: 'users', count: data.enrollments.length }] : []),
    ...(!isStudent() && (can('turmas') || can('relatorios')) ? [{ key: 'resultados', label: 'Resultados', icon: 'award' }] : []),
  ];
  let active = tabs().find((t) => t.key === query.aba)?.key || 'disciplinas';

  const header = () => {
    const c = data.class;
    return pageHeader({
      title: c.name,
      subtitle: html`${c.course_name} · Ano letivo ${c.year_name}${c.level ? ` · ${c.level}` : ''}${c.shift ? ` · ${c.shift}` : ''}${c.room ? ` · ${c.room}` : ''}${c.homeroom_name ? html` · Responsável: <b>${c.homeroom_name}</b>` : ''}`,
      crumbs: [{ label: 'Turmas', href: '/turmas' }, { label: c.name }],
      actions: html`${badge(c.status === 'aberta' ? 'Aberta' : 'Encerrada', c.status === 'aberta' ? 'teal' : 'gray')}
        ${can('turmas', 'editar') ? html`<a class="btn btn-secondary" href="#/turmas/${id}/editar">${ic('pencil')}Editar</a>
          ${c.status === 'aberta' ? html`<button class="btn btn-primary" data-close>${ic('lock')}Encerrar turma</button>` : html`<button class="btn btn-secondary" data-reopen>${ic('unlock')}Reabrir</button>`}` : ''}`,
    });
  };

  mount(view, html`<div data-head></div>
    ${data.class.schedule ? html`<div class="alert info mb-2">${ic('clock')}<div>${data.class.schedule}</div></div>` : ''}
    ${data.class.status === 'encerrada' ? html`<div class="alert warn mb-2">${ic('lock')}<div>Turma encerrada: notas e frequência estão congeladas e o resultado já está no histórico dos alunos.</div></div>` : ''}
    <div data-tabs></div><div data-panel></div>`);
  const panel = view.querySelector('[data-panel]');

  const reload = async () => { data = await api.get(`/classes/${id}/full`); render(); };

  const render = async () => {
    view.querySelector('[data-head]').innerHTML = String(header());
    view.querySelector('[data-tabs]').innerHTML = String(tabsHtml(tabs(), active));
    if (active === 'disciplinas') renderSubjects();
    else if (active === 'alunos') renderStudents();
    else if (active === 'resultados') renderResults();
  };

  const renderSubjects = () => {
    const ed = editable();
    mount(panel, html`<div class="card pad-0">
      <div class="card-head" style="padding:18px 20px 0"><div><h3>Disciplinas da turma</h3><p>Professor responsável por cada disciplina. Use a matriz curricular do curso para criar tudo de uma vez.</p></div>
        ${ed ? html`<div class="row"><button class="btn btn-secondary btn-sm" data-matrix>${ic('wand-sparkles', 'sm')}Gerar pela matriz</button><button class="btn btn-primary btn-sm" data-add-subject>${ic('plus', 'sm')}Adicionar disciplina</button></div>` : ''}</div>
      ${data.subjects.length ? html`<div class="table-wrap"><table class="table responsive"><thead><tr><th>Disciplina</th><th>Professor(a)</th><th>Carga horária</th><th>Avaliações</th><th>Aulas</th><th></th></tr></thead><tbody>
        ${data.subjects.map((s) => html`<tr>
          <td data-label="Disciplina"><a href="#/disciplinas/${s.subject_id}" class="strong">${s.subject_name}</a> <span class="xs muted">${s.subject_code}</span></td>
          <td data-label="Professor(a)">${ed ? html`<select class="select" style="min-height:34px;padding:4px 8px" data-teacher="${s.id}" data-value="${s.teacher_id ?? ''}"><option>${s.teacher_name || '— Sem professor —'}</option></select>` : s.teacher_name || html`<span class="badge yellow">Sem professor</span>`}</td>
          <td data-label="Carga horária">${s.workload_hours ?? s.default_workload ?? '—'} h</td>
          <td data-label="Avaliações">${s.assessments_count}</td><td data-label="Aulas">${s.lessons_count}</td>
          <td class="actions">${can('notas') ? html`<a class="btn btn-ghost btn-sm" href="#/notas/${s.id}">Notas</a>` : ''}${can('frequencia') ? html`<a class="btn btn-ghost btn-sm" href="#/frequencia/${s.id}">Frequência</a>` : ''}
            ${ed && !s.assessments_count && !s.lessons_count ? html`<button class="btn btn-ghost btn-icon btn-sm" data-rm-subject="${s.id}" title="Remover" aria-label="Remover disciplina">${ic('trash-2', 'sm')}</button>` : ''}</td></tr>`)}
      </tbody></table></div>` : emptyState('Nenhuma disciplina', ed ? 'Clique em "Gerar pela matriz" para criar as disciplinas do curso com sugestão automática de professores.' : '')}</div>`);
    if (ed) loadTeacherSelects();
  };

  const loadTeacherSelects = async () => {
    const teachers = await options('teachers').catch(() => []);
    panel.querySelectorAll('[data-teacher]').forEach((sel) => {
      const v = sel.dataset.value;
      sel.innerHTML = `<option value="">— Sem professor —</option>${teachers.map((t) => `<option value="${t.id}" ${String(t.id) === v ? 'selected' : ''}>${esc(t.label)}${t.sub ? ` (${t.sub})` : ''}</option>`).join('')}`;
    });
  };

  const renderStudents = () => {
    const canEnroll = can('matriculas', 'criar') && data.class.status === 'aberta';
    const active = data.enrollments.filter((e) => !['transferido', 'desistente'].includes(e.status)).length;
    mount(panel, html`<div class="card pad-0">
      <div class="card-head" style="padding:18px 20px 0"><div><h3>Alunos matriculados</h3><p>${active} ativo(s)${data.class.capacity ? ` de ${data.class.capacity} vagas` : ''}. Clique para editar situação e material didático.</p></div>
        ${canEnroll ? html`<button class="btn btn-primary btn-sm" data-enroll>${ic('user-plus', 'sm')}Matricular alunos</button>` : ''}</div>
      ${data.enrollments.length ? html`<div class="table-wrap"><table class="table responsive"><thead><tr><th>Aluno</th><th>RA</th><th>Situação</th><th>Material didático</th><th>Média final</th><th></th></tr></thead><tbody>
        ${data.enrollments.map((e) => html`<tr>
          <td data-label="Aluno">${can('alunos') ? html`<a class="strong" href="#/alunos/${e.student_id}">${e.student_name}</a>` : e.student_name}</td><td data-label="RA">${e.ra || '—'}</td>
          <td data-label="Situação">${listBadge('enrollment_status', e.status)}</td>
          <td data-label="Material didático">${listBadge('material_status', e.material_status)} ${e.material_amount ? html`<span class="xs muted">${fmtMoney(e.material_amount)}</span>` : ''}</td>
          <td data-label="Média final">${fmtGrade(e.final_average)}</td>
          <td class="actions">${can('boletim') ? html`<a class="btn btn-ghost btn-sm" href="#/boletim/${e.id}">Boletim</a>` : ''}
            ${can('matriculas', 'editar') ? html`<button class="btn btn-ghost btn-icon btn-sm" data-edit-enr="${e.id}" aria-label="Editar matrícula">${ic('pencil', 'sm')}</button>` : ''}
            ${can('matriculas', 'excluir') ? html`<button class="btn btn-ghost btn-icon btn-sm" data-rm-enr="${e.id}" aria-label="Remover matrícula">${ic('trash-2', 'sm')}</button>` : ''}</td></tr>`)}
      </tbody></table></div>` : emptyState('Nenhum aluno matriculado', canEnroll ? 'Clique em "Matricular alunos" para incluir alunos nesta turma.' : '')}</div>`);
  };

  const renderResults = async () => {
    mount(panel, loading('Calculando médias…'));
    let r;
    try { r = await api.get(`/classes/${id}/results`); } catch (e) { mount(panel, errorState(e)); return; }
    const min = r.rules.min_grade;
    mount(panel, html`<div class="card pad-0">
      <div class="card-head" style="padding:18px 20px 0"><div><h3>Mapa de resultados</h3><p>Média final por disciplina, frequência geral e situação (${r.rules.mode === 'acompanhamento' ? 'curso por simulados, sem reprovação' : r.rules.mode === 'frequencia' ? 'certificação por frequência' : `média mínima ${fmtGrade(min)} e frequência mínima ${fmtPct(r.rules.min_attendance)}`}).</p></div>
        ${can('relatorios', 'exportar') ? html`<button class="btn btn-secondary btn-sm" data-ata>${ic('printer', 'sm')}Ata em PDF</button>` : ''}</div>
      ${r.enrollments.length && r.subjects.length ? html`<div class="sheet"><table><thead><tr><th class="stick">Aluno</th>${r.subjects.map((s) => html`<th title="${s.subject_name}">${s.subject_code || s.subject_name.slice(0, 4)}</th>`)}<th>Média</th><th>Freq.</th><th>Situação</th></tr></thead><tbody>
        ${r.enrollments.map((e) => html`<tr class="${['transferido', 'desistente'].includes(e.status) ? 'inactive' : ''}"><td class="stick">${e.name}</td>
          ${r.subjects.map((s) => { const x = e.results[s.id]; return html`<td class="center"><span class="grade ${r.rules.mode === 'nota_frequencia' && x.final_average !== null && x.final_average < min ? 'low' : ''}" title="${x.situation_label}">${fmtGrade(x.final_average)}</span></td>`; })}
          <td class="calc">${fmtGrade(e.average)}</td><td class="calc">${fmtPct(e.attendance)}</td><td>${badge(e.overall.label, e.overall.tone)}</td></tr>`)}
      </tbody></table></div>
      <p class="xs muted" style="padding:10px 16px">Passe o mouse sobre uma nota para ver a situação na disciplina. Siglas: ${r.subjects.map((s) => `${s.subject_code} = ${s.subject_name}`).join(' · ')}</p>` : emptyState('Sem dados ainda', 'Os resultados aparecem quando houver alunos, disciplinas e notas.')}</div>`);
    on(panel, 'click', '[data-ata]', () => classResultsPdf(r).catch(toastError));
  };

  // ---- ações -------------------------------------------------------------------
  on(view, 'click', '[data-tab]', (e, b) => { active = b.dataset.tab; history.replaceState(null, '', `#/turmas/${id}?aba=${active}`); render(); });
  on(view, 'change', '[data-teacher]', async (e, sel) => {
    try { await api.put(`/class-subjects/${sel.dataset.teacher}`, { teacher_id: sel.value || null }); toast('Professor atualizado.', 'success'); sel.dataset.value = sel.value; } catch (err) { toastError(err); }
  });
  on(view, 'click', '[data-matrix]', async (e, b) => {
    b.disabled = true;
    try { const r = await api.post(`/classes/${id}/subjects-from-matrix`); toast(r.created ? `${r.created} disciplina(s) criada(s) com professores sugeridos.` : 'Todas as disciplinas da matriz já estavam na turma.', r.created ? 'success' : 'info'); await reload(); } catch (err) { toastError(err); b.disabled = false; }
  });
  on(view, 'click', '[data-add-subject]', async () => {
    const [subjects, teachers] = await Promise.all([options('subjects'), options('teachers')]);
    const used = new Set(data.subjects.map((s) => s.subject_id));
    await modal({
      title: 'Adicionar disciplina',
      body: html`<div class="stack"><div class="field"><label for="sub">Disciplina</label><select class="select" id="sub">${subjects.filter((s) => !used.has(s.id)).map((s) => html`<option value="${s.id}">${s.label}</option>`)}</select></div>
        <div class="field"><label for="tea">Professor(a)</label><select class="select" id="tea"><option value="">— Sem professor —</option>${teachers.map((t) => html`<option value="${t.id}">${t.label}</option>`)}</select></div>
        <div class="field"><label for="wl">Carga horária (h)</label><input class="input" id="wl" type="number" min="0" placeholder="Padrão da disciplina"></div></div>`,
      actions: [{ label: 'Cancelar', kind: 'ghost', value: null }, { label: 'Adicionar', value: 'ok', icon: 'plus' }],
      onAction: async (v, d) => { if (v !== 'ok') return true; await api.post(`/classes/${id}/subjects`, { subject_id: d.querySelector('#sub').value, teacher_id: d.querySelector('#tea').value, workload_hours: d.querySelector('#wl').value }); toast('Disciplina adicionada.', 'success'); await reload(); return true; },
    });
  });
  on(view, 'click', '[data-rm-subject]', async (e, b) => {
    if (!(await confirmDialog({ title: 'Remover disciplina?', message: 'A disciplina sai desta turma (só é possível enquanto não houver avaliações nem aulas).', confirmLabel: 'Remover', danger: true }))) return;
    try { await api.del(`/class-subjects/${b.dataset.rmSubject}`); toast('Removida.', 'success'); await reload(); } catch (err) { toastError(err); }
  });
  on(view, 'click', '[data-edit-enr]', async (e, b) => { if (await entityModal('enrollments', { id: Number(b.dataset.editEnr) })) await reload(); });
  on(view, 'click', '[data-rm-enr]', async (e, b) => {
    if (!(await confirmDialog({ title: 'Remover matrícula?', message: 'Use isto só para matrículas feitas por engano. Se o aluno saiu, altere a situação para "Transferido" ou "Desistente".', confirmLabel: 'Remover', danger: true }))) return;
    try { await api.del(`/enrollments/${b.dataset.rmEnr}`); toast('Matrícula removida.', 'success'); await reload(); } catch (err) { toastError(err); }
  });
  on(view, 'click', '[data-enroll]', () => enrollModal(id, data).then((ok) => ok && reload()));
  on(view, 'click', '[data-close]', async () => {
    const ok = await confirmDialog({ title: 'Encerrar a turma?', message: 'As médias e a frequência de cada aluno serão calculadas e gravadas no histórico escolar. Notas e chamadas ficam bloqueadas até a turma ser reaberta.', confirmLabel: 'Encerrar turma' });
    if (!ok) return;
    try {
      const r = await api.post(`/classes/${id}/close`);
      toast(`Turma encerrada: ${Object.entries(r.summary).map(([k, v]) => `${v} ${k}`).join(', ') || 'sem alunos'}.`, 'success', 7000);
      go(`/turmas/${id}?aba=resultados`);
    } catch (err) { toastError(err); }
  });
  on(view, 'click', '[data-reopen]', async () => {
    if (!(await confirmDialog({ title: 'Reabrir a turma?', message: 'O resultado congelado será descartado e volta a ser calculado ao vivo. Use para corrigir notas após o encerramento.', confirmLabel: 'Reabrir' }))) return;
    try { await api.post(`/classes/${id}/reopen`); toast('Turma reaberta.', 'success'); go(`/turmas/${id}`); } catch (err) { toastError(err); }
  });
  render();
}

async function enrollModal(classId, data) {
  const enrolled = new Set(data.enrollments.map((e) => e.student_id));
  const selected = new Map();
  const mat = settings().lists.material_status;
  const result = await modal({
    title: `Matricular alunos em ${data.class.name}`, size: 'lg',
    body: html`<div class="stack">
      <div class="row"><div class="input-icon grow">${ic('search')}<input class="input" id="q" placeholder="Buscar aluno pelo nome ou RA"></div>
        <label class="check"><input type="checkbox" id="noclass" checked> Só alunos sem turma</label></div>
      <div id="list" style="max-height:330px;overflow:auto;border:1px solid var(--border);border-radius:10px">${loading()}</div>
      <div class="grid grid-2"><div class="field"><label for="mat">Material didático</label><select class="select" id="mat">${mat.map((m) => html`<option value="${m.value}">${m.label}</option>`)}</select></div>
        <div class="field"><label for="amt">Valor do material (R$)</label><input class="input" id="amt" type="number" step="0.01" min="0"></div></div>
      <p class="small muted" id="selInfo">Nenhum aluno selecionado.</p>
      ${can('alunos', 'criar') ? html`<p class="xs muted">O aluno ainda não está cadastrado? <a href="#/alunos/novo">Cadastre-o primeiro</a>.</p>` : ''}</div>`,
    actions: [{ label: 'Cancelar', kind: 'ghost', value: null }, { label: 'Matricular selecionados', value: 'ok', icon: 'check' }],
    onOpen: (d) => {
      const list = d.querySelector('#list');
      const info = () => { d.querySelector('#selInfo').textContent = selected.size ? `${selected.size} aluno(s) selecionado(s): ${[...selected.values()].slice(0, 6).join(', ')}${selected.size > 6 ? '…' : ''}` : 'Nenhum aluno selecionado.'; };
      const load = async () => {
        const r = await api.get('/e/students', { q: d.querySelector('#q').value, size: 200, status: '', no_class: d.querySelector('#noclass').checked ? '1' : '', sort: 'name' }).catch((e) => ({ rows: [], error: e }));
        const rows = r.rows.filter((s) => !enrolled.has(s.id) && !['desistente', 'transferido', 'concluido'].includes(s.status));
        list.innerHTML = rows.length ? rows.map((s) => `<label class="check" style="display:flex;padding:8px 12px;border-bottom:1px solid var(--border)"><input type="checkbox" value="${s.id}" data-name="${esc(s.name)}" ${selected.has(s.id) ? 'checked' : ''}><span class="grow"><b>${esc(s.name)}</b> <span class="xs muted">${esc(s.ra || '')}${s.current_classes ? ` · ${esc(s.current_classes)}` : ''}</span></span></label>`).join('')
          : '<div class="state" style="padding:24px"><p>Nenhum aluno disponível com esse filtro.</p></div>';
      };
      d.querySelector('#q').addEventListener('input', debounce(load, 250));
      d.querySelector('#noclass').addEventListener('change', load);
      list.addEventListener('change', (e) => { const c = e.target; if (!c.value) return; if (c.checked) selected.set(Number(c.value), c.dataset.name); else selected.delete(Number(c.value)); info(); });
      load();
    },
    onAction: async (v, d) => {
      if (v !== 'ok') return true;
      if (!selected.size) { toast('Selecione ao menos um aluno.', 'warn'); return false; }
      const r = await api.post(`/classes/${classId}/enrollments`, { student_ids: [...selected.keys()], material_status: d.querySelector('#mat').value, material_amount: d.querySelector('#amt').value });
      r.warnings.forEach((w) => toast(w, 'warn', 7000));
      toast(`${r.created} aluno(s) matriculado(s).`, 'success');
      clearOptions('students');
      return true;
    },
  });
  return result === 'ok';
}

export { fmtDate };
