// Estado da sessão: usuário, permissões, metadados e configurações da escola.
import { api } from './api.js';
import { html, raw } from './dom.js';

export const store = {
  user: null,
  perms: {},
  isAdmin: false,
  meta: null,       // módulos, entidades, configurações
  publicInfo: null, // nome da escola, logo, tema (antes do login)
};

export function can(module, action = 'ver') {
  if (store.isAdmin) return true;
  return store.perms?.[module]?.[action] === true;
}
export function scope(module) {
  if (store.isAdmin) return 'todos';
  return store.perms?.[module]?.escopo === 'proprios' ? 'proprios' : 'todos';
}
export const settings = () => store.meta?.settings || {};
export const school = () => store.meta?.settings?.school || store.publicInfo?.school || {};
export const entityDef = (key) => store.meta?.entities?.[key];
export const isStudent = () => !!store.user?.student_id;
export const isTeacher = () => !!store.user?.teacher_id;

export function listItems(key) { return settings().lists?.[key] || []; }

/** Opções de um campo select: "list:xxx" (configurável) ou lista fixa. */
export function fieldOptions(field) {
  if (!field.options) return [];
  if (typeof field.options === 'string' && field.options.startsWith('list:')) return listItems(field.options.slice(5));
  return field.options.map((o) => (typeof o === 'object' ? o : { value: o, label: o }));
}
export function optionLabel(field, value) {
  const o = fieldOptions(field).find((x) => String(x.value) === String(value));
  return o ? o.label : value;
}
export function listLabel(key, value) {
  return listItems(key).find((x) => x.value === value)?.label ?? value ?? '—';
}
export function listBadge(key, value) {
  const item = listItems(key).find((x) => x.value === value);
  if (!value) return raw('—');
  return html`<span class="badge ${item?.color || 'gray'}">${item?.label || value}</span>`;
}

export async function loadSession() {
  const me = await api.get('/auth/me');
  store.user = me.user;
  store.perms = me.permissions || {};
  store.isAdmin = !!me.is_admin;
  if (!store.user.must_change_password) {
    store.meta = await api.get('/meta');
    applyTheme(store.meta.settings.theme);
  }
  return store.user;
}

export async function refreshMeta() {
  store.meta = await api.get('/meta');
  applyTheme(store.meta.settings.theme);
}

export function clearSession() {
  store.user = null;
  store.perms = {};
  store.isAdmin = false;
  store.meta = null;
}

export function applyTheme(t) {
  if (!t) return;
  const r = document.documentElement.style;
  const map = { primary: '--primary', primary_hover: '--primary-hover', accent: '--accent', accent_strong: '--accent-strong', turquoise: '--turquoise', brown: '--brown', ink: '--ink', rose: '--rose' };
  for (const [k, v] of Object.entries(map)) if (t[k]) r.setProperty(v, t[k]);
  const meta = document.querySelector('meta[name=theme-color]');
  if (meta && t.accent) meta.setAttribute('content', t.accent);
}

// Cache de opções para selects (professores, disciplinas...)
const optCache = new Map();
export async function options(entity, { q, ids, fresh } = {}) {
  const key = `${entity}|${q || ''}|${ids || ''}`;
  if (!fresh && optCache.has(key)) return optCache.get(key);
  const p = api.get(`/options/${entity}`, { q, ids: ids?.join?.(',') || ids });
  optCache.set(key, p);
  try { return await p; } catch (e) { optCache.delete(key); throw e; }
}
export function clearOptions(entity) {
  for (const k of [...optCache.keys()]) if (!entity || k.startsWith(`${entity}|`)) optCache.delete(k);
}
