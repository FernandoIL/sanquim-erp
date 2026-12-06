// Telas genéricas de cadastro: lista (com busca, filtros, exportação) e formulário.
// Funcionam para qualquer entidade definida no servidor (server/entities.mjs).
import { html, raw, mount, on, $ } from '../core/dom.js';
import { api } from '../core/api.js';
import { go, setGuard } from '../core/router.js';
import { store, can, entityDef, fieldOptions, optionLabel, options, settings, clearOptions } from '../core/store.js';
import { ic, toast, toastError, modal, confirmDialog, pageHeader, badge, downloadFile, toCSV } from '../core/ui.js';
import { DataTable } from '../core/table.js';
import { formHtml, bindForm, readForm, validateForm, showFieldError } from '../core/form.js';
import { fmtDate, fmtMoney, fmtCPF, fmtNum } from '../core/format.js';

/** Como cada cadastro aparece na interface. */
export const ENTITY_UI = {
  students: { path: '/alunos', newPath: '/alunos/novo', newLabel: 'Novo aluno', subtitle: 'Alunos, responsáveis e preceptoria. Clique em um aluno para ver matrículas, boletim, histórico e tutorias.',
    columns: ['ra', 'name', 'current_classes', 'preceptor_name', 'phone', 'status'], filters: ['status', 'course_id', 'preceptor_id'], extraFilters: { course_id: { label: 'Curso', ref: 'courses' } } },
  teachers: { path: '/professores', newPath: '/professores/novo', newLabel: 'Novo professor', subtitle: 'Professores voluntários, contratados e parceiros, com disciplinas, disponibilidade e preceptoria.',
    columns: ['name', 'bond', 'email', 'open_classes', 'tutees', 'active'], filters: ['bond', 'is_preceptor', 'active', 'subject_id'], extraFilters: { subject_id: { label: 'Disciplina', ref: 'subjects' } } },
  classes: { path: '/turmas', newPath: '/turmas/nova', newLabel: 'Nova turma', subtitle: 'Turmas por ano letivo, curso e turno.',
    columns: ['name', 'course_name', 'year_name', 'shift', 'enrolled_count', 'status'], filters: ['school_year_id', 'course_id', 'shift', 'status'] },
  courses: { path: '/cursos', newPath: '/cursos/novo', newLabel: 'Novo curso', subtitle: 'Cursos oferecidos, regras de avaliação e matriz curricular.',
    columns: ['code', 'name', 'kind', 'subjects_count', 'open_classes', 'active'], filters: ['kind', 'active'] },
  subjects: { path: '/disciplinas', newPath: '/disciplinas/nova', newLabel: 'Nova disciplina', subtitle: 'Disciplinas com ementa, objetivos, conteúdo programático e bibliografia.',
    columns: ['code', 'name', 'area', 'workload_hours', 'courses_codes'], filters: ['area', 'course_id', 'active'], extraFilters: { course_id: { label: 'Curso', ref: 'courses' } } },
  school_years: { path: '/anos-letivos', modal: true, newLabel: 'Novo ano letivo', subtitle: 'Defina o ano letivo atual: ele é usado como padrão em turmas, notas e relatórios.',
    columns: ['name', 'start_date', 'end_date', 'status', 'is_current'], filters: [] },
  enrollments: { path: '/matriculas', modal: true, subtitle: 'Situação de cada matrícula e controle do material didático (o ensino é gratuito; o aluno paga só o material). Para matricular, abra a turma.',
    columns: ['student_name', 'student_ra', 'class_name', 'year_name', 'status', 'material_status', 'material_amount'], filters: ['school_year_id', 'class_id', 'status', 'material_status'], omit: ['class_id', 'student_id'],
    extraFilters: { school_year_id: { label: 'Ano', ref: 'school_years' } } },
  tutoring_sessions: { modal: true, newLabel: 'Registrar encontro', columns: ['session_date', 'student_name', 'kind', 'preceptor_name', 'next_date'], filters: ['kind', 'preceptor_id'] },
  usability_sessions: { modal: true, newLabel: 'Registrar sessão', columns: ['session_date', 'participant', 'profile', 'task', 'duration_seconds', 'success', 'errors'], filters: ['profile'] },
};

const STATIC_TONES = { aberta: 'teal', encerrada: 'gray' };

/** Conteúdo de uma célula conforme o tipo do campo. */
export function cell(field, row) {
  const v = row[field.name];
  if (field.badge) {
    const opts = fieldOptions(field);
    const o = opts.find((x) => String(x.value) === String(v));
    return v ? badge(o?.label || v, o?.color || STATIC_TONES[v] || 'gray') : '—';
  }
  if (v === null || v === undefined || v === '') return '—';
  switch (field.type) {
    case 'boolean': return v ? badge('Sim', 'green') : badge('Não', 'gray');
    case 'date': return fmtDate(v);
    case 'money': return fmtMoney(v);
    case 'cpf': return fmtCPF(v);
    case 'select': return optionLabel(field, v);
    case 'multiselect': case 'tags': return Array.isArray(v) ? v.join(', ') : v;
    case 'number': return fmtNum(v, 1);
    default: return v;
  }
}

async function filterDefs(def, ui) {
  const out = [];
  for (const key of ui.filters || []) {
    const f = def.fields.find((x) => x.name === key);
    const extra = ui.extraFilters?.[key];
    if (extra) {
      const opts = await options(extra.ref).catch(() => []);
      out.push({ key, label: extra.label, options: opts.map((o) => ({ value: o.id, label: o.label + (o.sub && extra.ref === 'school_years' ? ` (${o.sub})` : '') })) });
    } else if (f?.type === 'ref') {
      const opts = await options(f.ref).catch(() => []);
      out.push({ key, label: f.label, options: opts.map((o) => ({ value: o.id, label: o.label })) });
    } else if (f?.type === 'boolean') {
      out.push({ key, label: f.label.replace(/\?$/, ''), options: [{ value: 'true', label: 'Sim' }, { value: 'false', label: 'Não' }] });
    } else if (f) {
      out.push({ key, label: f.label, options: fieldOptions(f) });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
export function listPage(key, opts = {}) {
  return async (view, ctx) => {
    const def = entityDef(key);
    const ui = { ...ENTITY_UI[key], ...opts };
    const canCreate = can(def.module, 'criar') && !def.noCreate;
    const canExport = can(def.module, 'exportar');
    mount(view, html`
      ${pageHeader({
        title: ui.title || def.plural, subtitle: ui.subtitle,
        actions: html`${canExport ? html`<button class="btn btn-secondary" data-export>${ic('download')}Exportar CSV</button>` : ''}
          ${canCreate ? (ui.modal ? html`<button class="btn btn-primary" data-new>${ic('plus')}${ui.newLabel}</button>` : html`<a class="btn btn-primary" href="#${ui.newPath}">${ic('plus')}${ui.newLabel}</a>`) : ''}`,
      })}
      <div data-table></div>`);
    const table = await entityTable(view.querySelector('[data-table]'), key, { ...ui, initialFilters: ctx.query });
    on(view, 'click', '[data-new]', async () => { if (await entityModal(key)) table.reload(); });
    on(view, 'click', '[data-export]', () => exportCSV(key, table.params()));
  };
}

/** Tabela de uma entidade (reutilizada dentro de outras telas). */
export async function entityTable(el, key, ui = {}) {
  const def = entityDef(key);
  const cfg = { ...ENTITY_UI[key], ...ui };
  const fields = (cfg.columns || def.fields.filter((f) => f.list).map((f) => f.name)).map((n) => def.fields.find((f) => f.name === n)).filter(Boolean);
  const canEdit = can(def.module, 'editar');
  const canDelete = can(def.module, 'excluir');
  const filters = await filterDefs(def, cfg);
  const fixed = cfg.fixed || {};
  const initial = {};
  for (const f of filters) if (cfg.initialFilters?.[f.key]) initial[f.key] = cfg.initialFilters[f.key];
  const table = new DataTable(el, {
    persist: cfg.persist === false ? null : `${key}${cfg.persistSuffix || ''}`,
    initial: Object.keys(initial).length ? { filters: initial } : undefined,
    search: cfg.search ?? `Buscar ${def.plural.toLowerCase()}…`,
    filters: filters.filter((f) => !(f.key in fixed)),
    columns: fields.map((f) => ({
      key: f.name, label: f.label, sort: !!(f.sort || f.list),
      render: (r) => (f.name === def.title ? html`<span class="strong">${r[f.name] ?? '—'}</span>` : cell(f, r)),
    })),
    fetch: (p) => api.get(`/e/${key}`, { ...p, ...fixed }),
    onRow: (row) => {
      if (cfg.onRow) return cfg.onRow(row, table);
      if (def.detail && cfg.path) return go(`${cfg.path}/${row.id}`);
      if (canEdit) entityModal(key, { id: row.id }).then((r) => r && table.reload());
    },
    actions: canEdit || canDelete ? (row) => html`
      ${canEdit ? html`<button class="btn btn-ghost btn-icon btn-sm" data-edit="${row.id}" title="Editar" aria-label="Editar">${ic('pencil', 'sm')}</button>` : ''}
      ${canDelete ? html`<button class="btn btn-ghost btn-icon btn-sm" data-del="${row.id}" title="Excluir" aria-label="Excluir">${ic('trash-2', 'sm')}</button>` : ''}` : null,
    empty: cfg.empty,
    toolbar: cfg.toolbar,
  });
  on(el, 'click', '[data-edit]', async (e, b) => {
    const id = Number(b.dataset.edit);
    if (def.detail && cfg.newPath && !cfg.modal) return go(`${cfg.path}/${id}/editar`);
    if (await entityModal(key, { id })) table.reload();
  });
  on(el, 'click', '[data-del]', async (e, b) => {
    const row = table.rows.find((r) => r.id === Number(b.dataset.del));
    const ok = await confirmDialog({ title: `Excluir ${def.label.toLowerCase()}?`, message: `"${row?.[def.title] ?? row?.id}" será excluído. A ação fica registrada na auditoria.`, confirmLabel: 'Excluir', danger: true });
    if (!ok) return;
    try { await api.del(`/e/${key}/${row.id}`); toast('Excluído.', 'success'); clearOptions(key); table.reload(); } catch (err) { toastError(err); }
  });
  return table;
}

export async function exportCSV(key, params) {
  const def = entityDef(key);
  try {
    const r = await api.get(`/e/${key}`, { ...params, page: 1, size: 2000, export: 1 });
    const cols = def.fields.filter((f) => f.list || (!f.virtual && !f.hidden && f.type !== 'markdown'));
    const custom = def.customFields ? settings().custom_fields?.[def.customFields] || [] : [];
    const csv = toCSV(r.rows, [
      ...cols.map((f) => ({ label: f.label, value: (row) => { const c = cell(f, row); return typeof c === 'object' ? String(c).replace(/<[^>]+>/g, '') : c; } })),
      ...custom.map((f) => ({ label: f.label, value: (row) => { const v = row.extra?.[f.name]; return v === true ? 'Sim' : v === false ? 'Não' : v ?? ''; } })),
    ]);
    downloadFile(`${def.plural.toLowerCase().replace(/\s+/g, '-')}.csv`, csv, 'text/csv;charset=utf-8');
    toast(`${r.rows.length} registro(s) exportado(s).`, 'success');
  } catch (e) { toastError(e); }
}

function customDefsFor(def) {
  return def.customFields ? settings().custom_fields?.[def.customFields] || [] : [];
}

/** Envia o formulário e mostra erros por campo. Retorna o registro salvo ou null. */
async function submit(key, id, root) {
  const def = entityDef(key);
  const custom = customDefsFor(def);
  if (!validateForm(root, def.fields)) return null;
  const data = readForm(root, def.fields, custom);
  try {
    const saved = id ? await api.put(`/e/${key}/${id}`, data) : await api.post(`/e/${key}`, data);
    clearOptions(key);
    return saved;
  } catch (e) {
    if (e.data?.details?.field && showFieldError(root, e.data.details.field, e.message)) {
      root.querySelector('.field.invalid input, .field.invalid select')?.focus();
    } else toastError(e);
    return null;
  }
}

/** Formulário em janela (modal). */
export async function entityModal(key, { id, values = {}, title, omit = ENTITY_UI[key]?.omit || [] } = {}) {
  const def = entityDef(key);
  let current = values;
  if (id) {
    try { current = await api.get(`/e/${key}/${id}`); } catch (e) { toastError(e); return null; }
  }
  let saved = null;
  await modal({
    title: title || (id ? `Editar ${def.label.toLowerCase()}` : `${ENTITY_UI[key]?.newLabel || `Novo(a) ${def.label.toLowerCase()}`}`),
    size: 'lg',
    body: formHtml(def.fields, current, { customDefs: customDefsFor(def), omit }),
    actions: [{ label: 'Cancelar', kind: 'ghost', value: null }, { label: 'Salvar', kind: 'primary', value: 'save', icon: 'save' }],
    onOpen: (d) => { bindForm(d); afterBind(key, d); },
    onAction: async (v, d) => {
      if (v !== 'save') return true;
      saved = await submit(key, id, d.querySelector('form'));
      if (!saved) return false;
      toast('Salvo com sucesso.', 'success');
      return true;
    },
  });
  return saved;
}

/** Ajustes específicos depois de montar o formulário. */
function afterBind(key, root) {
  if (key === 'classes') {
    const course = root.querySelector('[name=course_id]');
    const level = root.querySelector('[name=level]');
    const shift = root.querySelector('[name=shift]');
    const name = root.querySelector('[name=name]');
    const year = root.querySelector('[name=school_year_id]');
    if (level && !level.getAttribute('list')) { level.setAttribute('list', 'levelsList'); level.insertAdjacentHTML('afterend', '<datalist id="levelsList"></datalist>'); }
    const loadLevels = async () => {
      if (!course?.value) return;
      const c = await api.get(`/e/courses/${course.value}`).catch(() => null);
      if (!c) return;
      root.querySelector('#levelsList').innerHTML = (c.levels || []).map((l) => `<option value="${l}">`).join('');
      if (!level.value && c.levels?.length === 1) level.value = c.levels[0];
    };
    course?.addEventListener('change', loadLevels);
    course?.addEventListener('options-loaded', loadLevels);
    year?.addEventListener('options-loaded', () => {
      if (!year.value) { const cur = [...year.options].find((o) => o.textContent.includes('atual')); if (cur) year.value = cur.value; }
    });
    const suggest = () => { if (!name.dataset.touched && level.value) name.value = `${level.value}${shift?.value ? ` – ${shift.value}` : ''}`; };
    name?.addEventListener('input', () => { name.dataset.touched = '1'; });
    level?.addEventListener('change', suggest);
    shift?.addEventListener('change', suggest);
  }
}

// ---------------------------------------------------------------------------
/** Formulário em página inteira (alunos, professores, cursos, disciplinas, turmas). */
export function formPage(key) {
  return async (view, { params }) => {
    const def = entityDef(key);
    const ui = ENTITY_UI[key];
    const id = params.id ? Number(params.id) : null;
    if (!can(def.module, id ? 'editar' : 'criar')) throw Object.assign(new Error('Seu perfil não pode fazer esta alteração.'), { status: 403 });
    const current = id ? await api.get(`/e/${key}/${id}`) : {};
    const back = id ? `${ui.path}/${id}` : ui.path;
    mount(view, html`
      ${pageHeader({
        title: id ? `Editar: ${current[def.title] ?? ''}` : ui.newLabel,
        crumbs: [{ label: def.plural, href: ui.path }, ...(id ? [{ label: current[def.title], href: back }] : []), { label: id ? 'Editar' : 'Novo' }],
      })}
      <div class="card">${formHtml(def.fields, current, { customDefs: customDefsFor(def) })}</div>
      <div class="row end mt-2" style="position:sticky;bottom:0;padding:12px 0;background:linear-gradient(transparent, var(--canvas) 30%)">
        <a class="btn btn-ghost" href="#${back}">Cancelar</a>
        <button class="btn btn-primary" data-save>${ic('save')}Salvar</button>
      </div>`);
    const form = view.querySelector('form');
    bindForm(form);
    afterBind(key, form);
    let dirty = false;
    form.addEventListener('input', () => { dirty = true; });
    form.addEventListener('change', () => { dirty = true; });
    setGuard(() => dirty);
    form.addEventListener('submit', (e) => { e.preventDefault(); view.querySelector('[data-save]').click(); });
    on(view, 'click', '[data-save]', async (e, btn) => {
      btn.disabled = true;
      const saved = await submit(key, id, form);
      btn.disabled = false;
      if (!saved) return;
      dirty = false;
      setGuard(null);
      toast(id ? 'Alterações salvas.' : `${def.label} cadastrado(a).`, 'success');
      go(def.detail ? `${ui.path}/${saved.id}` : ui.path);
    });
  };
}

export { raw, $ };
