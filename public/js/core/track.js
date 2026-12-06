// Métricas de uso para a avaliação de usabilidade (telas mais usadas e erros).
// Não guarda dados pessoais: só a rota (sem números de id) e mensagens de erro.
import { api } from './api.js';
import { store } from './store.js';

const queue = [];
let timer = null;

function flush() {
  timer = null;
  if (!queue.length || !store.user || store.user.must_change_password) { queue.length = 0; return; }
  const events = queue.splice(0, 30);
  api.post('/events', { events }).catch(() => {});
}

function push(e) {
  queue.push(e);
  if (!timer) timer = setTimeout(flush, 4000);
}

export function trackView(path) {
  push({ kind: 'view', route: path.replace(/\/\d+/g, '/:id') });
}

export function trackError(detail) {
  push({ kind: 'error', route: location.hash.replace(/^#/, '').replace(/\/\d+/g, '/:id'), detail: String(detail).slice(0, 400) });
}

window.addEventListener('error', (e) => trackError(`${e.message} @ ${e.filename?.split('/').pop()}:${e.lineno}`));
window.addEventListener('unhandledrejection', (e) => {
  const m = e.reason?.message || String(e.reason);
  if (e.reason?.status && e.reason.status < 500) return;
  trackError(m);
});
window.addEventListener('pagehide', flush);
