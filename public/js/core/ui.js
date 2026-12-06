// Componentes de interface: avisos, diálogos, estados, cabeçalhos, abas, paginação.
import { html, raw, esc, $, on } from './dom.js';
import { icon } from './icons.js';
import { fmtInt } from './format.js';

export { icon };
export const ic = (name, cls) => raw(icon(name, cls));

// ---- Avisos (toasts) ---------------------------------------------------------
export function toast(message, type = 'info', ms = 4200) {
  let box = $('.toasts');
  if (!box) { box = document.createElement('div'); box.className = 'toasts'; box.setAttribute('role', 'status'); box.setAttribute('aria-live', 'polite'); document.body.append(box); }
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  const name = { success: 'circle-check', error: 'circle-alert', warn: 'triangle-alert' }[type] || 'info';
  el.innerHTML = `${icon(name)}<div>${esc(message)}</div>`;
  box.append(el);
  setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity .3s'; setTimeout(() => el.remove(), 320); }, ms);
}
export const toastError = (e) => toast(e?.message || 'Algo deu errado.', 'error', 6000);

// ---- Diálogos ------------------------------------------------------------------
/**
 * modal({ title, body, size, actions:[{label, kind, value, icon}], onOpen(el, close) })
 * Retorna uma Promise com o `value` do botão clicado (ou null ao fechar).
 */
export function modal({ title, body, size = '', actions = [{ label: 'Fechar', kind: 'ghost', value: null }], onOpen, onAction, dismissible = true }) {
  return new Promise((resolve) => {
    const d = document.createElement('dialog');
    d.className = `modal ${size}`;
    d.innerHTML = String(html`
      <div class="modal-head"><h2>${title}</h2>${dismissible ? html`<button class="btn btn-ghost btn-icon" data-close aria-label="Fechar">${ic('x')}</button>` : ''}</div>
      <div class="modal-body">${body}</div>
      ${actions.length ? html`<div class="modal-foot">${actions.map((a, i) => html`<button class="btn btn-${a.kind || 'primary'}" data-i="${i}" ${a.disabled ? 'disabled' : ''}>${a.icon ? ic(a.icon) : ''}${a.label}</button>`)}</div>` : ''}`);
    document.body.append(d);
    let done = false;
    const close = (value = null) => {
      if (done) return;
      done = true;
      d.close();
      d.remove();
      resolve(value);
    };
    d.addEventListener('cancel', (e) => { e.preventDefault(); if (dismissible) close(null); });
    d.addEventListener('click', async (e) => {
      if (e.target.closest('[data-close]')) return close(null);
      const b = e.target.closest('.modal-foot [data-i]');
      if (!b) return;
      const a = actions[Number(b.dataset.i)];
      if (onAction) {
        b.disabled = true;
        try {
          const keep = await onAction(a.value, d, close);
          if (keep === false) { b.disabled = false; return; }
        } catch (err) { b.disabled = false; toastError(err); return; }
        b.disabled = false;
        if (!done && a.value !== undefined && a.close !== false) close(a.value);
        return;
      }
      close(a.value);
    });
    d.showModal();
    onOpen?.(d, close);
    const first = d.querySelector('.modal-body input:not([type=hidden]):not([readonly]), .modal-body select, .modal-body textarea');
    if (first) setTimeout(() => first.focus(), 30);
  });
}

export async function confirmDialog({ title = 'Confirmar', message, confirmLabel = 'Confirmar', danger = false }) {
  const v = await modal({
    title, body: html`<p>${message}</p>`,
    actions: [{ label: 'Cancelar', kind: 'ghost', value: false }, { label: confirmLabel, kind: danger ? 'danger' : 'primary', value: true }],
  });
  return v === true;
}

// ---- Estados -----------------------------------------------------------------------
export const loading = (text = 'Carregando…') => html`<div class="state">${ic('loader-circle', 'spin')}<p>${text}</p></div>`;
export const emptyState = (title, text = '', action = '') => html`<div class="state">${ic('sparkles')}<h3>${title}</h3>${text ? html`<p>${text}</p>` : ''}${action}</div>`;
export function errorState(err, retry = true) {
  const forbidden = err?.status === 403;
  return html`<div class="state">${ic(forbidden ? 'lock' : 'circle-alert')}
    <h3>${forbidden ? 'Acesso negado' : 'Não foi possível carregar'}</h3>
    <p>${err?.message || 'Erro inesperado.'}</p>
    ${retry && !forbidden ? html`<button class="btn btn-secondary btn-sm mt-1" data-retry>${ic('refresh-cw')}Tentar de novo</button>` : ''}</div>`;
}
export function skeleton(lines = 5) {
  return html`<div class="card"><div class="stack">${Array.from({ length: lines }, (_, i) => html`<div class="skeleton" style="width:${90 - i * 9}%"></div>`)}</div></div>`;
}

// ---- Cabeçalho de página -------------------------------------------------------------
export function pageHeader({ title, subtitle, crumbs = [], actions = '' }) {
  return html`<div class="page-head">
    <div class="grow">
      ${crumbs.length ? html`<nav class="crumbs" aria-label="Trilha">${crumbs.map((c, i) => html`${i ? ic('chevron-right') : ''}${c.href ? html`<a href="#${c.href}">${c.label}</a>` : html`<span>${c.label}</span>`}`)}</nav>` : ''}
      <h1>${title}</h1>
      ${subtitle ? html`<p>${subtitle}</p>` : ''}
    </div>
    ${actions ? html`<div class="row">${actions}</div>` : ''}
  </div>`;
}

export const badge = (text, tone = 'gray', dot = false) => html`<span class="badge ${tone}${dot ? ' dot' : ''}">${text}</span>`;

export function kpi({ label, value, sub, iconName, tone = '', href }) {
  const inner = html`<div class="kpi"><div class="grow"><div class="lbl">${label}</div><div class="val">${value}</div>${sub ? html`<div class="sub">${sub}</div>` : ''}</div>
    ${iconName ? html`<div class="ico ${tone}">${ic(iconName, 'lg')}</div>` : ''}</div>`;
  return href ? html`<a class="card" href="#${href}">${inner}</a>` : html`<div class="card">${inner}</div>`;
}

export function tabsHtml(items, active) {
  return html`<div class="tabs" role="tablist">${items.map((t) => html`<button role="tab" class="${t.key === active ? 'active' : ''}" data-tab="${t.key}" aria-selected="${t.key === active}">${t.icon ? ic(t.icon, 'sm') : ''}${t.label}${t.count !== undefined ? html` <span class="count">${t.count}</span>` : ''}</button>`)}</div>`;
}

export function pager(total, page, size) {
  const pages = Math.max(1, Math.ceil(total / size));
  const from = total ? (page - 1) * size + 1 : 0;
  const to = Math.min(total, page * size);
  return html`<div class="pager"><span>${fmtInt(from)}–${fmtInt(to)} de ${fmtInt(total)}</span>
    <div class="row"><button class="btn btn-ghost btn-sm" data-page="${page - 1}" ${page <= 1 ? 'disabled' : ''}>${ic('chevron-left')}Anterior</button>
    <span>Página ${page} de ${pages}</span>
    <button class="btn btn-ghost btn-sm" data-page="${page + 1}" ${page >= pages ? 'disabled' : ''}>Próxima${ic('chevron-right')}</button></div></div>`;
}

export function bars(items, { max, valueLabel = (v) => fmtInt(v), color } = {}) {
  const m = max ?? Math.max(1, ...items.map((i) => i.value));
  return html`<div class="bars">${items.map((i) => html`<div class="bar-row"><div class="lbl"><b>${i.label}</b><span>${valueLabel(i.value, i)}</span></div>
    <div class="bar-track"><div class="bar-fill" style="width:${Math.max(2, (i.value / m) * 100)}%;${i.color || color ? `background:${esc(i.color || color)}` : ''}"></div></div></div>`)}</div>`;
}

export function downloadFile(name, content, mime = 'text/plain;charset=utf-8') {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mime });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}

export function toCSV(rows, columns) {
  const q = (v) => { const s = v === null || v === undefined ? '' : String(v); return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const head = columns.map((c) => q(c.label)).join(';');
  const body = rows.map((r) => columns.map((c) => q(c.value ? c.value(r) : r[c.key])).join(';')).join('\n');
  return `﻿${head}\n${body}`;
}

export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); toast('Copiado.', 'success'); } catch { prompt('Copie o texto:', text); }
}

/** Liga um callback a [data-retry] dentro do elemento. */
export function onRetry(el, fn) { on(el, 'click', '[data-retry]', () => fn()); }
