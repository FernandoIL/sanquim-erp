// Escolha da turma/disciplina e planilha de lançamento de notas.
import { html, mount, on, esc, debounce } from '../core/dom.js';
import { api } from '../core/api.js';
import { go, setGuard } from '../core/router.js';
import { can, options, listItems, listLabel, isTeacher } from '../core/store.js';
import { ic, toast, toastError, modal, confirmDialog, pageHeader, badge, emptyState, loading } from '../core/ui.js';
import { fmtGrade, fmtPct, fmtDate } from '../core/format.js';

// ---------------------------------------------------------------------------
export function pickerPage(module) {
  return async (view, { query }) => {
    const years = await options('school_years').catch(() => []);
    const current = query.ano || years.find((y) => y.sub === 'atual')?.id || years[0]?.id || '';
    const isNotas = module === 'notas';
    mount(view, html`
      ${pageHeader({
        title: isNotas ? 'Notas e avaliações' : 'Frequência e diário de classe',
        subtitle: isNotas ? 'Escolha a turma e a disciplina para lançar notas. As médias são calculadas automaticamente pelas regras do curso.' : 'Escolha a turma e a disciplina para fazer a chamada e registrar o conteúdo da aula.',
      })}
      <div class="card pad-0">
        <div class="toolbar"><div class="input-icon">${ic('search')}<input class="input" data-q placeholder="Filtrar por turma, disciplina ou professor"></div>
          <select class="select" data-year aria-label="Ano letivo">${years.map((y) => html`<option value="${y.id}" ${String(y.id) === String(current) ? 'selected' : ''}>${y.label}${y.sub ? ` (${y.sub})` : ''}</option>`)}</select></div>
        <div data-list>${loading()}</div></div>`);
    const list = view.querySelector('[data-list]');
    let rows = [];
    const draw = () => {
      const q = view.querySelector('[data-q]').value.trim().toLowerCase();
      const filtered = rows.filter((r) => !q || `${r.class_name} ${r.subject_name} ${r.teacher_name || ''}`.toLowerCase().includes(q));
      if (!filtered.length) { mount(list, emptyState(rows.length ? 'Nada encontrado' : 'Nenhuma disciplina disponível', isTeacher() ? 'Você ainda não foi atribuído(a) a nenhuma disciplina neste ano.' : 'Crie turmas e vincule as disciplinas primeiro.')); return; }
      const groups = new Map();
      for (const r of filtered) { if (!groups.has(r.class_id)) groups.set(r.class_id, []); groups.get(r.class_id).push(r); }
      mount(list, html`${[...groups.values()].map((g) => html`<div style="padding:14px 18px;border-bottom:1px solid var(--border)">
        <div class="row between mb-1"><div><b style="color:var(--brown);font-family:var(--font-head);font-size:16px">${g[0].class_name}</b> <span class="small muted">${g[0].course_name} · ${g[0].students} aluno(s)</span></div>${g[0].class_status === 'encerrada' ? badge('Encerrada', 'gray') : ''}</div>
        <div class="grid grid-3" style="gap:8px">${g.map((r) => html`<a class="card flat" style="padding:11px 13px;display:flex;align-items:center;gap:10px;color:inherit" href="#/${module}/${r.id}">
          ${ic(isNotas ? 'notebook-pen' : 'calendar-check')}<span class="grow"><b style="display:block;color:var(--brown)">${r.subject_name}</b><span class="xs muted">${r.teacher_name || 'Sem professor'} · ${isNotas ? `${r.assessments} avaliação(ões)` : `${r.lessons} aula(s)${r.last_lesson ? `, última ${fmtDate(r.last_lesson)}` : ''}`}</span></span>${ic('chevron-right', 'sm')}</a>`)}</div></div>`)}`);
    };
    const load = async () => {
      mount(list, loading());
      try { rows = await api.get('/class-subjects', { module, school_year_id: view.querySelector('[data-year]').value }); draw(); } catch (e) { toastError(e); }
    };
    view.querySelector('[data-q]').addEventListener('input', debounce(draw, 150));
    view.querySelector('[data-year]').addEventListener('change', load);
    load();
  };
}

// ---------------------------------------------------------------------------
const parseScore = (v) => { const s = String(v).trim().replace(',', '.'); if (s === '') return null; const n = Number(s); return Number.isFinite(n) ? n : NaN; };

export async function gradebookPage(view, { params, query, setTitle }) {
  const csId = Number(params.id);
  let gb = await api.get(`/gradebook/${csId}`);
  const cs = gb.classSubject;
  setTitle?.(`Notas · ${cs.subject_name}`);
  const terms = () => {
    const t = gb.rules.terms.map((x) => ({ key: x.key, label: x.name }));
    if (gb.rules.mode === 'nota_frequencia' && gb.rules.final_exam) t.push({ key: 'RF', label: 'Recuperação final' });
    t.push({ key: '_resumo', label: 'Resumo' });
    return t;
  };
  let term = query.etapa || gb.rules.terms[0]?.key || '_resumo';
  const dirty = new Map(); // "aid:eid" -> valor
  setGuard(() => dirty.size > 0);

  mount(view, html`
    ${pageHeader({
      title: `${cs.subject_name} · ${cs.class_name}`,
      subtitle: html`${cs.course_name} · ${cs.year_name} · Professor(a): <b>${cs.teacher_name || '—'}</b>`,
      crumbs: [{ label: 'Notas', href: '/notas' }, { label: cs.class_name, href: `/turmas/${cs.class_id}` }, { label: cs.subject_name }],
      actions: html`${gb.canEdit && can('notas', 'criar') ? html`<button class="btn btn-secondary" data-new-ass>${ic('plus')}Nova avaliação</button>` : ''}
        ${gb.canEdit ? html`<button class="btn btn-primary" data-save disabled>${ic('save')}Salvar notas</button>` : ''}
        ${can('frequencia') ? html`<a class="btn btn-ghost" href="#/frequencia/${csId}">${ic('calendar-check')}Frequência</a>` : ''}`,
    })}
    <div data-alerts></div>
    <div class="card pad-0">
      <div class="toolbar" style="justify-content:space-between"><div class="term-tabs" data-terms></div><span class="small muted" data-rule></span></div>
      <div data-sheet></div>
    </div>
    <p class="xs muted mt-1">Dica: digite a nota e use <b>Enter</b> ou as setas ↑ ↓ para ir ao próximo aluno. Notas com vírgula são aceitas (7,5). Campos em amarelo ainda não foram salvos.</p>`);

  const sheet = view.querySelector('[data-sheet]');
  const saveBtn = view.querySelector('[data-save]');
  const updateSave = () => { if (saveBtn) { saveBtn.disabled = dirty.size === 0; saveBtn.innerHTML = `${ic('save')}${dirty.size ? `Salvar ${dirty.size} nota(s)` : 'Salvar notas'}`; } };

  const alerts = () => {
    const a = [];
    if (cs.class_status === 'encerrada') a.push(html`<div class="alert warn mb-2">${ic('lock')}<div>Turma encerrada: as notas estão bloqueadas. Reabra a turma para corrigir.</div></div>`);
    if (gb.rules.mode === 'acompanhamento') a.push(html`<div class="alert info mb-2">${ic('info')}<div>Curso preparatório: as notas dos simulados servem para acompanhamento e não reprovam.</div></div>`);
    if (gb.rules.mode === 'frequencia') a.push(html`<div class="alert info mb-2">${ic('info')}<div>Este curso certifica pela frequência. Notas são opcionais.</div></div>`);
    view.querySelector('[data-alerts]').innerHTML = a.map(String).join('');
    view.querySelector('[data-rule]').textContent = gb.rules.mode === 'nota_frequencia' ? `Média mínima ${fmtGrade(gb.rules.min_grade)} · Frequência mínima ${fmtPct(gb.rules.min_attendance)}` : '';
  };

  const cellVal = (aid, eid) => {
    const k = `${aid}:${eid}`;
    if (dirty.has(k)) return dirty.get(k);
    const v = gb.grades[aid]?.[eid];
    return v === undefined || v === null ? '' : String(v).replace('.', ',');
  };

  const render = () => {
    view.querySelector('[data-terms]').innerHTML = terms().map((t) => `<button class="${t.key === term ? 'active' : ''}" data-term="${t.key}">${esc(t.label)}</button>`).join('');
    alerts();
    const roster = gb.roster;
    if (!roster.length) { mount(sheet, emptyState('Nenhum aluno matriculado', 'Matricule alunos na turma para lançar notas.')); return; }
    if (term === '_resumo') {
      const ts = gb.rules.terms;
      mount(sheet, html`<div class="sheet"><table><thead><tr><th class="stick">Aluno</th>${ts.map((t) => html`<th>${t.name}</th>`)}${gb.rules.final_exam && gb.rules.mode === 'nota_frequencia' ? html`<th>Rec. final</th>` : ''}<th>Média final</th><th>Frequência</th><th>Situação</th></tr></thead><tbody>
        ${roster.map((r) => { const x = gb.results[r.enrollment_id]; return html`<tr class="${['transferido', 'desistente'].includes(r.status) ? 'inactive' : ''}"><td class="stick">${r.name}</td>
          ${ts.map((t) => html`<td class="center"><span class="grade ${gb.rules.mode === 'nota_frequencia' && x.terms[t.key].final !== null && x.terms[t.key].final < gb.rules.min_grade ? 'low' : ''}">${fmtGrade(x.terms[t.key].final)}</span></td>`)}
          ${gb.rules.final_exam && gb.rules.mode === 'nota_frequencia' ? html`<td class="center">${fmtGrade(x.rf)}</td>` : ''}
          <td class="calc">${fmtGrade(x.final_average)}</td><td class="calc">${fmtPct(x.attendance)}</td><td>${badge(x.situation_label, x.tone)}</td></tr>`; })}
      </tbody></table></div>`);
      return;
    }
    const ass = gb.assessments.filter((a) => a.term_key === term);
    const regular = ass.filter((a) => !a.is_recovery);
    const rec = ass.filter((a) => a.is_recovery);
    const ordered = [...regular, ...rec];
    if (!ordered.length) {
      mount(sheet, emptyState('Nenhuma avaliação nesta etapa', gb.canEdit ? html`Clique em <b>Nova avaliação</b> para criar a primeira (prova, trabalho, simulado…).` : ''));
      return;
    }
    const ro = !gb.canEdit;
    mount(sheet, html`<div class="sheet"><table><thead><tr><th class="stick">Aluno</th>
      ${ordered.map((a) => html`<th class="${a.is_recovery ? 'rec' : ''}"><div class="ass-head"><button data-edit-ass="${a.id}" ${ro ? 'disabled' : ''} title="Editar avaliação">${a.name}</button>
        <span class="ass-meta">${a.is_recovery ? 'Recuperação' : `peso ${String(a.weight).replace('.', ',')}`} · máx ${String(a.max_score).replace('.', ',')}${a.applied_on ? ` · ${fmtDate(a.applied_on).slice(0, 5)}` : ''}</span></div></th>`)}
      ${term !== 'RF' ? html`<th>Média</th>${rec.length ? html`<th>Final da etapa</th>` : ''}` : ''}</tr></thead><tbody>
      ${gb.roster.map((r, ri) => { const x = gb.results[r.enrollment_id]?.terms?.[term]; const inactive = ['transferido', 'desistente'].includes(r.status); return html`<tr class="${inactive ? 'inactive' : ''}"><td class="stick">${r.name}<div class="xs muted" style="font-weight:400">${r.ra || ''}${inactive ? ` · ${listLabel('enrollment_status', r.status)}` : ''}</div></td>
        ${ordered.map((a, ci) => html`<td class="${a.is_recovery ? 'rec' : ''} center"><input class="score" inputmode="decimal" autocomplete="off" aria-label="Nota de ${r.name} em ${a.name}"
          data-a="${a.id}" data-e="${r.enrollment_id}" data-max="${a.max_score}" data-r="${ri}" data-c="${ci}" value="${cellVal(a.id, r.enrollment_id)}" ${ro || inactive ? 'disabled' : ''}></td>`)}
        ${term !== 'RF' ? html`<td class="calc"><span class="grade ${gb.rules.mode === 'nota_frequencia' && x?.avg !== null && x?.avg < gb.rules.min_grade ? 'low' : ''}">${fmtGrade(x?.avg)}</span></td>${rec.length ? html`<td class="calc">${fmtGrade(x?.final)}</td>` : ''}` : ''}</tr>`; })}
    </tbody></table></div>`);
    sheet.querySelectorAll('input.score').forEach((inp) => { if (dirty.has(`${inp.dataset.a}:${inp.dataset.e}`)) inp.classList.add('dirty'); });
  };

  // ---- interação ------------------------------------------------------------------
  on(view, 'click', '[data-term]', (e, b) => { term = b.dataset.term; history.replaceState(null, '', `#/notas/${csId}?etapa=${term}`); render(); });
  on(sheet, 'input', 'input.score', (e, inp) => {
    const k = `${inp.dataset.a}:${inp.dataset.e}`;
    const orig = gb.grades[inp.dataset.a]?.[inp.dataset.e];
    const v = parseScore(inp.value);
    const bad = Number.isNaN(v) || (v !== null && (v < 0 || v > Number(inp.dataset.max)));
    inp.classList.toggle('bad', bad);
    const same = (v === null && (orig === undefined || orig === null)) || (v !== null && orig !== undefined && orig !== null && Number(orig) === v);
    if (same) dirty.delete(k); else dirty.set(k, inp.value);
    inp.classList.toggle('dirty', !same);
    updateSave();
  });
  on(sheet, 'keydown', 'input.score', (e, inp) => {
    const move = (dr, dc) => { const t = sheet.querySelector(`input.score[data-r="${Number(inp.dataset.r) + dr}"][data-c="${Number(inp.dataset.c) + dc}"]`); if (t) { e.preventDefault(); t.focus(); t.select(); } };
    if (e.key === 'Enter' || e.key === 'ArrowDown') move(1, 0);
    else if (e.key === 'ArrowUp') move(-1, 0);
    else if (e.key === 'ArrowRight' && inp.selectionStart === inp.value.length) move(0, 1);
    else if (e.key === 'ArrowLeft' && inp.selectionStart === 0) move(0, -1);
  });
  on(sheet, 'focusin', 'input.score', (e, inp) => inp.select());

  saveBtn?.addEventListener('click', async () => {
    const grades = [];
    for (const [k, v] of dirty) {
      const [a, en] = k.split(':').map(Number);
      const n = parseScore(v);
      if (Number.isNaN(n)) { toast('Há notas inválidas (em vermelho). Corrija antes de salvar.', 'error'); return; }
      grades.push({ assessment_id: a, enrollment_id: en, score: n });
    }
    saveBtn.disabled = true;
    try {
      const r = await api.put(`/gradebook/${csId}/grades`, { grades });
      gb = r.gradebook;
      dirty.clear();
      updateSave();
      render();
      toast(`${r.changed} nota(s) salva(s). Médias recalculadas.`, 'success');
    } catch (err) { toastError(err); updateSave(); }
  });

  const assessmentForm = (a = {}) => html`<div class="form-grid">
    <div class="field"><label for="a_term">Etapa</label><select class="select" id="a_term">${terms().filter((t) => t.key !== '_resumo').map((t) => html`<option value="${t.key}" ${(a.term_key || (term !== '_resumo' ? term : '')) === t.key ? 'selected' : ''}>${t.label}</option>`)}</select></div>
    <div class="field col-2"><label for="a_name">Nome da avaliação</label><input class="input" id="a_name" value="${a.name || ''}" placeholder="Ex.: Prova 1, Trabalho em grupo, Simulado 2" maxlength="80"></div>
    <div class="field"><label for="a_kind">Tipo</label><select class="select" id="a_kind">${listItems('assessment_kinds').map((k) => html`<option value="${k.value}" ${a.kind === k.value ? 'selected' : ''}>${k.label}</option>`)}</select></div>
    <div class="field"><label for="a_weight">Peso</label><input class="input" id="a_weight" inputmode="decimal" value="${String(a.weight ?? 1).replace('.', ',')}"></div>
    <div class="field"><label for="a_max">Nota máxima</label><input class="input" id="a_max" inputmode="decimal" value="${String(a.max_score ?? gb.rules.grade_max ?? 10).replace('.', ',')}"></div>
    <div class="field"><label for="a_date">Data</label><input class="input" type="date" id="a_date" value="${a.applied_on || ''}"></div>
    <div class="field col-2"><span class="label">&nbsp;</span><label class="switch"><input type="checkbox" id="a_rec" ${a.is_recovery ? 'checked' : ''}><span>É recuperação da etapa (substitui a média se for maior)</span></label></div>
  </div>`;
  const readAss = (d) => ({
    term_key: d.querySelector('#a_term').value, name: d.querySelector('#a_name').value, kind: d.querySelector('#a_kind').value,
    weight: d.querySelector('#a_weight').value.replace(',', '.'), max_score: d.querySelector('#a_max').value.replace(',', '.'),
    applied_on: d.querySelector('#a_date').value || null, is_recovery: d.querySelector('#a_rec').checked,
  });
  const refresh = async () => { gb = await api.get(`/gradebook/${csId}`); render(); };

  on(view, 'click', '[data-new-ass]', async () => {
    if (dirty.size && !(await confirmDialog({ title: 'Notas não salvas', message: 'Salve as notas antes de criar outra avaliação, ou elas serão descartadas.', confirmLabel: 'Descartar e continuar', danger: true }))) return;
    dirty.clear(); updateSave();
    await modal({
      title: 'Nova avaliação', size: 'lg', body: assessmentForm(),
      actions: [{ label: 'Cancelar', kind: 'ghost', value: null }, { label: 'Criar avaliação', value: 'ok', icon: 'plus' }],
      onAction: async (v, d) => { if (v !== 'ok') return true; const a = await api.post(`/gradebook/${csId}/assessments`, readAss(d)); term = a.term_key; await refresh(); toast('Avaliação criada. Lance as notas.', 'success'); setTimeout(() => sheet.querySelector(`input.score[data-a="${a.id}"]`)?.focus(), 50); return true; },
    });
  });
  on(sheet, 'click', '[data-edit-ass]', async (e, b) => {
    const a = gb.assessments.find((x) => x.id === Number(b.dataset.editAss));
    await modal({
      title: `Editar avaliação: ${a.name}`, size: 'lg', body: assessmentForm(a),
      actions: [...(can('notas', 'excluir') ? [{ label: 'Excluir', kind: 'danger', value: 'del', icon: 'trash-2' }] : []), { label: 'Cancelar', kind: 'ghost', value: null }, { label: 'Salvar', value: 'ok', icon: 'save' }],
      onAction: async (v, d) => {
        if (v === 'ok') { await api.put(`/assessments/${a.id}`, readAss(d)); await refresh(); toast('Avaliação atualizada.', 'success'); return true; }
        if (v === 'del') {
          if (!(await confirmDialog({ title: 'Excluir avaliação?', message: `"${a.name}" e todas as notas lançadas nela serão apagadas. Fica registrado na auditoria.`, confirmLabel: 'Excluir', danger: true }))) return false;
          await api.del(`/assessments/${a.id}`); await refresh(); toast('Avaliação excluída.', 'success'); return true;
        }
        return true;
      },
    });
  });
  render();
  updateSave();
  return () => setGuard(null);
}

export { go };
