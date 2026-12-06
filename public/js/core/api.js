// Cliente da API. Envia o cabeçalho anti-CSRF e trata sessão expirada.
export class ApiError extends Error {
  constructor(status, message, data) {
    super(message);
    this.status = status;
    this.data = data || {};
  }
}

const listeners = { unauthorized: [], mustChange: [] };
export const onApi = (event, fn) => listeners[event].push(fn);

export async function api(path, { method = 'GET', body, query } = {}) {
  let url = `/api${path}`;
  if (query) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(query)) if (v !== undefined && v !== null && v !== '') qs.set(k, v);
    const s = qs.toString();
    if (s) url += (url.includes('?') ? '&' : '?') + s;
  }
  let res;
  try {
    res = await fetch(url, {
      method,
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'sanquim' },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'Sem conexão com o servidor. Verifique a internet e tente de novo.');
  }
  let data = null;
  try { data = await res.json(); } catch { /* resposta vazia */ }
  if (!res.ok) {
    const err = new ApiError(res.status, data?.error || `Erro ${res.status}`, data);
    if (res.status === 401 && !path.startsWith('/auth/login') && !path.startsWith('/public')) listeners.unauthorized.forEach((f) => f(err));
    if (res.status === 403 && data?.code === 'must_change_password') listeners.mustChange.forEach((f) => f(err));
    throw err;
  }
  return data;
}

api.get = (p, query) => api(p, { query });
api.post = (p, body) => api(p, { method: 'POST', body: body || {} });
api.put = (p, body) => api(p, { method: 'PUT', body: body || {} });
api.del = (p) => api(p, { method: 'DELETE' });
