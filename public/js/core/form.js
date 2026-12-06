// Formulários gerados a partir da definição dos campos (vinda do servidor).
import { html, raw, esc, $, $$, on, debounce } from './dom.js';
import { ic } from './ui.js';
import { fieldOptions, options as loadOptions } from './store.js';
import { md, fmtCPF, fmtCEP } from './format.js';

const INPUT_TYPES = { text: 'text', email: 'email', phone: 'tel', cpf: 'text', cep: 'text', uf: 'text', date: 'date', number: 'number', integer: 'number', money: 'number', color: 'color' };
const MASKS = {
  cpf: (v) => v.replace(/\D/g, '').slice(0, 11).replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d{1,2})$/, '$1-$2'),
  cep: (v) => v.replace(/\D/g, '').slice(0, 8).replace(/(\d{5})(\d)/, '$1-$2'),
  phone: (v) => {
    const d = v.replace(/\D/g, '').slice(0, 11);
    if (d.length <= 2) return d.length ? `(${d}` : '';
    if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
    if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
    return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  },
  uf: (v) => v.replace(/[^a-z]/gi, '').slice(0, 2).toUpperCase(),
};

function displayValue(field, v) {
  if (v === null || v === undefined) return '';
  if (field.type === 'cpf') return fmtCPF(v) === '—' ? '' : fmtCPF(v);
  if (field.type === 'cep') return fmtCEP(v) === '—' ? '' : fmtCEP(v);
  if (field.type === 'date') return String(v).slice(0, 10);
  return v;
}

/** HTML de um campo. `name` pode ter prefixo (ex.: extra.cf_x). */
export function fieldHtml(field, value, { name = field.name } = {}) {
  const id = `f_${name.replace(/\W/g, '_')}`;
  const req = field.required ? html`<span class="req" aria-hidden="true">*</span>` : '';
  const label = html`<label for="${id}">${field.label}${req}</label>`;
  const help = field.help ? html`<span class="help">${field.help}</span>` : '';
  const col = field.col === 3 || ['markdown'].includes(field.type) ? 'col-3' : field.col === 2 || field.type === 'textarea' ? 'col-2' : '';
  const wrap = (inner) => html`<div class="field ${col}" data-field="${name}">${inner}<span class="err" hidden></span></div>`;
  const common = raw(`id="${id}" name="${esc(name)}" ${field.required ? 'required' : ''} ${field.readonly ? 'readonly' : ''} ${field.placeholder ? `placeholder="${esc(field.placeholder)}"` : ''}`);

  switch (field.type) {
    case 'boolean':
      return wrap(html`<span class="label">&nbsp;</span><label class="switch"><input type="checkbox" ${common} ${value ? 'checked' : ''}><span>${field.label}</span></label>${help}`);
    case 'textarea':
      return wrap(html`${label}<textarea class="textarea" ${common} rows="3">${value ?? ''}</textarea>${help}`);
    case 'markdown':
      return wrap(html`<div class="row between"><label for="${id}">${field.label}${req}</label>
        <div class="md-toolbar"><button type="button" class="btn btn-ghost btn-sm" data-md-preview="${id}">${ic('eye', 'sm')}Pré-visualizar</button></div></div>
        <textarea class="textarea md" ${common}>${value ?? ''}</textarea>
        <div class="md-preview" data-preview-for="${id}" hidden></div>
        <span class="help">Use "- " para listas, "**texto**" para negrito e "# " para títulos.</span>`);
    case 'select': {
      const opts = fieldOptions(field);
      return wrap(html`${label}<select class="select" ${common}>
        ${!field.required || value === null || value === undefined ? html`<option value="">— Selecione —</option>` : ''}
        ${opts.map((o) => html`<option value="${o.value}" ${String(o.value) === String(value ?? '') ? 'selected' : ''}>${o.label}</option>`)}
        ${value && !opts.find((o) => String(o.value) === String(value)) ? html`<option value="${value}" selected>${value} (não está mais na lista)</option>` : ''}
      </select>${help}`);
    }
    case 'multiselect': {
      const opts = fieldOptions(field);
      const vals = Array.isArray(value) ? value.map(String) : [];
      return wrap(html`<span class="label">${field.label}${req}</span><div class="chips" data-multi="${name}">
        ${opts.map((o) => html`<label class="chip-opt"><input type="checkbox" value="${o.value}" ${vals.includes(String(o.value)) ? 'checked' : ''}>${o.label}</label>`)}
      </div>${help}`);
    }
    case 'tags': {
      const vals = Array.isArray(value) ? value : [];
      return wrap(html`${label}<div class="tags-box" data-tags="${name}">${vals.map((v) => html`<span class="tag" data-v="${v}">${v}<button type="button" aria-label="Remover">×</button></span>`)}
        <input id="${id}" placeholder="Digite e tecle Enter"></div>${help}`);
    }
    case 'ref':
      if (field.ref === 'students') {
        return wrap(html`${label}<div class="combo" data-combo="students"><input type="hidden" name="${name}" value="${value ?? ''}">
          <div class="input-icon">${ic('search')}<input class="input" id="${id}" autocomplete="off" placeholder="Digite o nome do aluno" data-combo-input></div>
          <div class="combo-list" hidden></div></div>${help}`);
      }
      return wrap(html`${label}<select class="select" ${common} data-ref="${field.ref}" data-value="${value ?? ''}"><option value="">Carregando…</option></select>${help}`);
    case 'multiref': {
      const vals = Array.isArray(value) ? value.map(Number) : [];
      return wrap(html`<span class="label">${field.label}${req}</span><div class="chips" data-multiref="${field.ref}" data-name="${name}" data-values="${JSON.stringify(vals)}"><span class="muted small">Carregando…</span></div>${help}`);
    }
    default: {
      const t = INPUT_TYPES[field.type] || 'text';
      const extra = field.type === 'money' ? raw('step="0.01" min="0"') : field.type === 'number' ? raw('step="any"') : field.type === 'integer' ? raw('step="1"') : '';
      const mask = MASKS[field.type] ? raw(`data-mask="${field.type}" inputmode="${field.type === 'uf' ? 'text' : 'numeric'}"`) : '';
      const v = displayValue(field, value);
      if (field.type === 'color') {
        return wrap(html`${label}<div class="color-row"><input type="color" ${common} value="${v || '#2C7A7A'}"><span class="muted small">${v || ''}</span></div>${help}`);
      }
      return wrap(html`${label}<input class="input" type="${t}" ${common} ${extra} ${mask} value="${v}" ${field.maxLength ? raw(`maxlength="${field.maxLength}"`) : ''}>${help}`);
    }
  }
}

/**
 * Formulário completo, agrupado por seções.
 * @param fields definição dos campos
 * @param values valores atuais
 * @param customDefs campos personalizados (gravados em extra)
 */
export function formHtml(fields, values = {}, { customDefs = [], omit = [] } = {}) {
  const visible = fields.filter((f) => !f.virtual && !f.hidden && !omit.includes(f.name) && !(f.readonly && !values?.id));
  const sections = [];
  for (const f of visible) {
    const s = f.section || '';
    let sec = sections.find((x) => x.name === s);
    if (!sec) { sec = { name: s, fields: [] }; sections.push(sec); }
    sec.fields.push(f);
  }
  const extra = values?.extra || {};
  return html`<form class="entity-form" novalidate>
    ${sections.map((s) => html`<div class="form-section">${s.name ? html`<h3>${s.name}</h3>` : ''}<div class="form-grid">${s.fields.map((f) => fieldHtml(f, values?.[f.name] ?? (values?.id ? null : f.default)))}</div></div>`)}
    ${customDefs.length ? html`<div class="form-section"><h3>Campos personalizados</h3><div class="form-grid">${customDefs.map((f) => fieldHtml(f, extra[f.name], { name: `extra.${f.name}` }))}</div></div>` : ''}
  </form>`;
}

/** Liga máscaras, CEP automático, selects de referência, tags e pré-visualização. */
export function bindForm(root) {
  on(root, 'input', '[data-mask]', (e, el) => { const pos = el.value.length; el.value = MASKS[el.dataset.mask](el.value); if (pos !== el.value.length) el.setSelectionRange(el.value.length, el.value.length); });
  on(root, 'input', 'input[type=color]', (e, el) => { const s = el.parentElement.querySelector('span'); if (s) s.textContent = el.value; });
  on(root, 'click', '[data-md-preview]', (e, b) => {
    const ta = root.querySelector(`#${b.dataset.mdPreview}`);
    const pv = root.querySelector(`[data-preview-for="${b.dataset.mdPreview}"]`);
    const showing = !pv.hidden;
    pv.hidden = showing; ta.hidden = !showing;
    if (!showing) pv.innerHTML = String(md(ta.value));
    b.innerHTML = showing ? `${ic('eye', 'sm')}Pré-visualizar` : `${ic('pencil', 'sm')}Editar`;
  });
  // CEP -> endereço (ViaCEP)
  const cep = root.querySelector('[data-mask=cep]');
  if (cep) {
    cep.addEventListener('blur', async () => {
      const d = cep.value.replace(/\D/g, '');
      if (d.length !== 8) return;
      try {
        const r = await fetch(`https://viacep.com.br/ws/${d}/json/`).then((x) => x.json());
        if (r.erro) return;
        const set = (n, v) => { const el = root.querySelector(`[name=${n}]`); if (el && !el.value && v) el.value = v; };
        set('street', r.logradouro); set('district', r.bairro); set('city', r.localidade); set('state', r.uf);
      } catch { /* sem internet: ignora */ }
    });
  }
  // tags
  $$('[data-tags]', root).forEach((box) => {
    const input = box.querySelector('input');
    const add = () => {
      const v = input.value.trim().replace(/,$/, '');
      if (!v || [...box.querySelectorAll('.tag')].some((t) => t.dataset.v === v)) { input.value = ''; return; }
      const span = document.createElement('span');
      span.className = 'tag'; span.dataset.v = v;
      span.innerHTML = `${esc(v)}<button type="button" aria-label="Remover">×</button>`;
      box.insertBefore(span, input);
      input.value = '';
    };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add(); } if (e.key === 'Backspace' && !input.value) box.querySelector('.tag:last-of-type')?.remove(); });
    input.addEventListener('blur', add);
    box.addEventListener('click', (e) => { if (e.target.closest('.tag button')) e.target.closest('.tag').remove(); else input.focus(); });
  });
  // selects de referência
  $$('select[data-ref]', root).forEach(async (sel) => {
    try {
      const opts = await loadOptions(sel.dataset.ref);
      const v = sel.dataset.value;
      sel.innerHTML = `<option value="">${sel.required ? '— Selecione —' : '— Nenhum —'}</option>` +
        opts.map((o) => `<option value="${o.id}" ${String(o.id) === v ? 'selected' : ''}>${esc(o.label)}${o.sub ? ` · ${esc(o.sub)}` : ''}</option>`).join('');
      if (v && !opts.find((o) => String(o.id) === v)) sel.insertAdjacentHTML('beforeend', `<option value="${esc(v)}" selected>#${esc(v)}</option>`);
      sel.dispatchEvent(new Event('options-loaded'));
    } catch { sel.innerHTML = '<option value="">Não foi possível carregar</option>'; }
  });
  // múltipla referência (chips)
  $$('[data-multiref]', root).forEach(async (box) => {
    try {
      const opts = await loadOptions(box.dataset.multiref);
      const vals = JSON.parse(box.dataset.values || '[]');
      box.innerHTML = opts.map((o) => `<label class="chip-opt"><input type="checkbox" value="${o.id}" ${vals.includes(o.id) ? 'checked' : ''}>${esc(o.label)}</label>`).join('') || '<span class="muted small">Nenhuma opção cadastrada.</span>';
    } catch { box.innerHTML = '<span class="err">Não foi possível carregar.</span>'; }
  });
  // combobox de alunos
  $$('[data-combo]', root).forEach((box) => bindCombo(box));
}

function bindCombo(box) {
  const hidden = box.querySelector('input[type=hidden]');
  const input = box.querySelector('[data-combo-input]');
  const list = box.querySelector('.combo-list');
  const entity = box.dataset.combo;
  if (hidden.value) loadOptions(entity, { ids: [hidden.value] }).then((r) => { if (r[0]) input.value = r[0].label; }).catch(() => {});
  const search = debounce(async () => {
    const q = input.value.trim();
    hidden.value = '';
    if (q.length < 2) { list.hidden = true; return; }
    const res = await loadOptions(entity, { q }).catch(() => []);
    list.innerHTML = res.length ? res.slice(0, 30).map((o) => `<button type="button" data-id="${o.id}" data-label="${esc(o.label)}"><span>${esc(o.label)}</span><span class="muted small">${esc(o.sub || '')}</span></button>`).join('') : '<div class="state small" style="padding:14px">Nenhum aluno encontrado</div>';
    list.hidden = false;
  }, 250);
  input.addEventListener('input', search);
  list.addEventListener('mousedown', (e) => {
    const b = e.target.closest('button[data-id]');
    if (!b) return;
    e.preventDefault();
    hidden.value = b.dataset.id;
    input.value = b.dataset.label;
    list.hidden = true;
    box.dispatchEvent(new CustomEvent('combo-change', { bubbles: true, detail: { id: Number(b.dataset.id) } }));
  });
  input.addEventListener('blur', () => setTimeout(() => { list.hidden = true; }, 150));
}

/** Lê os valores do formulário conforme a definição dos campos. */
export function readForm(root, fields, customDefs = []) {
  const out = {};
  const read = (f, name) => {
    const el = root.querySelector(`[name="${CSS.escape(name)}"]`);
    switch (f.type) {
      case 'boolean': return el ? el.checked : undefined;
      case 'multiselect': return [...root.querySelectorAll(`[data-multi="${CSS.escape(name)}"] input:checked`)].map((i) => i.value);
      case 'tags': return [...root.querySelectorAll(`[data-tags="${CSS.escape(name)}"] .tag`)].map((t) => t.dataset.v);
      case 'multiref': return [...root.querySelectorAll(`[data-name="${CSS.escape(name)}"] input:checked`)].map((i) => Number(i.value));
      default: return el ? el.value : undefined;
    }
  };
  for (const f of fields) {
    if (f.virtual || f.readonly || f.hidden) continue;
    const v = read(f, f.name);
    if (v !== undefined) out[f.name] = v;
  }
  if (customDefs.length) {
    out.extra = {};
    for (const f of customDefs) { const v = read(f, `extra.${f.name}`); if (v !== undefined) out.extra[f.name] = v; }
  }
  return out;
}

/** Validação no navegador (o servidor valida de novo). Retorna true se ok. */
export function validateForm(root, fields) {
  let ok = true;
  root.querySelectorAll('.field.invalid').forEach((f) => { f.classList.remove('invalid'); const e = f.querySelector('.err'); if (e) e.hidden = true; });
  for (const f of fields) {
    if (!f.required || f.virtual || f.readonly || f.hidden) continue;
    const wrap = root.querySelector(`[data-field="${CSS.escape(f.name)}"]`);
    if (!wrap) continue;
    let empty;
    if (f.type === 'multiselect' || f.type === 'multiref') empty = !wrap.querySelector('input:checked');
    else if (f.type === 'tags') empty = !wrap.querySelector('.tag');
    else { const el = wrap.querySelector(`[name="${CSS.escape(f.name)}"]`); empty = !el || !String(el.value).trim(); }
    if (empty) { ok = false; showFieldError(root, f.name, 'Campo obrigatório.'); }
  }
  if (!ok) root.querySelector('.field.invalid input, .field.invalid select, .field.invalid textarea')?.focus();
  return ok;
}

export function showFieldError(root, name, message) {
  const wrap = root.querySelector(`[data-field="${CSS.escape(name)}"]`);
  if (!wrap) return false;
  wrap.classList.add('invalid');
  const e = wrap.querySelector('.err');
  if (e) { e.textContent = message; e.hidden = false; }
  return true;
}
