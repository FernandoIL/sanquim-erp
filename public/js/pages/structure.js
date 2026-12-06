// Curso (regras de avaliação, etapas e matriz curricular) e disciplina (plano de ensino).
import { html, mount, on, esc, freshEl } from '../core/dom.js';
import { api } from '../core/api.js';
import { go, setGuard } from '../core/router.js';
import { can, options, listItems, listLabel, settings, clearOptions } from '../core/store.js';
import { ic, toast, toastError, pageHeader, badge, tabsHtml, emptyState, loading, confirmDialog } from '../core/ui.js';
import { md, fmtGrade, fmtPct } from '../core/format.js';
import { entityTable } from './entity.js';
import { syllabusPdf, subjectPlanPdf } from './reports.js';

export async function coursePage(view, { params, query, setTitle }) {
  const id = Number(params.id);
  let c = await api.get(`/e/courses/${id}`);
  setTitle?.(c.name);
  let tab = query.aba || 'visao';
  const ed = can('cursos', 'editar');
  mount(view, html`
    ${pageHeader({
      title: c.name,
      subtitle: html`${badge(listLabel('course_kind', c.kind), 'teal')} ${c.is_free ? badge('Gratuito · paga só o material', 'green') : ''} ${c.active ? '' : badge('Inativo', 'gray')} <span class="muted">Código ${c.code}</span>`,
      crumbs: [{ label: 'Cursos', href: '/cursos' }, { label: c.name }],
      actions: html`${can('disciplinas', 'exportar') || can('relatorios', 'exportar') ? html`<button class="btn btn-secondary" data-pdf>${ic('file-down')}Ementário PDF</button>` : ''}
        ${ed ? html`<a class="btn btn-primary" href="#/cursos/${id}/editar">${ic('pencil')}Editar dados</a>` : ''}`,
    })}
    <div data-tabs></div><div data-panel></div>`);
  let panel = view.querySelector('[data-panel]');
  const render = () => {
    panel = freshEl(panel);
    setGuard(null);
    view.querySelector('[data-tabs]').innerHTML = String(tabsHtml([
      { key: 'visao', label: 'Visão geral', icon: 'info' }, { key: 'avaliacao', label: 'Regras de avaliação', icon: 'sliders-horizontal' },
      { key: 'matriz', label: 'Matriz curricular', icon: 'layers' }, ...(can('turmas') ? [{ key: 'turmas', label: 'Turmas', icon: 'school' }] : []),
    ], tab));
    if (tab === 'visao') renderInfo();
    else if (tab === 'avaliacao') renderRules();
    else if (tab === 'matriz') renderMatrix();
    else renderClasses();
  };

  const renderInfo = () => {
    const g = c.grading || {};
    mount(panel, html`<div class="grid grid-2">
      <div class="card"><h3 class="mb-2">Sobre o curso</h3><p>${c.description || '—'}</p>
        <dl class="dl mt-2"><div><dt>Público-alvo</dt><dd>${c.target || '—'}</dd></div><div><dt>Duração</dt><dd>${c.duration || '—'}</dd></div><div><dt>Turnos</dt><dd>${(c.shifts || []).join(', ') || '—'}</dd></div>
          <div class="col-3"><dt>Séries / etapas</dt><dd>${(c.levels || []).length ? html`<div class="chips">${c.levels.map((l) => badge(l, 'gray'))}</div>` : '—'}</dd></div></dl></div>
      <div class="card"><h3 class="mb-2">Como o aluno é avaliado</h3>
        <p><b>${listLabel('grading_mode', g.mode || 'nota_frequencia')}</b></p>
        <dl class="dl"><div><dt>Etapas</dt><dd>${(c.terms || []).map((t) => t.name).join(', ') || '—'}</dd></div>
          ${g.mode === 'nota_frequencia' || !g.mode ? html`<div><dt>Média mínima</dt><dd>${fmtGrade(g.min_grade ?? settings().academic.min_grade)}${g.min_grade === undefined ? ' (padrão)' : ''}</dd></div>` : ''}
          <div><dt>Frequência mínima</dt><dd>${fmtPct(g.min_attendance ?? settings().academic.min_attendance)}${g.min_attendance === undefined ? ' (padrão)' : ''}</dd></div></dl>
        <div class="row mt-2"><span class="badge teal">${c.subjects_count} disciplina(s) na matriz</span><span class="badge gray">${c.open_classes} turma(s) aberta(s)</span></div></div>
    </div>`);
  };

  // ---- regras de avaliação e etapas --------------------------------------------
  const renderRules = () => {
    const g = c.grading || {};
    const a = settings().academic;
    let terms = (c.terms || []).map((t) => ({ ...t }));
    const dis = ed ? '' : 'disabled';
    const draw = () => {
      mount(panel, html`<div class="grid grid-2">
        <div class="card"><h3 class="mb-2">Regras deste curso</h3><p class="small muted">Campos em branco usam o padrão da escola (Configurações > Regras acadêmicas).</p>
          <div class="form-grid" style="grid-template-columns:1fr 1fr">
            <div class="field col-3"><label for="g_mode">Forma de avaliação</label><select class="select" id="g_mode" ${dis}>${listItems('grading_mode').map((m) => html`<option value="${m.value}" ${(g.mode || 'nota_frequencia') === m.value ? 'selected' : ''}>${m.label}</option>`)}</select></div>
            <div class="field"><label for="g_min">Média mínima</label><input class="input" id="g_min" inputmode="decimal" value="${g.min_grade ?? ''}" placeholder="Padrão: ${a.min_grade}" ${dis}></div>
            <div class="field"><label for="g_att">Frequência mínima (%)</label><input class="input" id="g_att" inputmode="decimal" value="${g.min_attendance ?? ''}" placeholder="Padrão: ${a.min_attendance}" ${dis}></div>
            <div class="field col-3"><label for="g_rec">Recuperação da etapa</label><select class="select" id="g_rec" ${dis}>
              <option value="">Padrão da escola</option>
              <option value="substitui_se_maior" ${g.recovery_rule === 'substitui_se_maior' ? 'selected' : ''}>Substitui a média da etapa, se for maior</option>
              <option value="media_se_maior" ${g.recovery_rule === 'media_se_maior' ? 'selected' : ''}>Faz a média com a nota da etapa, se for maior</option>
              <option value="nenhuma" ${g.recovery_rule === 'nenhuma' ? 'selected' : ''}>Não altera a média</option></select></div>
            <div class="field col-3"><label class="switch"><input type="checkbox" id="g_final" ${g.final_exam ?? a.final_exam ? 'checked' : ''} ${dis}><span>Tem recuperação final ao fim do ano</span></label></div>
          </div></div>
        <div class="card"><div class="card-head"><div><h3>Etapas de avaliação</h3><p>Bimestres, trimestres, ciclos de simulados ou módulos. O peso entra na média final.</p></div>
          ${ed ? html`<button class="btn btn-secondary btn-sm" data-add-term>${ic('plus', 'sm')}Etapa</button>` : ''}</div>
          <table class="table compact"><thead><tr><th>Código</th><th>Nome</th><th>Peso</th><th></th></tr></thead><tbody>
            ${terms.map((t, i) => html`<tr><td><input class="input" style="width:80px" data-t="${i}" data-k="key" value="${t.key}" maxlength="6" ${dis}></td><td><input class="input" data-t="${i}" data-k="name" value="${t.name}" ${dis}></td>
              <td><input class="input" style="width:80px" data-t="${i}" data-k="weight" inputmode="decimal" value="${t.weight}" ${dis}></td>
              <td>${ed && terms.length > 1 ? html`<button class="btn btn-ghost btn-icon btn-sm" data-rm-term="${i}" aria-label="Remover etapa">${ic('trash-2', 'sm')}</button>` : ''}</td></tr>`)}
          </tbody></table>
          <p class="xs muted mt-1">Mudar o código de uma etapa que já tem notas faz essas notas saírem do cálculo. Prefira mudar só o nome.</p></div>
      </div>
      ${ed ? html`<div class="row end mt-2"><button class="btn btn-primary" data-save-rules>${ic('save')}Salvar regras</button></div>` : ''}`);
    };
    draw();
    on(panel, 'input', '[data-t]', (e, inp) => { terms[Number(inp.dataset.t)][inp.dataset.k] = inp.value; });
    on(panel, 'click', '[data-add-term]', () => { terms.push({ key: `E${terms.length + 1}`, name: `Etapa ${terms.length + 1}`, weight: 1 }); draw(); });
    on(panel, 'click', '[data-rm-term]', (e, b) => { terms.splice(Number(b.dataset.rmTerm), 1); draw(); });
    on(panel, 'click', '[data-save-rules]', async (e, b) => {
      const v = (s) => panel.querySelector(s).value.trim().replace(',', '.');
      const grading = { mode: v('#g_mode'), final_exam: panel.querySelector('#g_final').checked };
      if (v('#g_min')) grading.min_grade = Number(v('#g_min'));
      if (v('#g_att')) grading.min_attendance = Number(v('#g_att'));
      if (v('#g_rec')) grading.recovery_rule = v('#g_rec');
      b.disabled = true;
      try {
        c = await api.put(`/e/courses/${id}`, { grading, terms: terms.map((t) => ({ ...t, weight: Number(String(t.weight).replace(',', '.')) })) });
        toast('Regras salvas. As médias já são recalculadas com elas.', 'success');
        renderRules();
      } catch (err) { toastError(err); b.disabled = false; }
    });
  };

  // ---- matriz curricular -------------------------------------------------------------
  const renderMatrix = async () => {
    mount(panel, loading());
    let items = await api.get(`/courses/${id}/matrix`);
    const subjects = await options('subjects', { fresh: true });
    const levels = (c.levels || []).length ? c.levels : [''];
    let level = levels.includes(query.serie) ? query.serie : levels[0];
    let dirty = false;
    setGuard(() => dirty);
    const draw = () => {
      const rows = items.filter((x) => (x.level || '') === level).sort((a, b) => a.position - b.position);
      const used = new Set(rows.map((r) => r.subject_id));
      const total = rows.reduce((a, r) => a + Number(r.workload_hours ?? r.default_workload ?? 0), 0);
      mount(panel, html`<div class="card pad-0">
        <div class="toolbar" style="justify-content:space-between"><div class="term-tabs">${levels.map((l) => html`<button class="${l === level ? 'active' : ''}" data-level="${l}">${l || 'Única'}</button>`)}</div>
          ${ed && levels.length > 1 ? html`<button class="btn btn-ghost btn-sm" data-copy>${ic('copy', 'sm')}Copiar desta série para as outras</button>` : ''}</div>
        ${rows.length ? html`<div class="table-wrap"><table class="table responsive"><thead><tr><th>Ordem</th><th>Disciplina</th><th>Área</th><th>C.H. anual (h)</th><th>Ementa</th><th></th></tr></thead><tbody>
          ${rows.map((r, i) => html`<tr><td data-label="Ordem">${ed ? html`<button class="btn btn-ghost btn-icon btn-sm" data-up="${r.subject_id}" ${i === 0 ? 'disabled' : ''} aria-label="Subir">${ic('arrow-up', 'sm')}</button>` : i + 1}</td>
            <td data-label="Disciplina"><a class="strong" href="#/disciplinas/${r.subject_id}">${r.subject_name}</a> <span class="xs muted">${r.subject_code}</span></td><td data-label="Área">${r.area || '—'}</td>
            <td data-label="C.H.">${ed ? html`<input class="input" style="width:90px" data-wl="${r.subject_id}" type="number" min="0" value="${r.workload_hours ?? ''}" placeholder="${r.default_workload ?? ''}">` : r.workload_hours ?? r.default_workload ?? '—'}</td>
            <td data-label="Ementa">${r.has_syllabus ? badge('Cadastrada', 'green') : badge('Sem ementa', 'yellow')}</td>
            <td class="actions">${ed ? html`<button class="btn btn-ghost btn-icon btn-sm" data-rm="${r.subject_id}" aria-label="Remover da matriz">${ic('trash-2', 'sm')}</button>` : ''}</td></tr>`)}
        </tbody></table></div>` : emptyState('Nenhuma disciplina nesta série', ed ? 'Adicione as disciplinas abaixo.' : '')}
        <div class="pager"><span>Carga horária total da série: <b>${total} h</b></span>
          ${ed ? html`<div class="row"><select class="select" style="min-width:240px" data-add-sel><option value="">Adicionar disciplina…</option>${subjects.filter((s) => !used.has(s.id)).map((s) => html`<option value="${s.id}">${s.label}</option>`)}</select>
            <button class="btn btn-primary btn-sm" data-save-matrix ${dirty ? '' : 'disabled'}>${ic('save', 'sm')}Salvar matriz</button></div>` : ''}</div>
      </div>
      <p class="xs muted mt-1">A matriz é usada para gerar as disciplinas das turmas automaticamente (Turma > Gerar pela matriz). Ajustar aqui não muda turmas já criadas.</p>`);
    };
    draw();
    const mark = () => { dirty = true; panel.querySelector('[data-save-matrix]')?.removeAttribute('disabled'); };
    on(panel, 'click', '[data-level]', (e, b) => { level = b.dataset.level; draw(); });
    on(panel, 'change', '[data-add-sel]', (e, sel) => {
      const s = subjects.find((x) => String(x.id) === sel.value);
      if (!s) return;
      const pos = Math.max(-1, ...items.filter((x) => (x.level || '') === level).map((x) => x.position)) + 1;
      items.push({ subject_id: s.id, subject_name: s.label, subject_code: s.sub, level, workload_hours: null, position: pos, area: '', has_syllabus: true });
      dirty = true; draw();
    });
    on(panel, 'input', '[data-wl]', (e, inp) => { const it = items.find((x) => x.subject_id === Number(inp.dataset.wl) && (x.level || '') === level); it.workload_hours = inp.value === '' ? null : Number(inp.value); mark(); });
    on(panel, 'click', '[data-rm]', (e, b) => { items = items.filter((x) => !(x.subject_id === Number(b.dataset.rm) && (x.level || '') === level)); dirty = true; draw(); });
    on(panel, 'click', '[data-up]', (e, b) => {
      const rows = items.filter((x) => (x.level || '') === level).sort((a, b2) => a.position - b2.position);
      const i = rows.findIndex((r) => r.subject_id === Number(b.dataset.up));
      if (i > 0) { rows.forEach((r, k) => { r.position = k; }); [rows[i - 1].position, rows[i].position] = [rows[i].position, rows[i - 1].position]; dirty = true; draw(); }
    });
    on(panel, 'click', '[data-copy]', async () => {
      if (!(await confirmDialog({ title: 'Copiar matriz', message: `As disciplinas de "${level}" vão substituir as das outras séries deste curso. Continuar?`, confirmLabel: 'Copiar' }))) return;
      const src = items.filter((x) => (x.level || '') === level);
      items = levels.flatMap((l) => src.map((s) => ({ ...s, level: l })));
      dirty = true; draw();
    });
    on(panel, 'click', '[data-save-matrix]', async (e, b) => {
      b.disabled = true;
      try {
        items = await api.put(`/courses/${id}/matrix`, { items: items.map((x) => ({ subject_id: x.subject_id, level: x.level || '', workload_hours: x.workload_hours, position: x.position })) });
        dirty = false; setGuard(null);
        c = await api.get(`/e/courses/${id}`);
        toast('Matriz curricular salva.', 'success'); draw();
      } catch (err) { toastError(err); b.disabled = false; }
    });
  };

  const renderClasses = async () => {
    mount(panel, '<div data-t></div>');
    await entityTable(panel.querySelector('[data-t]'), 'classes', { fixed: { course_id: id }, persist: false, filters: ['school_year_id', 'status'], path: '/turmas' });
  };

  on(view, 'click', '[data-tab]', (e, b) => { tab = b.dataset.tab; history.replaceState(null, '', `#/cursos/${id}?aba=${tab}`); render(); });
  on(view, 'click', '[data-pdf]', () => syllabusPdf(id).catch(toastError));
  render();
  return () => setGuard(null);
}

// ---------------------------------------------------------------------------
export async function subjectPage(view, { params, setTitle }) {
  const id = Number(params.id);
  const s = await api.get(`/e/subjects/${id}`);
  setTitle?.(s.name);
  const sections = [['Ementa', 'syllabus', 'book-open'], ['Objetivos', 'objectives', 'target'], ['Conteúdo programático', 'program', 'list-checks'], ['Metodologia', 'methodology', 'sparkles'], ['Critérios de avaliação', 'evaluation', 'award'], ['Bibliografia', 'bibliography', 'book-marked']];
  mount(view, html`
    ${pageHeader({
      title: s.name,
      subtitle: html`<span class="muted">Código ${s.code}</span> · ${s.area || 'Sem área'} · ${s.workload_hours ?? '—'} h anuais ${s.courses_codes ? html`· Cursos: <b>${s.courses_codes}</b>` : ''} ${s.active ? '' : badge('Inativa', 'gray')}`,
      crumbs: [{ label: 'Disciplinas', href: '/disciplinas' }, { label: s.name }],
      actions: html`${can('disciplinas', 'exportar') ? html`<button class="btn btn-secondary" data-pdf>${ic('file-down')}Plano de ensino PDF</button>` : ''}
        ${can('disciplinas', 'editar') ? html`<a class="btn btn-primary" href="#/disciplinas/${id}/editar">${ic('pencil')}Editar ementa</a>` : ''}`,
    })}
    <div class="grid grid-2">${sections.map(([label, key, iconName]) => html`<div class="card ${key === 'syllabus' ? 'span-2' : ''}"><div class="row nowrap mb-2">${ic(iconName)}<h3>${label}</h3></div>${md(s[key])}</div>`)}</div>`);
  on(view, 'click', '[data-pdf]', () => subjectPlanPdf(s).catch(toastError));
}

export { go, esc, clearOptions };
