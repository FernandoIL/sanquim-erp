// Tabela de dados com busca, filtros, ordenação, paginação e estados.
import { html, raw, on, debounce, storage, mount } from './dom.js';
import { ic, pager, loading, errorState, emptyState } from './ui.js';

/**
 * new DataTable(el, {
 *   columns: [{ key, label, render(row), sort: true, className }],
 *   fetch: async ({ q, page, size, sort, dir, ...filters }) => ({ rows, total }),
 *   filters: [{ key, label, options: [{value,label}] }],
 *   onRow(row), actions(row) -> html, search: 'Buscar...', empty: {title, text}, toolbar: html, size: 25, persist: 'chave'
 * })
 */
export class DataTable {
  constructor(el, opts) {
    this.el = el;
    this.o = { size: 25, search: 'Buscar…', ...opts };
    const saved = (opts.persist && storage(`tbl:${opts.persist}`)) || {};
    this.state = { q: '', page: 1, size: this.o.size, sort: opts.sort || '', dir: opts.dir || '', filters: {}, ...saved, ...(opts.initial || {}) };
    this.rows = [];
    this.total = 0;
    this.renderShell();
    this.bind();
    this.reload();
  }

  renderShell() {
    const s = this.state;
    mount(this.el, html`<div class="card pad-0">
      ${this.o.search !== false || this.o.filters?.length || this.o.toolbar ? html`<div class="toolbar">
        ${this.o.search !== false ? html`<div class="input-icon">${ic('search')}<input class="input" type="search" data-q placeholder="${this.o.search}" value="${s.q}" aria-label="${this.o.search}"></div>` : ''}
        ${(this.o.filters || []).map((f) => html`<select class="select" data-filter="${f.key}" aria-label="${f.label}">
          <option value="">${f.label}: todos</option>
          ${f.options.map((o) => html`<option value="${o.value}" ${String(s.filters[f.key] ?? '') === String(o.value) ? 'selected' : ''}>${o.label}</option>`)}
        </select>`)}
        ${this.o.toolbar || ''}
      </div>` : ''}
      <div data-body>${loading()}</div>
    </div>`);
  }

  bind() {
    const q = this.el.querySelector('[data-q]');
    if (q) q.addEventListener('input', debounce(() => { this.state.q = q.value.trim(); this.state.page = 1; this.reload(); }, 300));
    on(this.el, 'change', '[data-filter]', (e, sel) => { this.state.filters[sel.dataset.filter] = sel.value; this.state.page = 1; this.reload(); });
    on(this.el, 'click', '[data-page]', (e, b) => { this.state.page = Number(b.dataset.page); this.reload(); this.el.scrollIntoView({ block: 'start', behavior: 'smooth' }); });
    on(this.el, 'click', 'th[data-sort]', (e, th) => {
      const k = th.dataset.sort;
      this.state.dir = this.state.sort === k && this.state.dir !== 'desc' ? 'desc' : 'asc';
      this.state.sort = k;
      this.reload();
    });
    on(this.el, 'click', '[data-retry]', () => this.reload());
    on(this.el, 'click', 'tr[data-i]', (e, tr) => {
      if (e.target.closest('button, a, input, select, label')) return;
      this.o.onRow?.(this.rows[Number(tr.dataset.i)], e);
    });
    on(this.el, 'keydown', 'tr[data-i]', (e, tr) => { if (e.key === 'Enter') this.o.onRow?.(this.rows[Number(tr.dataset.i)], e); });
  }

  params() {
    const s = this.state;
    return { q: s.q, page: s.page, size: s.size, sort: s.sort, dir: s.dir, ...s.filters };
  }

  async reload() {
    const body = this.el.querySelector('[data-body]');
    if (this.o.persist) storage(`tbl:${this.o.persist}`, { q: this.state.q, sort: this.state.sort, dir: this.state.dir, filters: this.state.filters });
    if (!this.rows.length) mount(body, loading());
    else body.style.opacity = '.55';
    try {
      const r = await this.o.fetch(this.params());
      this.rows = r.rows || [];
      this.total = r.total ?? this.rows.length;
      body.style.opacity = '';
      this.renderBody();
    } catch (e) {
      body.style.opacity = '';
      mount(body, errorState(e));
    }
  }

  renderBody() {
    const body = this.el.querySelector('[data-body]');
    const { columns, actions, onRow } = this.o;
    if (!this.rows.length) {
      const filtered = this.state.q || Object.values(this.state.filters).some(Boolean);
      mount(body, filtered ? emptyState('Nada encontrado', 'Tente outra busca ou limpe os filtros.') : emptyState(this.o.empty?.title || 'Nenhum registro ainda', this.o.empty?.text || '', this.o.empty?.action || ''));
      return;
    }
    const s = this.state;
    mount(body, html`<div class="table-wrap"><table class="table responsive">
      <thead><tr>${columns.map((c) => html`<th class="${c.sort ? 'sortable' : ''} ${c.className || ''}" ${c.sort ? raw(`data-sort="${c.key}"`) : ''} scope="col">${c.label}${s.sort === c.key ? ic(s.dir === 'desc' ? 'arrow-down' : 'arrow-up', 'sm') : ''}</th>`)}${actions ? html`<th class="actions"><span class="sr-only">Ações</span></th>` : ''}</tr></thead>
      <tbody>${this.rows.map((r, i) => html`<tr data-i="${i}" class="${onRow ? 'clickable' : ''}" ${onRow ? raw('tabindex="0"') : ''}>
        ${columns.map((c) => html`<td data-label="${c.label}" class="${c.className || ''}">${c.render ? c.render(r) : r[c.key] ?? '—'}</td>`)}
        ${actions ? html`<td class="actions">${actions(r)}</td>` : ''}
      </tr>`)}</tbody></table></div>
      ${this.total > s.size || s.page > 1 ? pager(this.total, s.page, s.size) : html`<div class="pager"><span>${this.total} registro(s)</span></div>`}`);
  }
}
