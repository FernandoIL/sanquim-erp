// Roteador por hash (#/alunos/12). Funciona em qualquer hospedagem estática.
const routes = [];
let guard = null;
let currentCleanup = null;
let lastHash = location.hash;
let renderFn = null;

export function route(pattern, load, opts = {}) {
  const keys = [];
  const re = new RegExp(`^${pattern.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; })}/?$`);
  routes.push({ pattern, re, keys, load, ...opts });
}

export function parseHash() {
  const h = location.hash.replace(/^#/, '') || '/';
  const [path, qs] = h.split('?');
  return { path: path || '/', query: Object.fromEntries(new URLSearchParams(qs || '')) };
}

export function match(path) {
  for (const r of routes) {
    const m = r.re.exec(path);
    if (m) {
      const params = {};
      r.keys.forEach((k, i) => { params[k] = decodeURIComponent(m[i + 1]); });
      return { route: r, params };
    }
  }
  return null;
}

export function go(path, { replace = false } = {}) {
  const target = `#${path}`;
  if (replace) history.replaceState(null, '', target);
  if (location.hash === target) { render(); return; }
  if (replace) { lastHash = target; render(); return; }
  location.hash = target;
}

/** Bloqueia a navegação quando há alterações não salvas. */
export function setGuard(fn) { guard = fn; }

export function setCleanup(fn) { currentCleanup = fn; }

export function onRender(fn) { renderFn = fn; }

export async function render() {
  if (guard && guard()) {
    if (!confirm('Há alterações não salvas. Sair mesmo assim?')) {
      history.replaceState(null, '', lastHash || '#/');
      return;
    }
  }
  guard = null;
  if (typeof currentCleanup === 'function') { try { currentCleanup(); } catch { /* ignora */ } }
  currentCleanup = null;
  lastHash = location.hash;
  const { path, query } = parseHash();
  const m = match(path);
  if (renderFn) await renderFn(m, path, query);
}

export function start() {
  window.addEventListener('hashchange', render);
  window.addEventListener('beforeunload', (e) => { if (guard && guard()) { e.preventDefault(); e.returnValue = ''; } });
  render();
}
