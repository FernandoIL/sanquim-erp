// Catálogo de módulos e ações. Para criar um módulo novo, adicione aqui:
// ele aparece automaticamente na matriz de "Perfis e permissões".

export const ACTIONS = [
  { key: 'ver', label: 'Ver' },
  { key: 'criar', label: 'Criar' },
  { key: 'editar', label: 'Editar' },
  { key: 'excluir', label: 'Excluir' },
  { key: 'exportar', label: 'Exportar / PDF' },
];

// scoped = aceita escopo "próprios" (professor vê só as turmas dele, aluno só os próprios dados)
export const MODULES = [
  { key: 'dashboard', label: 'Painel', group: 'Visão geral', actions: ['ver'] },
  { key: 'alunos', label: 'Alunos', group: 'Acadêmico', scoped: true },
  { key: 'professores', label: 'Professores e voluntários', group: 'Acadêmico' },
  { key: 'turmas', label: 'Turmas', group: 'Acadêmico', scoped: true },
  { key: 'matriculas', label: 'Matrículas e material didático', group: 'Acadêmico' },
  { key: 'notas', label: 'Notas e avaliações', group: 'Acadêmico', scoped: true },
  { key: 'frequencia', label: 'Frequência e diário', group: 'Acadêmico', scoped: true },
  { key: 'tutoria', label: 'Tutoria e família', group: 'Acadêmico', scoped: true },
  { key: 'boletim', label: 'Boletim', group: 'Consultas', scoped: true, actions: ['ver', 'exportar'] },
  { key: 'historico', label: 'Histórico escolar', group: 'Consultas', scoped: true, actions: ['ver', 'exportar'] },
  { key: 'relatorios', label: 'Relatórios', group: 'Consultas', scoped: true, actions: ['ver', 'exportar'] },
  { key: 'cursos', label: 'Cursos e matriz curricular', group: 'Estrutura' },
  { key: 'disciplinas', label: 'Disciplinas e ementas', group: 'Estrutura' },
  { key: 'anos_letivos', label: 'Anos letivos', group: 'Estrutura' },
  { key: 'usuarios', label: 'Usuários', group: 'Administração' },
  { key: 'perfis', label: 'Perfis e permissões', group: 'Administração' },
  { key: 'auditoria', label: 'Auditoria (logs)', group: 'Administração', actions: ['ver', 'exportar'] },
  { key: 'usabilidade', label: 'Usabilidade (SUS e testes)', group: 'Administração' },
  { key: 'configuracoes', label: 'Configurações', group: 'Administração', actions: ['ver', 'editar'] },
];

export const MODULE_KEYS = new Set(MODULES.map((m) => m.key));

export function moduleActions(mod) {
  return mod.actions || ACTIONS.map((a) => a.key);
}

/** Permissão completa (usada pelo perfil Administrador). */
export function fullPermissions() {
  const out = {};
  for (const m of MODULES) {
    out[m.key] = { escopo: 'todos' };
    for (const a of moduleActions(m)) out[m.key][a] = true;
  }
  return out;
}

/** Normaliza um objeto de permissões vindo do front: só módulos/ações conhecidos. */
export function sanitizePermissions(input) {
  const out = {};
  if (!input || typeof input !== 'object') return out;
  for (const m of MODULES) {
    const src = input[m.key];
    if (!src || typeof src !== 'object') continue;
    const row = {};
    for (const a of moduleActions(m)) if (src[a] === true) row[a] = true;
    if (Object.keys(row).length === 0) continue;
    row.escopo = m.scoped && src.escopo === 'proprios' ? 'proprios' : 'todos';
    out[m.key] = row;
  }
  return out;
}

/**
 * Representa as permissões efetivas do usuário logado.
 * Classe usada por todas as rotas da API.
 */
export class PermissionSet {
  constructor(user) {
    this.user = user;
    this.isAdmin = !!user?.role_is_system;
    this.perms = this.isAdmin ? fullPermissions() : sanitizePermissions(user?.permissions || {});
  }

  can(module, action = 'ver') {
    if (this.isAdmin) return true;
    return this.perms[module]?.[action] === true;
  }

  /** 'todos' | 'proprios' | null (sem acesso) */
  scope(module, action = 'ver') {
    if (!this.can(module, action)) return null;
    if (this.isAdmin) return 'todos';
    return this.perms[module]?.escopo === 'proprios' ? 'proprios' : 'todos';
  }

  toJSON() {
    return this.perms;
  }
}
