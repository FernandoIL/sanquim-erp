// Validação de campos dos cadastros genéricos.
import { badRequest } from './http.mjs';

export const onlyDigits = (v) => String(v ?? '').replace(/\D/g, '');

export function isValidCPF(value) {
  const cpf = onlyDigits(value);
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;
  const calc = (len) => {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += Number(cpf[i]) * (len + 1 - i);
    const r = (sum * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return calc(9) === Number(cpf[9]) && calc(10) === Number(cpf[10]);
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Lista de valores permitidos de um campo select/multiselect. */
export function optionValues(field, settings) {
  if (!field.options) return null;
  if (typeof field.options === 'string' && field.options.startsWith('list:')) {
    return (settings.lists?.[field.options.slice(5)] || []).map((o) => o.value);
  }
  if (Array.isArray(field.options)) return field.options.map((o) => (typeof o === 'object' ? o.value : o));
  return null;
}

/**
 * Converte e valida um valor conforme o tipo do campo.
 * Retorna o valor pronto para o banco (ou lança 400).
 */
export function coerce(field, raw, settings) {
  const label = field.label || field.name;
  const empty = raw === undefined || raw === null || (typeof raw === 'string' && raw.trim() === '');
  const isArrayType = ['multiselect', 'tags', 'multiref'].includes(field.type);

  if (empty && !isArrayType && field.type !== 'boolean') {
    if (field.required) throw badRequest(`O campo "${label}" é obrigatório.`, { field: field.name });
    return null;
  }

  switch (field.type) {
    case 'boolean':
      return raw === true || raw === 'true' || raw === 1 || raw === '1' || raw === 'on';
    case 'number': case 'integer': case 'money': {
      const n = typeof raw === 'number' ? raw : Number(String(raw).replace(',', '.'));
      if (!Number.isFinite(n)) throw badRequest(`"${label}" deve ser um número.`, { field: field.name });
      if (field.type === 'integer' && !Number.isInteger(n)) throw badRequest(`"${label}" deve ser um número inteiro.`, { field: field.name });
      if (field.min !== undefined && n < field.min) throw badRequest(`"${label}" deve ser no mínimo ${field.min}.`, { field: field.name });
      if (field.max !== undefined && n > field.max) throw badRequest(`"${label}" deve ser no máximo ${field.max}.`, { field: field.name });
      return n;
    }
    case 'date': {
      const s = String(raw).slice(0, 10);
      if (!DATE.test(s) || Number.isNaN(Date.parse(s))) throw badRequest(`"${label}" deve ser uma data válida.`, { field: field.name });
      return s;
    }
    case 'email': {
      const s = String(raw).trim().toLowerCase();
      if (!EMAIL.test(s)) throw badRequest(`"${label}" não é um e-mail válido.`, { field: field.name });
      return s;
    }
    case 'cpf': {
      const d = onlyDigits(raw);
      if (!isValidCPF(d)) throw badRequest(`"${label}" não é um CPF válido.`, { field: field.name });
      return d;
    }
    case 'cep': {
      const d = onlyDigits(raw);
      if (d.length !== 8) throw badRequest(`"${label}" deve ter 8 dígitos.`, { field: field.name });
      return d;
    }
    case 'uf': {
      const s = String(raw).trim().toUpperCase();
      if (!/^[A-Z]{2}$/.test(s)) throw badRequest(`"${label}" deve ser a sigla do estado (ex.: SP).`, { field: field.name });
      return s;
    }
    case 'color': {
      const s = String(raw).trim();
      if (!/^#[0-9a-fA-F]{6}$/.test(s)) throw badRequest(`"${label}" deve ser uma cor no formato #RRGGBB.`, { field: field.name });
      return s;
    }
    case 'ref': {
      const n = Number(raw);
      if (!Number.isInteger(n) || n <= 0) throw badRequest(`Selecione um valor válido para "${label}".`, { field: field.name });
      return n;
    }
    case 'select': {
      const s = String(raw);
      const allowed = optionValues(field, settings);
      if (allowed && !allowed.includes(s)) throw badRequest(`Valor inválido para "${label}".`, { field: field.name });
      return s;
    }
    case 'multiselect': case 'tags': case 'multiref': {
      let arr = raw;
      if (empty) arr = [];
      if (typeof arr === 'string') arr = arr.split(',').map((s) => s.trim()).filter(Boolean);
      if (!Array.isArray(arr)) throw badRequest(`"${label}" deve ser uma lista.`, { field: field.name });
      if (field.type === 'multiref') {
        arr = [...new Set(arr.map(Number).filter((n) => Number.isInteger(n) && n > 0))];
      } else {
        arr = [...new Set(arr.map((s) => String(s).trim()).filter(Boolean))].slice(0, 100);
        const allowed = field.type === 'multiselect' ? optionValues(field, settings) : null;
        if (allowed) for (const v of arr) if (!allowed.includes(v)) throw badRequest(`Valor inválido em "${label}": ${v}.`, { field: field.name });
      }
      if (field.required && arr.length === 0) throw badRequest(`O campo "${label}" é obrigatório.`, { field: field.name });
      return JSON.stringify(arr);
    }
    case 'json': case 'terms': case 'grading':
      return typeof raw === 'string' ? raw : JSON.stringify(raw);
    default: {
      const s = String(raw).trim();
      const max = field.maxLength || (['textarea', 'markdown'].includes(field.type) ? 20000 : 300);
      if (s.length > max) throw badRequest(`"${label}" deve ter no máximo ${max} caracteres.`, { field: field.name });
      return s;
    }
  }
}

/** Valida os campos personalizados (guardados em `extra`). */
export function coerceExtra(defs = [], raw = {}, settings) {
  const out = {};
  for (const def of defs) {
    if (!raw || !(def.name in raw)) continue;
    const field = { ...def, options: Array.isArray(def.options) ? def.options : undefined };
    const v = coerce(field, raw[def.name], settings);
    out[def.name] = field.type === 'multiselect' && typeof v === 'string' ? JSON.parse(v) : v;
  }
  return out;
}
