// Configurações: identidade, aparência, regras acadêmicas, listas, campos personalizados e segurança.
import { html, mount, on, esc } from '../core/dom.js';
import { api } from '../core/api.js';
import { setGuard } from '../core/router.js';
import { can, refreshMeta, applyTheme, store } from '../core/store.js';
import { ic, toast, toastError, pageHeader, tabsHtml, loading, confirmDialog } from '../core/ui.js';
import { fieldHtml } from '../core/form.js';

const SCHOOL_FIELDS = [
  ['name', 'Nome da escola'], ['short_name', 'Nome curto'], ['system_name', 'Nome do sistema'], ['legal_name', 'Razão social / mantenedora'], ['cnpj', 'CNPJ'],
  ['address', 'Endereço'], ['city', 'Cidade'], ['state', 'UF'], ['phones', 'Telefones'], ['whatsapp', 'WhatsApp (só números, com DDI)'], ['email', 'E-mail'],
  ['site', 'Site'], ['instagram', 'Instagram'], ['director', 'Direção (assina documentos)'], ['secretary', 'Secretaria (assina documentos)'],
  ['motto', 'Frase de apresentação'], ['mission', 'Missão (aparece no menu e nos relatórios)'],
];
const THEME_FIELDS = [['primary', 'Cor principal (botões e links)'], ['primary_hover', 'Cor principal ao passar o mouse'], ['accent', 'Amarelo de destaque (topo, menu ativo)'], ['accent_strong', 'Destaque forte'], ['turquoise', 'Turquesa (gráficos)'], ['brown', 'Marrom (títulos)'], ['ink', 'Texto'], ['rose', 'Fundo suave']];
const DEFAULT_THEME = { primary: '#2C7A7A', primary_hover: '#379090', accent: '#FFC544', accent_strong: '#FFBF1A', turquoise: '#00BFB0', brown: '#3E3632', ink: '#232323', rose: '#FFF3F3' };
const LIST_NAMES = {
  student_status: 'Situações do aluno', enrollment_status: 'Situações da matrícula', material_status: 'Situação do material didático', teacher_bond: 'Vínculos do professor',
  shifts: 'Turnos', knowledge_areas: 'Áreas do conhecimento', assessment_kinds: 'Tipos de avaliação', tutoring_kinds: 'Tipos de encontro (tutoria)', tutoring_topics: 'Temas da tutoria',
  guardian_relation: 'Parentesco do responsável', course_kind: 'Tipos de curso', grading_mode: 'Formas de avaliação', year_status: 'Situações do ano letivo',
};
const PROTECTED_LISTS = new Set(['course_kind', 'grading_mode', 'enrollment_status', 'year_status']);
const TONES = [['', 'Sem cor'], ['green', 'Verde'], ['yellow', 'Amarelo'], ['red', 'Vermelho'], ['teal', 'Azul-petróleo'], ['gray', 'Cinza']];

export async function settingsPage(view, { query }) {
  let s = await api.get('/settings');
  const ed = can('configuracoes', 'editar');
  let tab = query.aba || 'identidade';
  let dirty = false;
  setGuard(() => dirty);
  mount(view, html`${pageHeader({ title: 'Configurações', subtitle: 'Tudo que define o jeito do Sanquim: dados da escola, cores, regras de nota e frequência, listas de opções e campos extras nos cadastros. As mudanças valem na hora e ficam na auditoria.' })}
    <div data-tabs></div><div data-panel></div>`);
  let panel = view.querySelector('[data-panel]');

  const save = async (key, value, btn) => {
    if (btn) btn.disabled = true;
    try {
      s[key] = await api.put(`/settings/${key}`, value);
      await refreshMeta();
      dirty = false;
      toast('Configurações salvas.', 'success');
    } catch (e) { toastError(e); }
    if (btn) btn.disabled = false;
  };
  const footer = (k) => (ed ? html`<div class="row end mt-3"><button class="btn btn-primary" data-save="${k}">${ic('save')}Salvar</button></div>` : '');

  const render = () => {
    const n = panel.cloneNode(false); panel.replaceWith(n); panel = n;
    view.querySelector('[data-tabs]').innerHTML = String(tabsHtml([
      { key: 'identidade', label: 'Identidade', icon: 'school' }, { key: 'aparencia', label: 'Aparência', icon: 'palette' },
      { key: 'academico', label: 'Regras acadêmicas', icon: 'sliders-horizontal' }, { key: 'listas', label: 'Listas de opções', icon: 'list' },
      { key: 'campos', label: 'Campos personalizados', icon: 'list-plus' }, { key: 'seguranca', label: 'Segurança', icon: 'shield' },
    ], tab));
    panel.addEventListener('input', () => { dirty = true; });
    ({ identidade, aparencia, academico, listas, campos, seguranca })[tab]();
  };

  // ---- Identidade
  const identidade = () => {
    const sc = s.school;
    mount(panel, html`<div class="grid grid-3">
      <div class="card span-2"><div class="form-grid">${SCHOOL_FIELDS.map(([k, l]) => fieldHtml({ name: k, label: l, type: ['mission', 'motto'].includes(k) ? 'textarea' : 'text', readonly: !ed, col: ['mission', 'motto', 'address', 'legal_name'].includes(k) ? 2 : 1 }, sc[k]))}</div>${footer('school')}</div>
      <div class="card"><h3 class="mb-2">Logo</h3><div style="background:var(--canvas);border-radius:12px;padding:16px;text-align:center"><img id="logoPrev" src="${sc.logo || '/img/logo.png'}" alt="Logo" style="max-height:110px"></div>
        ${ed ? html`<div class="stack mt-2"><label class="btn btn-secondary btn-block">${ic('upload')}Enviar nova imagem<input type="file" id="logoFile" accept="image/png,image/jpeg,image/webp,image/svg+xml" hidden></label>
          <button class="btn btn-ghost btn-block" data-logo-reset>Voltar ao logo padrão</button><p class="xs muted">PNG com fundo transparente fica melhor (até 400 KB). Aparece no menu, no login e nos PDFs.</p></div>` : ''}</div></div>`);
    panel.querySelector('#logoFile')?.addEventListener('change', (e) => {
      const f = e.target.files[0];
      if (!f) return;
      if (f.size > 420_000) { toast('Imagem grande demais (máximo ~400 KB).', 'error'); return; }
      const r = new FileReader();
      r.onload = () => { panel.querySelector('#logoPrev').src = r.result; panel.dataset.logo = r.result; dirty = true; };
      r.readAsDataURL(f);
    });
    on(panel, 'click', '[data-logo-reset]', () => { panel.querySelector('#logoPrev').src = '/img/logo.png'; panel.dataset.logo = '/img/logo.png'; dirty = true; });
    on(panel, 'click', '[data-save=school]', (e, b) => {
      const v = Object.fromEntries(SCHOOL_FIELDS.map(([k]) => [k, panel.querySelector(`[name=${k}]`).value]));
      if (panel.dataset.logo) v.logo = panel.dataset.logo;
      save('school', v, b);
    });
  };

  // ---- Aparência
  const aparencia = () => {
    const t = s.theme;
    mount(panel, html`<div class="grid grid-2"><div class="card"><div class="form-grid" style="grid-template-columns:1fr 1fr">${THEME_FIELDS.map(([k, l]) => fieldHtml({ name: k, label: l, type: 'color' }, t[k]))}</div>
      ${ed ? html`<div class="row between mt-3"><button class="btn btn-ghost" data-theme-reset>Restaurar cores do Sanquim</button><button class="btn btn-primary" data-save="theme">${ic('save')}Salvar cores</button></div>` : ''}</div>
      <div class="card"><h3 class="mb-2">Pré-visualização</h3><div class="stack"><div style="background:var(--accent);padding:14px;border-radius:10px;font-weight:800;color:var(--brown)">Barra superior</div>
        <div class="row"><button class="btn btn-primary">Botão principal</button><button class="btn btn-secondary">Secundário</button><span class="badge teal">Selo</span></div>
        <h2>Título de exemplo</h2><p>Texto do sistema com <a href="#/configuracoes?aba=aparencia">um link</a>.</p>
        <div class="alert warn">${ic('info')}<div>Mantenha contraste suficiente: texto branco precisa de fundo escuro.</div></div></div></div></div>`);
    const read = () => Object.fromEntries(THEME_FIELDS.map(([k]) => [k, panel.querySelector(`[name=${k}]`).value]));
    panel.addEventListener('input', () => applyTheme(read()));
    on(panel, 'click', '[data-theme-reset]', () => { THEME_FIELDS.forEach(([k]) => { panel.querySelector(`[name=${k}]`).value = DEFAULT_THEME[k]; }); applyTheme(DEFAULT_THEME); dirty = true; });
    on(panel, 'click', '[data-save=theme]', (e, b) => save('theme', read(), b));
  };

  // ---- Regras acadêmicas
  const academico = () => {
    const a = s.academic;
    const f = (name, label, type, extra = {}) => fieldHtml({ name, label, type, readonly: !ed, ...extra }, a[name]);
    mount(panel, html`<div class="card"><div class="form-grid">
      ${f('grade_max', 'Nota máxima', 'number', { help: 'Escala das notas (ex.: 10).' })}
      ${f('min_grade', 'Média mínima para aprovação', 'number')}
      ${f('min_attendance', 'Frequência mínima (%)', 'number', { help: 'Pela LDB, o mínimo legal no ensino regular é 75%.' })}
      ${f('decimals', 'Casas decimais nas médias', 'integer')}
      ${f('rounding', 'Arredondamento', 'select', { options: [{ value: 'decimal', label: 'Pelas casas decimais' }, { value: 'meio_ponto', label: 'Para o 0,5 mais próximo' }] })}
      ${f('recovery_rule', 'Recuperação da etapa', 'select', { options: [{ value: 'substitui_se_maior', label: 'Substitui a média, se for maior' }, { value: 'media_se_maior', label: 'Faz a média, se for maior' }, { value: 'nenhuma', label: 'Não altera a média' }] })}
      ${f('final_exam', 'Recuperação final ao término do ano', 'boolean')}
      ${f('final_exam_min_average', 'Média mínima para ter direito à recuperação final', 'number')}
      ${f('final_exam_pass_grade', 'Nota para aprovar após a recuperação final', 'number', { help: 'Calculada como (média anual + recuperação final) ÷ 2.' })}
      ${f('justified_absence_counts', 'Falta justificada conta como falta', 'boolean')}
      ${f('tutoring_frequency_days', 'Tutoria individual a cada (dias)', 'integer', { help: 'O método do Sanquim prevê tutoria mensal (30 dias).' })}
      ${f('ra_prefix', 'Prefixo da matrícula (RA)', 'text')}
      ${f('ra_digits', 'Dígitos da matrícula (RA)', 'integer')}
    </div><p class="xs muted mt-2">Cada curso pode ter regras próprias (Cursos > Regras de avaliação). Estas são o padrão da escola.</p>${footer('academic')}</div>`);
    on(panel, 'click', '[data-save=academic]', (e, b) => {
      const v = {};
      for (const k of Object.keys(a)) {
        const el = panel.querySelector(`[name=${k}]`);
        if (!el) continue;
        v[k] = el.type === 'checkbox' ? el.checked : typeof a[k] === 'number' ? Number(String(el.value).replace(',', '.')) : el.value;
      }
      save('academic', v, b);
    });
  };

  // ---- Listas
  const listas = () => {
    let name = panel.dataset.list || 'student_status';
    let items = (s.lists[name] || []).map((i) => ({ ...i }));
    const draw = () => {
      mount(panel, html`<div class="card"><div class="row between mb-2"><div class="field" style="min-width:280px"><label for="lsel">Lista</label><select class="select" id="lsel">${Object.entries(LIST_NAMES).map(([k, l]) => html`<option value="${k}" ${k === name ? 'selected' : ''}>${l}</option>`)}</select></div>
        ${ed ? html`<button class="btn btn-secondary btn-sm" data-add-item>${ic('plus', 'sm')}Adicionar opção</button>` : ''}</div>
        ${PROTECTED_LISTS.has(name) ? html`<div class="alert warn mb-2">${ic('triangle-alert')}<div>O sistema usa os <b>códigos</b> desta lista em regras internas. Você pode mudar os nomes exibidos, mas evite alterar ou remover códigos.</div></div>` : ''}
        <table class="table compact"><thead><tr><th>Código (gravado no banco)</th><th>Nome exibido</th><th>Cor do selo</th><th></th></tr></thead><tbody>
          ${items.map((it, i) => html`<tr><td><input class="input" data-i="${i}" data-k="value" value="${it.value}" ${ed && !PROTECTED_LISTS.has(name) ? '' : 'readonly'}></td><td><input class="input" data-i="${i}" data-k="label" value="${it.label}" ${ed ? '' : 'readonly'}></td>
            <td><select class="select" data-i="${i}" data-k="color" ${ed ? '' : 'disabled'}>${TONES.map(([v, l]) => html`<option value="${v}" ${(it.color || '') === v ? 'selected' : ''}>${l}</option>`)}</select></td>
            <td class="actions">${ed ? html`<button class="btn btn-ghost btn-icon btn-sm" data-up="${i}" ${i === 0 ? 'disabled' : ''} aria-label="Subir">${ic('arrow-up', 'sm')}</button>${PROTECTED_LISTS.has(name) ? '' : html`<button class="btn btn-ghost btn-icon btn-sm" data-rm="${i}" aria-label="Remover">${ic('trash-2', 'sm')}</button>`}` : ''}</td></tr>`)}
        </tbody></table>
        <p class="xs muted mt-1">Registros antigos com um código removido continuam guardados e aparecem como "(não está mais na lista)".</p>${footer('lists')}</div>`);
    };
    draw();
    on(panel, 'change', '#lsel', async (e, sel) => {
      if (dirty && !(await confirmDialog({ title: 'Descartar alterações?', message: 'Há mudanças não salvas nesta lista.', confirmLabel: 'Descartar', danger: true }))) { sel.value = name; return; }
      dirty = false; name = sel.value; panel.dataset.list = name; items = (s.lists[name] || []).map((i) => ({ ...i })); draw();
    });
    on(panel, 'input', '[data-i]', (e, el) => { items[Number(el.dataset.i)][el.dataset.k] = el.value; });
    on(panel, 'change', 'select[data-i]', (e, el) => { items[Number(el.dataset.i)].color = el.value; dirty = true; });
    on(panel, 'click', '[data-add-item]', () => { items.push({ value: `opcao_${items.length + 1}`, label: 'Nova opção' }); dirty = true; draw(); });
    on(panel, 'click', '[data-rm]', (e, b) => { items.splice(Number(b.dataset.rm), 1); dirty = true; draw(); });
    on(panel, 'click', '[data-up]', (e, b) => { const i = Number(b.dataset.up); [items[i - 1], items[i]] = [items[i], items[i - 1]]; dirty = true; draw(); });
    on(panel, 'click', '[data-save=lists]', (e, b) => save('lists', { [name]: items.map((i) => ({ value: i.value, label: i.label, ...(i.color ? { color: i.color } : {}) })) }, b));
  };

  // ---- Campos personalizados
  const campos = () => {
    let ent = panel.dataset.ent || 'students';
    const all = JSON.parse(JSON.stringify(s.custom_fields || {}));
    const ENTS = { students: 'Alunos', teachers: 'Professores', classes: 'Turmas' };
    const draw = () => {
      const list = all[ent] || [];
      mount(panel, html`<div class="card"><p class="small muted mb-2">Acrescente informações próprias do Sanquim aos cadastros sem mexer no banco de dados (ficam guardadas no campo <code>extra</code>). Elas aparecem no formulário, na ficha e na exportação CSV.</p>
        <div class="row between mb-2"><div class="term-tabs">${Object.entries(ENTS).map(([k, l]) => html`<button class="${k === ent ? 'active' : ''}" data-ent="${k}">${l}</button>`)}</div>
          ${ed ? html`<button class="btn btn-secondary btn-sm" data-add-cf>${ic('plus', 'sm')}Novo campo</button>` : ''}</div>
        ${list.length ? html`<table class="table compact"><thead><tr><th>Rótulo</th><th>Tipo</th><th>Opções (para "lista")</th><th>Obrigatório</th><th></th></tr></thead><tbody>
          ${list.map((f, i) => html`<tr><td><input class="input" data-cf="${i}" data-k="label" value="${f.label}" ${ed ? '' : 'readonly'}><div class="xs muted">${f.name || '(código gerado ao salvar)'}</div></td>
            <td><select class="select" data-cf="${i}" data-k="type" ${ed ? '' : 'disabled'}>${[['text', 'Texto curto'], ['textarea', 'Texto longo'], ['number', 'Número'], ['date', 'Data'], ['boolean', 'Sim/Não'], ['select', 'Lista']].map(([v, l]) => html`<option value="${v}" ${f.type === v ? 'selected' : ''}>${l}</option>`)}</select></td>
            <td><input class="input" data-cf="${i}" data-k="options" value="${(f.options || []).join(', ')}" placeholder="Separadas por vírgula" ${ed && f.type === 'select' ? '' : 'disabled'}></td>
            <td class="center"><input type="checkbox" data-cf="${i}" data-k="required" ${f.required ? 'checked' : ''} ${ed ? '' : 'disabled'}></td>
            <td class="actions">${ed ? html`<button class="btn btn-ghost btn-icon btn-sm" data-rm-cf="${i}" aria-label="Remover">${ic('trash-2', 'sm')}</button>` : ''}</td></tr>`)}
        </tbody></table>` : html`<p class="muted small">Nenhum campo extra em ${ENTS[ent].toLowerCase()}.</p>`}
        <p class="xs muted mt-1">Remover um campo não apaga os dados já gravados; eles apenas deixam de aparecer.</p>${footer('custom_fields')}</div>`);
    };
    draw();
    on(panel, 'click', '[data-ent]', (e, b) => { ent = b.dataset.ent; panel.dataset.ent = ent; draw(); });
    on(panel, 'click', '[data-add-cf]', () => { (all[ent] ||= []).push({ label: 'Novo campo', type: 'text' }); dirty = true; draw(); });
    on(panel, 'click', '[data-rm-cf]', (e, b) => { all[ent].splice(Number(b.dataset.rmCf), 1); dirty = true; draw(); });
    on(panel, 'change', '[data-cf]', (e, el) => {
      const f = all[ent][Number(el.dataset.cf)];
      const k = el.dataset.k;
      f[k] = el.type === 'checkbox' ? el.checked : k === 'options' ? el.value.split(',').map((x) => x.trim()).filter(Boolean) : el.value;
      if (k === 'label' && !f.name) delete f.name;
      if (k === 'type') draw();
    });
    on(panel, 'click', '[data-save=custom_fields]', async (e, b) => { await save('custom_fields', all, b); campos(); });
  };

  // ---- Segurança
  const seguranca = () => {
    const sec = s.security;
    const f = (name, label, type, extra = {}) => fieldHtml({ name, label, type, readonly: !ed, ...extra }, sec[name]);
    mount(panel, html`<div class="grid grid-2"><div class="card"><div class="form-grid" style="grid-template-columns:1fr 1fr">
        ${f('session_hours', 'Duração da sessão (horas)', 'integer')}
        ${f('password_min', 'Tamanho mínimo da senha', 'integer')}
        ${f('max_failed_logins', 'Tentativas de senha antes de bloquear', 'integer')}
        ${f('lock_minutes', 'Minutos de bloqueio', 'integer')}
        ${f('reset_token_minutes', 'Validade do link "esqueci a senha" (min)', 'integer')}
        ${f('audit_reads', 'Registrar consultas a dados sensíveis (ficha, boletim, histórico)', 'boolean', { col: 3 })}
      </div>${footer('security')}</div>
      <div class="card"><h3 class="mb-2">Variáveis de ambiente (Netlify)</h3><p class="small muted">Definidas no painel do Netlify em <b>Project configuration > Environment variables</b>.</p>
        <table class="table compact"><tbody>
          <tr><td><code>RESEND_API_KEY</code></td><td>${store.meta?.email_enabled ? html`<span class="badge green">configurada</span>` : html`<span class="badge yellow">não configurada</span>`} Envia o e-mail de recuperação de senha (resend.com). Sem ela, a secretaria gera o link em Usuários.</td></tr>
          <tr><td><code>EMAIL_FROM</code></td><td>Remetente dos e-mails (domínio verificado no Resend).</td></tr>
          <tr><td><code>SESSION_SECRET</code></td><td>Opcional (32+ caracteres). Se ausente, um segredo aleatório é gerado e guardado no banco.</td></tr>
          <tr><td><code>SETUP_KEY</code></td><td>Opcional. Exige uma chave na configuração inicial.</td></tr>
          <tr><td><code>DATABASE_URL</code></td><td>Só se você usar um Postgres fora do Netlify (Neon, Supabase).</td></tr>
        </tbody></table>
        <div class="alert info mt-2">${ic('shield-check')}<div>Senhas guardadas com scrypt, sessão em cookie HttpOnly/SameSite, proteção CSRF, bloqueio por tentativas e auditoria de todas as ações.</div></div></div></div>`);
    on(panel, 'click', '[data-save=security]', (e, b) => {
      const v = {};
      for (const k of Object.keys(sec)) { const el = panel.querySelector(`[name=${k}]`); if (el) v[k] = el.type === 'checkbox' ? el.checked : Number(el.value); }
      save('security', v, b);
    });
  };

  on(view, 'click', '[data-tab]', async (e, b) => {
    if (dirty && !(await confirmDialog({ title: 'Descartar alterações?', message: 'Há mudanças não salvas nesta aba.', confirmLabel: 'Descartar', danger: true }))) return;
    if (tab === 'aparencia') applyTheme(s.theme);
    dirty = false; tab = b.dataset.tab; render();
  });
  render();
  return () => { setGuard(null); applyTheme(store.meta?.settings?.theme); };
}

export { esc, loading };
