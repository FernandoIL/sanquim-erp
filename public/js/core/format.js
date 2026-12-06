// Formatação pt-BR e renderização segura de markdown simples.
import { esc, raw } from './dom.js';

export function fmtDate(v) {
  if (!v) return '—';
  const s = String(v);
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m && s.length <= 10) return `${m[3]}/${m[2]}/${m[1]}`;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? s : d.toLocaleDateString('pt-BR');
}
export function fmtDateTime(v) {
  if (!v) return '—';
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? String(v) : d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
}
export function fmtNum(v, digits = 1) {
  if (v === null || v === undefined || v === '' || Number.isNaN(Number(v))) return '—';
  return Number(v).toLocaleString('pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}
export const fmtGrade = (v) => fmtNum(v, 1);
export const fmtPct = (v) => (v === null || v === undefined ? '—' : `${fmtNum(v, 1)}%`);
export const fmtInt = (v) => (v === null || v === undefined ? '—' : Number(v).toLocaleString('pt-BR'));
export function fmtMoney(v) {
  if (v === null || v === undefined || v === '') return '—';
  return Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}
export function fmtCPF(v) {
  const d = String(v || '').replace(/\D/g, '');
  return d.length === 11 ? `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}` : v || '—';
}
export function fmtCEP(v) {
  const d = String(v || '').replace(/\D/g, '');
  return d.length === 8 ? `${d.slice(0, 5)}-${d.slice(5)}` : v || '—';
}
export function age(birth) {
  if (!birth) return null;
  const b = new Date(`${birth}T12:00:00`);
  const n = new Date();
  let a = n.getFullYear() - b.getFullYear();
  if (n.getMonth() < b.getMonth() || (n.getMonth() === b.getMonth() && n.getDate() < b.getDate())) a--;
  return a;
}
export function initials(name) {
  const p = String(name || '?').trim().split(/\s+/).filter((w) => /^\p{L}/u.test(w));
  if (!p.length) return '?';
  return ((p[0]?.[0] || '') + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase();
}
export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
export function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
}
export function plural(n, one, many) { return `${fmtInt(n)} ${Number(n) === 1 ? one : many}`; }

/** Markdown simples e seguro: títulos, listas, negrito, itálico e parágrafos. */
export function md(text) {
  if (!text) return raw('<p class="muted">—</p>');
  const lines = esc(text).split(/\r?\n/);
  let out = '', list = null;
  const inline = (s) => s.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*])\*(?!\s)(.+?)\*/g, '$1<em>$2</em>');
  const close = () => { if (list) { out += `</${list}>`; list = null; } };
  for (const line of lines) {
    const t = line.trim();
    let m;
    if (!t) { close(); continue; }
    if ((m = /^(#{1,3})\s+(.*)$/.exec(t))) { close(); out += `<h4>${inline(m[2])}</h4>`; continue; }
    if ((m = /^[-*•]\s+(.*)$/.exec(t))) { if (list !== 'ul') { close(); out += '<ul>'; list = 'ul'; } out += `<li>${inline(m[1])}</li>`; continue; }
    if ((m = /^\d+[.)]\s+(.*)$/.exec(t))) { if (list !== 'ol') { close(); out += '<ol>'; list = 'ol'; } out += `<li>${inline(m[1])}</li>`; continue; }
    close();
    out += `<p>${inline(t)}</p>`;
  }
  close();
  return raw(`<div class="md">${out}</div>`);
}

/** Texto puro a partir de markdown (para PDF). */
export function mdPlain(text) {
  return String(text || '').split(/\r?\n/).map((l) => l.replace(/^#{1,3}\s+/, '').replace(/^[-*•]\s+/, '• ').replace(/\*\*(.+?)\*\*/g, '$1')).join('\n').trim();
}
