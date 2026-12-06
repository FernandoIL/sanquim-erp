// Fichas de aluno e de professor.
import { html, mount, on, raw, freshEl } from '../core/dom.js';
import { api } from '../core/api.js';
import { go } from '../core/router.js';
import { can, entityDef, settings, listBadge, options, isStudent } from '../core/store.js';
import { ic, toast, toastError, modal, confirmDialog, pageHeader, badge, tabsHtml, emptyState, loading, errorState } from '../core/ui.js';
import { fmtDate, fmtCPF, fmtCEP, fmtMoney, fmtGrade, fmtDateTime, age, initials } from '../core/format.js';
import { cell, entityTable, entityModal } from './entity.js';

function dl(def, row, names) {
  const items = names.map((n) => def.fields.find((f) => f.name === n)).filter(Boolean);
  return html`<dl class="dl">${items.map((f) => html`<div class="${f.type === 'textarea' ? 'col-3' : ''}"><dt>${f.label}</dt><dd>${cell(f, row)}</dd></div>`)}</dl>`;
}

function customDl(def, row) {
  const defs = def.customFields ? settings().custom_fields?.[def.customFields] || [] : [];
  if (!defs.length) return '';
  return html`<div class="card mt-2"><h3 class="mb-2">Campos personalizados</h3><dl class="dl">${defs.map((f) => {
    const v = row.extra?.[f.name];
    return html`<div><dt>${f.label}</dt><dd>${v === true ? 'Sim' : v === false ? 'Não' : v ?? '—'}</dd></div>`;
  })}</dl></div>`;
}

async function auditTab(el, entity, id) {
  mount(el, loading());
  try {
    const r = await api.get('/audit', { entity, entity_id: id, size: 50 });
    mount(el, r.rows.length ? html`<div class="card pad-0"><div class="table-wrap"><table class="table responsive"><thead><tr><th>Quando</th><th>Quem</th><th>Ação</th><th>Resumo</th></tr></thead>
      <tbody>${r.rows.map((a) => html`<tr><td data-label="Quando" class="nowrap">${fmtDateTime(a.at)}</td><td data-label="Quem">${a.user_name || '—'}</td><td data-label="Ação">${badge(a.action, 'gray')}</td><td data-label="Resumo">${a.summary}</td></tr>`)}</tbody></table></div></div>`
      : emptyState('Sem registros'));
  } catch (e) { mount(el, errorState(e)); }
}

// ---------------------------------------------------------------------------
export async function studentPage(view, { params, query, setTitle }) {
  const id = Number(params.id);
  const def = entityDef('students');
  const s = await api.get(`/e/students/${id}`);
  setTitle?.(s.name);
  const tabs = [
    { key: 'dados', label: 'Dados', icon: 'user-round' },
    { key: 'matriculas', label: 'Matrículas e boletins', icon: 'clipboard-list' },
    ...(can('tutoria') ? [{ key: 'tutoria', label: 'Tutoria e família', icon: 'heart-handshake' }] : []),
    ...(can('auditoria') ? [{ key: 'auditoria', label: 'Alterações', icon: 'history' }] : []),
  ];
  let active = tabs.find((t) => t.key === query.aba)?.key || 'dados';
  const a = age(s.birth_date);
  mount(view, html`
    ${pageHeader({
      title: html`<span class="hero"><span class="avatar lg">${initials(s.name)}</span><span>${s.name}${s.social_name ? html` <span class="muted small">(${s.social_name})</span>` : ''}
        <span class="row small mt-1" style="font-family:var(--font);font-weight:500">${listBadge('student_status', s.status)}<span class="muted">RA ${s.ra || '—'}</span>${a !== null ? html`<span class="muted">· ${a} anos</span>` : ''}${s.current_classes ? html`<span class="muted">· ${s.current_classes}</span>` : ''}</span></span></span>`,
      crumbs: [{ label: 'Alunos', href: '/alunos' }, { label: s.name }],
      actions: html`
        ${can('historico') ? html`<a class="btn btn-secondary" href="#/historico/${id}">${ic('scroll-text')}Histórico</a>` : ''}
        ${can('alunos', 'editar') ? html`<a class="btn btn-primary" href="#/alunos/${id}/editar">${ic('pencil')}Editar</a>` : ''}
        ${can('alunos', 'excluir') ? html`<button class="btn btn-ghost btn-icon" data-del title="Excluir aluno" aria-label="Excluir">${ic('trash-2')}</button>` : ''}`,
    })}
    <div data-tabs>${tabsHtml(tabs, active)}</div>
    <div data-panel></div>`);
  let panel = view.querySelector('[data-panel]');

  const render = async () => {
    panel = freshEl(panel);
    view.querySelector('[data-tabs]').innerHTML = String(tabsHtml(tabs, active));
    if (active === 'dados') {
      mount(panel, html`<div class="grid grid-2">
        <div class="card"><h3 class="mb-2">Identificação</h3>${dl(def, s, ['ra', 'name', 'social_name', 'birth_date', 'cpf', 'rg', 'status'])}</div>
        <div class="card"><h3 class="mb-2">Contato e endereço</h3><dl class="dl">
          <div><dt>Telefone</dt><dd>${s.phone || '—'}</dd></div><div><dt>E-mail</dt><dd>${s.email || '—'}</dd></div><div><dt>CEP</dt><dd>${fmtCEP(s.cep)}</dd></div>
          <div class="col-3"><dt>Endereço</dt><dd>${[s.street, s.number, s.complement].filter(Boolean).join(', ') || '—'}${s.district ? ` – ${s.district}` : ''}${s.city ? ` – ${s.city}/${s.state || ''}` : ''}</dd></div></dl></div>
        <div class="card"><h3 class="mb-2">Responsável</h3>${dl(def, s, ['guardian_name', 'guardian_relation', 'guardian_phone', 'guardian_email', 'guardian_cpf'])}</div>
        <div class="card"><h3 class="mb-2">Acompanhamento personalizado</h3>${dl(def, s, ['preceptor_name', 'origin_school', 'lgpd_consent', 'special_needs', 'notes'])}</div>
      </div>${customDl(def, s)}`);
    } else if (active === 'matriculas') {
      mount(panel, loading());
      const enr = await api.get(`/students/${id}/enrollments`).catch((e) => { mount(panel, errorState(e)); return null; });
      if (!enr) return;
      mount(panel, html`<div class="card pad-0">
        <div class="card-head" style="padding:18px 20px 0"><div><h3>Matrículas</h3><p>Turmas em que o aluno está ou esteve matriculado</p></div>
          ${can('matriculas', 'criar') ? html`<button class="btn btn-primary btn-sm" data-enroll>${ic('plus')}Matricular em turma</button>` : ''}</div>
        ${enr.length ? html`<div class="table-wrap"><table class="table responsive"><thead><tr><th>Ano</th><th>Turma</th><th>Curso</th><th>Situação</th><th>Material</th><th>Média final</th><th></th></tr></thead><tbody>
          ${enr.map((e) => html`<tr><td data-label="Ano">${e.year_name}</td><td data-label="Turma"><a href="#/turmas/${e.class_id}">${e.class_name}</a></td><td data-label="Curso">${e.course_name}</td>
            <td data-label="Situação">${listBadge('enrollment_status', e.status)}</td><td data-label="Material">${listBadge('material_status', e.material_status)} ${e.material_amount ? html`<span class="xs muted">${fmtMoney(e.material_amount)}</span>` : ''}</td>
            <td data-label="Média final">${fmtGrade(e.final_average)}</td>
            <td class="actions">${can('boletim') ? html`<a class="btn btn-secondary btn-sm" href="#/boletim/${e.id}">${ic('file-text', 'sm')}Boletim</a>` : ''}</td></tr>`)}</tbody></table></div>`
          : emptyState('Sem matrículas', 'Matricule o aluno em uma turma para lançar notas e frequência.')}</div>`);
    } else if (active === 'tutoria') {
      mount(panel, html`<div class="row between mb-2"><p class="muted small" style="margin:0">Tutoria individual mensal e reuniões com a família${s.preceptor_name ? html` · Preceptor(a): <b>${s.preceptor_name}</b>` : ''}</p>
        ${can('tutoria', 'criar') ? html`<button class="btn btn-primary btn-sm" data-tut>${ic('plus')}Registrar encontro</button>` : ''}</div><div data-t></div>`);
      const t = await entityTable(panel.querySelector('[data-t]'), 'tutoring_sessions', { fixed: { student_id: id }, persist: false, search: false, columns: ['session_date', 'kind', 'preceptor_name', 'next_date'], filters: ['kind'],
        onRow: async (row, table) => { await showTutoring(row); } });
      on(panel, 'click', '[data-tut]', async () => { if (await entityModal('tutoring_sessions', { values: { student_id: id, session_date: new Date().toISOString().slice(0, 10) } })) t.reload(); });
    } else if (active === 'auditoria') {
      await auditTab(panel, 'students', id);
    }
  };
  on(view, 'click', '[data-tab]', (e, b) => { active = b.dataset.tab; history.replaceState(null, '', `#/alunos/${id}?aba=${active}`); render(); });
  on(view, 'click', '[data-del]', async () => {
    if (!(await confirmDialog({ title: 'Excluir aluno?', message: `${s.name} será excluído. Se já houver matrículas, o sistema vai pedir para inativar em vez de excluir.`, confirmLabel: 'Excluir', danger: true }))) return;
    try { await api.del(`/e/students/${id}`); toast('Aluno excluído.', 'success'); go('/alunos'); } catch (e) { toastError(e); }
  });
  on(view, 'click', '[data-enroll]', async () => {
    const classes = await options('classes', { fresh: true });
    const v = await modal({
      title: `Matricular ${s.name.split(' ')[0]}`,
      body: html`<div class="stack"><div class="field"><label for="cls">Turma</label><select class="select" id="cls">${classes.map((c) => html`<option value="${c.id}">${c.label} · ${c.sub}</option>`)}</select></div>
        <div class="grid grid-2"><div class="field"><label for="mat">Material didático</label><select class="select" id="mat">${settings().lists.material_status.map((m) => html`<option value="${m.value}">${m.label}</option>`)}</select></div>
        <div class="field"><label for="amt">Valor do material (R$)</label><input class="input" id="amt" type="number" step="0.01" min="0"></div></div></div>`,
      actions: [{ label: 'Cancelar', kind: 'ghost', value: null }, { label: 'Matricular', value: 'ok', icon: 'check' }],
      onAction: async (val, d) => {
        if (val !== 'ok') return true;
        const r = await api.post(`/classes/${d.querySelector('#cls').value}/enrollments`, { student_ids: [id], material_status: d.querySelector('#mat').value, material_amount: d.querySelector('#amt').value });
        r.warnings.forEach((w) => toast(w, 'warn'));
        toast(r.created ? 'Matrícula realizada.' : 'O aluno já estava nessa turma.', r.created ? 'success' : 'warn');
        return true;
      },
    });
    if (v) render();
  });
  render();
}

async function showTutoring(row) {
  const kindDef = entityDef('tutoring_sessions').fields.find((f) => f.name === 'kind');
  await modal({
    title: `${cell(kindDef, row).toString().replace(/<[^>]+>/g, '')} · ${fmtDate(row.session_date)}`, size: 'lg',
    body: html`<dl class="dl"><div><dt>Aluno</dt><dd>${row.student_name}</dd></div><div><dt>Preceptor(a)</dt><dd>${row.preceptor_name || '—'}</dd></div><div><dt>Próximo encontro</dt><dd>${fmtDate(row.next_date)}</dd></div>
      <div class="col-3"><dt>Temas</dt><dd>${(row.topics || []).map((t) => listLabelSafe('tutoring_topics', t)).join(', ') || '—'}</dd></div>
      ${row.attendees ? html`<div class="col-3"><dt>Presentes</dt><dd>${row.attendees}</dd></div>` : ''}
      <div class="col-3"><dt>Resumo</dt><dd style="white-space:pre-wrap">${row.summary || '—'}</dd></div>
      <div class="col-3"><dt>Metas combinadas</dt><dd style="white-space:pre-wrap">${row.goals || '—'}</dd></div></dl>`,
    actions: [{ label: 'Fechar', kind: 'ghost', value: null }, ...(can('tutoria', 'editar') ? [{ label: 'Editar', value: 'edit', icon: 'pencil' }] : [])],
  }).then(async (v) => { if (v === 'edit') await entityModal('tutoring_sessions', { id: row.id }); });
}
import { listLabel as listLabelSafe } from '../core/store.js';
export { showTutoring };

// ---------------------------------------------------------------------------
export async function teacherPage(view, { params, query, setTitle }) {
  const id = Number(params.id);
  const def = entityDef('teachers');
  const t = await api.get(`/e/teachers/${id}`);
  setTitle?.(t.name);
  const subjects = t.subject_ids?.length ? await options('subjects', { ids: t.subject_ids }).catch(() => []) : [];
  const tabs = [
    { key: 'dados', label: 'Dados', icon: 'user-round' },
    { key: 'turmas', label: 'Turmas e disciplinas', icon: 'school' },
    { key: 'tutorados', label: 'Tutorados', icon: 'heart-handshake' },
    ...(can('auditoria') ? [{ key: 'auditoria', label: 'Alterações', icon: 'history' }] : []),
  ];
  let active = tabs.find((x) => x.key === query.aba)?.key || 'dados';
  mount(view, html`
    ${pageHeader({
      title: html`<span class="hero"><span class="avatar lg">${initials(t.name)}</span><span>${t.name}
        <span class="row small mt-1" style="font-family:var(--font);font-weight:500">${listBadge('teacher_bond', t.bond)}${t.is_preceptor ? badge('Preceptor(a)', 'teal') : ''}${t.active ? '' : badge('Inativo', 'gray')}<span class="muted">${t.education || ''}</span></span></span></span>`,
      crumbs: [{ label: 'Professores', href: '/professores' }, { label: t.name }],
      actions: can('professores', 'editar') ? html`<a class="btn btn-primary" href="#/professores/${id}/editar">${ic('pencil')}Editar</a>` : '',
    })}
    <div data-tabs></div><div data-panel></div>`);
  const panel = view.querySelector('[data-panel]');
  const render = async () => {
    view.querySelector('[data-tabs]').innerHTML = String(tabsHtml(tabs, active));
    if (active === 'dados') {
      mount(panel, html`<div class="grid grid-2">
        <div class="card"><h3 class="mb-2">Dados pessoais</h3>${dl(def, t, ['name', 'cpf', 'email', 'phone', 'start_date'])}</div>
        <div class="card"><h3 class="mb-2">Atuação</h3><dl class="dl"><div class="col-3"><dt>Disciplinas</dt><dd>${subjects.length ? html`<div class="chips">${subjects.map((s) => badge(s.label, 'teal'))}</div>` : '—'}</dd></div>
          <div><dt>Disponibilidade</dt><dd>${(t.availability || []).join(', ') || '—'}</dd></div><div><dt>Turmas abertas</dt><dd>${t.open_classes}</dd></div><div><dt>Tutorados</dt><dd>${t.tutees}</dd></div>
          <div class="col-3"><dt>Mini currículo</dt><dd style="white-space:pre-wrap">${t.bio || '—'}</dd></div></dl></div>
      </div>${customDl(def, t)}`);
    } else if (active === 'turmas') {
      mount(panel, loading());
      const cs = can('notas') || can('frequencia') ? await api.get('/class-subjects', { module: can('notas') ? 'notas' : 'frequencia', teacher_id: id, all_years: 1 }).catch(() => []) : [];
      mount(panel, cs.length ? html`<div class="card pad-0"><div class="table-wrap"><table class="table responsive"><thead><tr><th>Ano</th><th>Turma</th><th>Disciplina</th><th>Alunos</th><th>Avaliações</th><th>Aulas</th><th></th></tr></thead><tbody>
        ${cs.map((c) => html`<tr><td data-label="Ano">${c.year_name}</td><td data-label="Turma"><a href="#/turmas/${c.class_id}">${c.class_name}</a></td><td data-label="Disciplina">${c.subject_name}</td><td data-label="Alunos">${c.students}</td><td data-label="Avaliações">${c.assessments}</td><td data-label="Aulas">${c.lessons}</td>
          <td class="actions">${can('notas') ? html`<a class="btn btn-ghost btn-sm" href="#/notas/${c.id}">Notas</a>` : ''}${can('frequencia') ? html`<a class="btn btn-ghost btn-sm" href="#/frequencia/${c.id}">Frequência</a>` : ''}</td></tr>`)}</tbody></table></div></div>`
        : emptyState('Nenhuma disciplina atribuída'));
    } else if (active === 'tutorados') {
      mount(panel, '<div data-t></div>');
      await entityTable(panel.querySelector('[data-t]'), 'students', { fixed: { preceptor_id: id }, persist: false, columns: ['ra', 'name', 'current_classes', 'status'], filters: [], path: '/alunos' });
    } else if (active === 'auditoria') await auditTab(panel, 'teachers', id);
  };
  on(view, 'click', '[data-tab]', (e, b) => { active = b.dataset.tab; history.replaceState(null, '', `#/professores/${id}?aba=${active}`); render(); });
  render();
}

export { raw, isStudent };
