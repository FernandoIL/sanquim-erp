// Helpers de DOM. `html` escapa tudo por padrão (proteção contra XSS);
// use raw() só para HTML que o próprio sistema gerou.
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

export class Safe {
  constructor(s) { this.s = s; }
  toString() { return this.s; }
}
export const raw = (s) => new Safe(String(s ?? ''));

function piece(v) {
  if (v === null || v === undefined || v === false) return '';
  if (v instanceof Safe) return v.s;
  if (Array.isArray(v)) return v.map(piece).join('');
  return esc(v);
}

export function html(strings, ...values) {
  let out = strings[0];
  for (let i = 0; i < values.length; i++) out += piece(values[i]) + strings[i + 1];
  return new Safe(out);
}

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function mount(el, content) {
  el.innerHTML = String(content);
  return el;
}

/** Delegação de eventos: on(root, 'click', '[data-act=save]', (e, el) => ...) */
export function on(root, event, selector, handler) {
  const fn = (e) => {
    const t = e.target.closest(selector);
    if (t && root.contains(t)) handler(e, t);
  };
  root.addEventListener(event, fn);
  return () => root.removeEventListener(event, fn);
}

export function debounce(fn, ms = 300) {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}

export function storage(key, value) {
  try {
    if (value === undefined) return JSON.parse(sessionStorage.getItem(`sq:${key}`) || 'null');
    sessionStorage.setItem(`sq:${key}`, JSON.stringify(value));
  } catch { /* armazenamento indisponível */ }
  return null;
}

/** Troca o elemento por um clone vazio (remove todos os listeners antigos). */
export function freshEl(el) {
  const n = el.cloneNode(false);
  el.replaceWith(n);
  return n;
}
