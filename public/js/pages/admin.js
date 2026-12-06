// Administração: usuários, perfis e permissões por módulo, auditoria.
import { html, mount, on, esc } from '../core/dom.js';
import { api } from '../core/api.js';
import { go, setGuard } from '../core/router.js';
import { store, can, options, clearOptions } from '../core/store.js';
import { ic, toast, toastError, modal, confirmDialog, pageHeader, badge, emptyState, copyText, downloadFile, toCSV } from '../core/ui.js';
import { DataTable } from '../core/table.js';
import { fieldHtml, bindForm } from '../core/form.js';
import { fmtDateTime, fmtCPF } from '../core/format.js';

const HOME = { staff: 'Equipe (secretaria, coordenação)', teacher: 'Professor(a)', student: 'Aluno ou responsável' };

// ===========================================================================
export async function usersPage(view) {
  const roles = await api.get('/roles');
  mount(view, html`
    ${pageHeader({
      title: 'Usuários', subtitle: 'Quem acessa o sistema e com qual perfil. Professores e alunos precisam estar vinculados ao cadastro para verem só os próprios dados.',
      actions: can('usuarios', 'criar') ? html`<button class="btn btn-secondary" data-bulk>${ic('users')}Criar acessos em lote</button><button class="btn btn-primary" data-new>${ic('user-plus')}Novo usuário</button>` : '',
    })}<div data-t></div>`);
  const table = new DataTable(view.querySelector('[data-t]'), {
    persist: 'users', search: 'Buscar por nome ou e-mail…',
    filters: [{ key: 'role_id', label: 'Perfil', options: roles.map((r) => ({ value: r.id, label: r.name })) }, { key: 'active', label: 'Situação', options: [{ value: 'true', label: 'Ativos' }, { value: 'false', label: 'Inativos' }] }],
    columns: [
      { key: 'name', label: 'Nome', sort: true, render: (u) => html`<span class="strong">${u.name}</span>${u.id === store.user.id ? html` <span class="badge gray">você</span>` : ''}` },
      { key: 'email', label: 'E-mail' },
      { key: 'role_name', label: 'Perfil', render: (u) => badge(u.role_name, u.is_system ? 'yellow' : 'teal') },
      { key: 'link', label: 'Vínculo', render: (u) => (u.teacher_name ? html`${ic('graduation-cap', 'sm')} ${u.teacher_name}` : u.student_name ? html`${ic('user-round', 'sm')} ${u.student_name}` : '—') },
      { key: 'active', label: 'Situação', render: (u) => (!u.active ? badge('Inativo', 'gray') : u.locked_until && new Date(u.locked_until) > new Date() ? badge('Bloqueado', 'red') : u.must_change_password ? badge('Senha temporária', 'yellow') : badge('Ativo', 'green')) },
      { key: 'last_login_at', label: 'Último acesso', render: (u) => fmtDateTime(u.last_login_at) },
    ],
    fetch: (p) => api.get('/users', p),
    onRow: (u) => can('usuarios', 'editar') && userModal(roles, u).then((ok) => ok && table.reload()),
    actions: (u) => html`${can('usuarios', 'editar') ? html`<button class="btn btn-ghost btn-sm" data-reset="${u.id}" title="Gerar nova senha ou link">${ic('key-round', 'sm')}Acesso</button>` : ''}
      ${can('usuarios', 'excluir') && u.id !== store.user.id ? html`<button class="btn btn-ghost btn-icon btn-sm" data-del="${u.id}" aria-label="Excluir usuário">${ic('trash-2', 'sm')}</button>` : ''}`,
  });
  on(view, 'click', '[data-new]', () => userModal(roles).then((ok) => ok && table.reload()));
  on(view, 'click', '[data-bulk]', () => bulkModal(roles).then((ok) => ok && table.reload()));
  on(view, 'click', '[data-reset]', async (e, b) => {
    const u = table.rows.find((x) => x.id === Number(b.dataset.reset));
    const mode = await modal({
      title: `Redefinir acesso de ${u.name}`,
      body: html`<p>Escolha como entregar o novo acesso. Isso também desbloqueia a conta.</p><div class="stack">
        <div class="alert info">${ic('key-round')}<div><b>Senha temporária:</b> você vê a senha agora e entrega à pessoa. No primeiro acesso ela cria a própria senha.</div></div>
        <div class="alert info">${ic('link')}<div><b>Link de redefinição:</b> válido por 48 horas. Envie por WhatsApp ou e-mail.</div></div></div>`,
      actions: [{ label: 'Cancelar', kind: 'ghost', value: null }, { label: 'Gerar link', kind: 'secondary', value: 'link', icon: 'link' }, { label: 'Senha temporária', value: 'temp', icon: 'key-round' }],
    });
    if (!mode) return;
    try {
      const r = await api.post(`/users/${u.id}/reset-access`, { mode });
      const secret = r.temp_password || r.link;
      await modal({
        title: mode === 'temp' ? 'Senha temporária gerada' : 'Link de redefinição gerado',
        body: html`<p>Entregue a ${u.name.split(' ')[0]} com segurança. ${mode === 'temp' ? 'Ela não será mostrada de novo.' : 'O link expira em 48 horas.'}</p>
          <div class="row mt-2"><input class="input grow" readonly value="${secret}" style="font-family:monospace"><button class="btn btn-secondary" data-copy>${ic('copy')}Copiar</button></div>
          ${mode === 'temp' ? html`<p class="small muted mt-2">Login: <b>${u.email}</b></p>` : ''}`,
        actions: [{ label: 'Pronto', value: true }],
        onOpen: (d) => d.querySelector('[data-copy]').addEventListener('click', () => copyText(secret)),
      });
      table.reload();
    } catch (err) { toastError(err); }
  });
  on(view, 'click', '[data-del]', async (e, b) => {
    const u = table.rows.find((x) => x.id === Number(b.dataset.del));
    if (!(await confirmDialog({ title: 'Excluir usuário?', message: `${u.name} perde o acesso. O histórico de ações dele continua na auditoria. Para só suspender, prefira desativar.`, confirmLabel: 'Excluir', danger: true }))) return;
    try { await api.del(`/users/${u.id}`); toast('Usuário excluído.', 'success'); table.reload(); } catch (err) { toastError(err); }
  });
}

async function userModal(roles, u = null) {
  let created = null;
  const roleOpts = roles.filter((r) => !r.is_system || store.isAdmin).map((r) => ({ value: r.id, label: r.name }));
  const ok = await modal({
    title: u ? `Editar usuário` : 'Novo usuário', size: 'lg',
    body: html`<form class="form-grid" novalidate>
      ${fieldHtml({ name: 'name', label: 'Nome completo', type: 'text', required: true, col: 2 }, u?.name)}
      ${fieldHtml({ name: 'role_id', label: 'Perfil', type: 'select', required: true, options: roleOpts }, u?.role_id ?? roles.find((r) => r.name === 'Professor')?.id)}
      ${fieldHtml({ name: 'email', label: 'E-mail (login)', type: 'email', required: true, col: 2 }, u?.email)}
      ${fieldHtml({ name: 'cpf', label: 'CPF (também serve de login)', type: 'cpf' }, u?.cpf)}
      ${fieldHtml({ name: 'teacher_id', label: 'Vincular a professor(a)', type: 'ref', ref: 'teachers', help: 'Obrigatório para o perfil Professor ver as próprias turmas.' }, u?.teacher_id)}
      ${fieldHtml({ name: 'student_id', label: 'Vincular a aluno', type: 'ref', ref: 'students', help: 'Para alunos e responsáveis.', col: 2 }, u?.student_id)}
      ${u ? fieldHtml({ name: 'active', label: 'Usuário ativo', type: 'boolean' }, u.active) : fieldHtml({ name: 'password', label: 'Senha inicial (opcional)', type: 'text', help: 'Deixe em branco para gerar uma senha temporária.', col: 2 }, '')}
    </form>`,
    actions: [{ label: 'Cancelar', kind: 'ghost', value: null }, { label: 'Salvar', value: 'save', icon: 'save' }],
    onOpen: (d) => bindForm(d),
    onAction: async (v, d) => {
      if (v !== 'save') return true;
      const f = d.querySelector('form');
      const val = (n) => f.querySelector(`[name="${n}"]`)?.value;
      const body = { name: val('name'), email: val('email'), cpf: val('cpf'), role_id: val('role_id'), teacher_id: val('teacher_id') || null, student_id: val('student_id') || null };
      if (u) body.active = f.querySelector('[name=active]').checked;
      else if (val('password')) body.password = val('password');
      if (u) await api.put(`/users/${u.id}`, body);
      else created = await api.post('/users', body);
      toast('Usuário salvo.', 'success');
      return true;
    },
  });
  if (created?.temp_password) {
    await modal({
      title: 'Usuário criado', body: html`<p>Senha temporária (aparece só agora). No primeiro acesso, a pessoa cria a própria senha.</p>
        <div class="row mt-2"><input class="input grow" readonly value="${created.temp_password}" style="font-family:monospace"><button class="btn btn-secondary" data-copy>${ic('copy')}Copiar</button></div>`,
      actions: [{ label: 'Pronto', value: true }],
      onOpen: (d) => d.querySelector('[data-copy]').addEventListener('click', () => copyText(created.temp_password)),
    });
  }
  return !!ok;
}

async function bulkModal(roles) {
  let result = null;
  await modal({
    title: 'Criar acessos em lote',
    body: html`<p>Cria um usuário para cada professor ou aluno que ainda não tem acesso e tem e-mail cadastrado (no aluno, usa o e-mail dele ou do responsável). Cada um recebe uma senha temporária.</p>
      <div class="grid grid-2 mt-2"><div class="field"><label for="b_type">Para</label><select class="select" id="b_type"><option value="teachers">Professores</option><option value="students">Alunos</option></select></div>
      <div class="field"><label for="b_role">Com o perfil</label><select class="select" id="b_role">${roles.filter((r) => !r.is_system).map((r) => html`<option value="${r.id}" ${r.name === 'Professor' ? 'selected' : ''}>${r.name}</option>`)}</select></div></div>`,
    actions: [{ label: 'Cancelar', kind: 'ghost', value: null }, { label: 'Criar acessos', value: 'ok', icon: 'users' }],
    onOpen: (d) => d.querySelector('#b_type').addEventListener('change', (e) => { const want = e.target.value === 'students' ? 'Aluno' : 'Professor'; const r = roles.find((x) => x.name === want); if (r) d.querySelector('#b_role').value = r.id; }),
    onAction: async (v, d) => {
      if (v !== 'ok') return true;
      result = await api.post('/users/bulk', { type: d.querySelector('#b_type').value, role_id: d.querySelector('#b_role').value });
      return true;
    },
  });
  if (!result) return false;
  const csv = () => downloadFile('acessos-criados.csv', toCSV(result.created, [{ key: 'name', label: 'Nome' }, { key: 'email', label: 'Login (e-mail)' }, { key: 'temp_password', label: 'Senha temporária' }]), 'text/csv;charset=utf-8');
  await modal({
    title: `${result.created.length} acesso(s) criado(s)`, size: 'lg',
    body: html`${result.created.length ? html`<div class="alert warn mb-2">${ic('triangle-alert')}<div>As senhas temporárias aparecem só agora. Baixe a planilha e entregue a cada pessoa com cuidado.</div></div>
      <div class="table-wrap" style="max-height:300px;overflow:auto"><table class="table compact"><thead><tr><th>Nome</th><th>Login</th><th>Senha temporária</th></tr></thead><tbody>
      ${result.created.map((c) => html`<tr><td>${c.name}</td><td>${c.email}</td><td><code>${c.temp_password}</code></td></tr>`)}</tbody></table></div>` : html`<p>Nenhum acesso novo foi criado.</p>`}
      ${result.skipped.length ? html`<h3 class="mt-3 mb-1">Não criados (${result.skipped.length})</h3><ul class="small">${result.skipped.slice(0, 50).map((x) => html`<li>${x.name}: ${x.reason}</li>`)}</ul>` : ''}`,
    actions: [...(result.created.length ? [{ label: 'Baixar planilha (CSV)', kind: 'secondary', value: 'csv', icon: 'download', close: false }] : []), { label: 'Fechar', value: true }],
    onAction: async (v) => { if (v === 'csv') { csv(); return false; } return true; },
  });
  return result.created.length > 0;
}

// ===========================================================================
export async function rolesPage(view) {
  const roles = await api.get('/roles');
  mount(view, html`
    ${pageHeader({ title: 'Perfis e permissões', subtitle: 'Cada perfil define o que pode ser visto e feito em cada módulo. Use o escopo "Só os próprios" para professores (suas turmas) e alunos (seus dados).',
      actions: can('perfis', 'criar') ? html`<a class="btn btn-primary" href="#/perfis/novo">${ic('plus')}Novo perfil</a>` : '' })}
    <div class="grid grid-3">${roles.map((r) => html`<a class="card" href="#/perfis/${r.id}" style="color:inherit">
      <div class="row between"><h3>${r.name}</h3>${r.is_system ? badge('Protegido', 'yellow') : ''}</div>
      <p class="small muted mt-1">${r.description || '—'}</p>
      <div class="row mt-2"><span class="badge gray">${r.users} usuário(s)</span><span class="badge teal">${HOME[r.home]}</span><span class="badge gray">${r.is_system ? 'Todos os módulos' : `${Object.keys(r.permissions || {}).length} módulo(s)`}</span></div></a>`)}</div>`);
}

export async function roleEditPage(view, { params }) {
  const isNew = params.id === 'novo';
  const [catalog, roles] = await Promise.all([api.get('/meta').then((m) => m.modules), api.get('/roles')]);
  const role = isNew ? { name: '', description: '', home: 'staff', permissions: {} } : roles.find((r) => r.id === Number(params.id));
  if (!role) throw Object.assign(new Error('Perfil não encontrado.'), { status: 404 });
  const ro = role.is_system || !can('perfis', isNew ? 'criar' : 'editar');
  const perms = JSON.parse(JSON.stringify(role.permissions || {}));
  const ACTS = [['ver', 'Ver'], ['criar', 'Criar'], ['editar', 'Editar'], ['excluir', 'Excluir'], ['exportar', 'Exportar']];
  let dirty = false;
  setGuard(() => dirty);
  const groups = [...new Set(catalog.map((m) => m.group))];
  mount(view, html`
    ${pageHeader({ title: isNew ? 'Novo perfil' : role.name, crumbs: [{ label: 'Perfis', href: '/perfis' }, { label: isNew ? 'Novo' : role.name }],
      actions: html`${!isNew && !role.is_system && can('perfis', 'criar') ? html`<button class="btn btn-secondary" data-dup>${ic('copy')}Duplicar</button>` : ''}
        ${!isNew && !role.is_system && can('perfis', 'excluir') ? html`<button class="btn btn-ghost" data-del>${ic('trash-2')}Excluir</button>` : ''}
        ${!ro ? html`<button class="btn btn-primary" data-save>${ic('save')}Salvar perfil</button>` : ''}` })}
    ${role.is_system ? html`<div class="alert warn mb-2">${ic('shield')}<div>O perfil Administrador é protegido: sempre tem acesso total e não pode ser alterado. Isso evita que o sistema fique sem ninguém para administrar.</div></div>` : ''}
    <div class="card mb-3"><div class="form-grid">
      ${fieldHtml({ name: 'name', label: 'Nome do perfil', type: 'text', required: true, readonly: ro }, role.name)}
      ${fieldHtml({ name: 'home', label: 'Tipo de usuário', type: 'select', required: true, options: Object.entries(HOME).map(([value, label]) => ({ value, label })), help: 'Define a tela inicial e o que conta como "próprios".' }, role.home)}
      ${fieldHtml({ name: 'description', label: 'Descrição', type: 'text', readonly: ro }, role.description)}
    </div></div>
    <div class="card pad-0"><div class="table-wrap"><table class="table perm-table"><thead><tr><th>Módulo</th>${ACTS.map(([, l]) => html`<th>${l}</th>`)}<th>Escopo</th><th></th></tr></thead><tbody>
      ${groups.map((gname) => html`<tr class="grp"><td colspan="${ACTS.length + 3}">${gname}</td></tr>
        ${catalog.filter((m) => m.group === gname).map((m) => { const allowed = m.actions || ACTS.map(([k]) => k); const p = role.is_system ? Object.fromEntries(allowed.map((a) => [a, true])) : perms[m.key] || {}; return html`<tr>
          <td><b style="color:var(--brown)">${m.label}</b></td>
          ${ACTS.map(([a]) => html`<td>${allowed.includes(a) ? html`<input type="checkbox" data-m="${m.key}" data-a="${a}" ${p[a] ? 'checked' : ''} ${ro ? 'disabled' : ''} aria-label="${m.label}: ${a}">` : html`<span class="muted">–</span>`}</td>`)}
          <td>${m.scoped ? html`<select class="select" data-scope="${m.key}" ${ro ? 'disabled' : ''}><option value="todos" ${p.escopo !== 'proprios' ? 'selected' : ''}>Todos</option><option value="proprios" ${p.escopo === 'proprios' ? 'selected' : ''}>Só os próprios</option></select>` : html`<span class="muted xs">todos</span>`}</td>
          <td>${ro ? '' : html`<button class="btn btn-ghost btn-sm" data-row="${m.key}">Tudo</button>`}</td></tr>`; })}`)}
    </tbody></table></div></div>
    <p class="xs muted mt-1">"Ver" é necessário para o módulo aparecer no menu. "Só os próprios": professor vê as turmas em que leciona e os seus tutorados; aluno/responsável vê apenas os próprios dados.</p>`);
  const sync = (mk) => {
    const row = {};
    view.querySelectorAll(`[data-m="${mk}"]`).forEach((c) => { if (c.checked) row[c.dataset.a] = true; });
    const sc = view.querySelector(`[data-scope="${mk}"]`);
    if (Object.keys(row).length) { row.escopo = sc?.value || 'todos'; perms[mk] = row; } else delete perms[mk];
    dirty = true;
  };
  on(view, 'change', '[data-m]', (e, c) => {
    if (c.dataset.a !== 'ver' && c.checked) { const v = view.querySelector(`[data-m="${c.dataset.m}"][data-a="ver"]`); if (v) v.checked = true; }
    if (c.dataset.a === 'ver' && !c.checked) view.querySelectorAll(`[data-m="${c.dataset.m}"]`).forEach((x) => { x.checked = false; });
    sync(c.dataset.m);
  });
  on(view, 'change', '[data-scope]', (e, s) => sync(s.dataset.scope));
  on(view, 'input', 'input[name]', () => { dirty = true; });
  on(view, 'click', '[data-row]', (e, b) => { const boxes = view.querySelectorAll(`[data-m="${b.dataset.row}"]`); const all = [...boxes].every((x) => x.checked); boxes.forEach((x) => { x.checked = !all; }); sync(b.dataset.row); });
  on(view, 'click', '[data-save]', async (e, b) => {
    const body = { name: view.querySelector('[name=name]').value.trim(), description: view.querySelector('[name=description]').value.trim(), home: view.querySelector('[name=home]').value, permissions: perms };
    b.disabled = true;
    try {
      const r = isNew ? await api.post('/roles', body) : await api.put(`/roles/${role.id}`, body);
      dirty = false; setGuard(null); clearOptions('roles');
      toast('Perfil salvo. Usuários com este perfil já seguem as novas permissões.', 'success');
      go(`/perfis/${r.id}`);
    } catch (err) { toastError(err); b.disabled = false; }
  });
  on(view, 'click', '[data-dup]', async () => {
    try { const r = await api.post('/roles', { name: `${role.name} (cópia)`, description: role.description, home: role.home, permissions: role.permissions }); toast('Perfil duplicado.', 'success'); go(`/perfis/${r.id}`); } catch (err) { toastError(err); }
  });
  on(view, 'click', '[data-del]', async () => {
    if (!(await confirmDialog({ title: 'Excluir perfil?', message: `O perfil "${role.name}" será excluído. Só é possível se nenhum usuário o estiver usando.`, confirmLabel: 'Excluir', danger: true }))) return;
    try { await api.del(`/roles/${role.id}`); dirty = false; toast('Perfil excluído.', 'success'); go('/perfis'); } catch (err) { toastError(err); }
  });
  return () => setGuard(null);
}

// ===========================================================================
const ACTION_LABEL = { criar: 'Criou', editar: 'Editou', excluir: 'Excluiu', consultar: 'Consultou', exportar: 'Exportou', login: 'Login', logout: 'Logout', login_falhou: 'Login falhou', acesso_negado: 'Acesso negado', erro: 'Erro', lancar_notas: 'Lançou notas', encerrar: 'Encerrou turma', reabrir: 'Reabriu turma', trocar_senha: 'Trocou senha', recuperar_senha: 'Pediu nova senha', redefinir_senha: 'Redefiniu senha', redefinir_acesso: 'Redefiniu acesso', criar_em_lote: 'Criou em lote', configuracao_inicial: 'Configuração inicial', responder_sus: 'Respondeu SUS' };
const ACTION_TONE = { excluir: 'red', login_falhou: 'red', acesso_negado: 'red', erro: 'red', criar: 'green', editar: 'teal', lancar_notas: 'teal', exportar: 'yellow', consultar: 'gray' };

export async function auditPage(view, { query }) {
  let facets = { actions: [], modules: [] };
  const first = await api.get('/audit', { size: 1 });
  facets = first.facets || facets;
  mount(view, html`
    ${pageHeader({ title: 'Auditoria', subtitle: 'Registro de tudo o que acontece no sistema: quem, quando, de onde e o que mudou (antes e depois). Os registros não podem ser editados nem apagados pela interface.',
      actions: can('auditoria', 'exportar') ? html`<button class="btn btn-secondary" data-export>${ic('download')}Exportar CSV</button>` : '' })}
    <div class="card mb-2"><div class="row">
      <div class="field"><label for="a_from">De</label><input class="input" type="date" id="a_from" value="${query.de || ''}"></div>
      <div class="field"><label for="a_to">Até</label><input class="input" type="date" id="a_to" value="${query.ate || ''}"></div>
      <div class="field"><label for="a_ok">Resultado</label><select class="select" id="a_ok"><option value="">Todos</option><option value="false">Só falhas / negados</option><option value="true">Só sucesso</option></select></div>
      <button class="btn btn-secondary" style="align-self:flex-end" data-apply>${ic('filter')}Aplicar</button></div></div>
    <div data-t></div>`);
  const extra = () => ({ from: view.querySelector('#a_from').value, to: view.querySelector('#a_to').value, success: view.querySelector('#a_ok').value });
  const table = new DataTable(view.querySelector('[data-t]'), {
    persist: null, size: 50, search: 'Buscar no resumo ou pelo nome…',
    initial: { filters: { entity: query.entity || '', entity_id: query.entity_id || '' } },
    filters: [{ key: 'module', label: 'Módulo', options: facets.modules.map((m) => ({ value: m, label: m })) }, { key: 'action', label: 'Ação', options: facets.actions.map((a) => ({ value: a, label: ACTION_LABEL[a] || a })) }],
    columns: [
      { key: 'at', label: 'Quando', render: (r) => html`<span class="nowrap">${fmtDateTime(r.at)}</span>` },
      { key: 'user_name', label: 'Quem', render: (r) => html`<b>${r.user_name || '—'}</b><div class="xs muted">${r.role_name || ''}</div>` },
      { key: 'action', label: 'Ação', render: (r) => badge(ACTION_LABEL[r.action] || r.action, r.success ? ACTION_TONE[r.action] || 'gray' : 'red') },
      { key: 'module', label: 'Módulo' },
      { key: 'summary', label: 'Resumo', render: (r) => html`${r.summary || '—'}${r.has_data ? html` ${ic('eye', 'sm')}` : ''}` },
      { key: 'ip', label: 'IP', render: (r) => html`<span class="xs muted">${r.ip || '—'}</span>` },
    ],
    fetch: (p) => api.get('/audit', { ...p, ...extra() }),
    onRow: (r) => showEntry(r.id),
  });
  on(view, 'click', '[data-apply]', () => table.reload());
  on(view, 'click', '[data-export]', async () => {
    try {
      const r = await api.get('/audit', { ...table.params(), ...extra(), export: 1 });
      downloadFile(`auditoria-${new Date().toISOString().slice(0, 10)}.csv`, toCSV(r.rows, [
        { label: 'Data/hora', value: (x) => fmtDateTime(x.at) }, { key: 'user_name', label: 'Usuário' }, { key: 'role_name', label: 'Perfil' },
        { label: 'Ação', value: (x) => ACTION_LABEL[x.action] || x.action }, { key: 'module', label: 'Módulo' }, { key: 'entity', label: 'Entidade' }, { key: 'entity_id', label: 'ID' },
        { key: 'summary', label: 'Resumo' }, { key: 'ip', label: 'IP' }, { label: 'Sucesso', value: (x) => (x.success ? 'sim' : 'não') }]), 'text/csv;charset=utf-8');
    } catch (e) { toastError(e); }
  });
}

async function showEntry(id) {
  let e;
  try { e = await api.get(`/audit/${id}`); } catch (err) { toastError(err); return; }
  const b = e.before_data || {};
  const a = e.after_data || {};
  const keys = [...new Set([...Object.keys(b), ...Object.keys(a)])];
  const fmt = (v) => (v === null || v === undefined ? '—' : typeof v === 'object' ? JSON.stringify(v) : String(v));
  await modal({
    title: `${ACTION_LABEL[e.action] || e.action} · ${fmtDateTime(e.at)}`, size: 'lg',
    body: html`<dl class="dl mb-2"><div><dt>Usuário</dt><dd>${e.user_name || '—'} (${e.role_name || '—'})</dd></div><div><dt>Módulo</dt><dd>${e.module || '—'}</dd></div><div><dt>Registro</dt><dd>${e.entity || '—'} #${e.entity_id || '—'}</dd></div>
      <div class="col-3"><dt>Resumo</dt><dd>${e.summary || '—'}</dd></div><div><dt>IP</dt><dd>${e.ip || '—'}</dd></div><div class="col-3"><dt>Navegador</dt><dd class="xs">${e.user_agent || '—'}</dd></div></dl>
      ${keys.length ? html`<h3 class="mb-1">${Object.keys(b).length && Object.keys(a).length ? 'O que mudou' : 'Dados'}</h3><table class="diff"><thead><tr><th>Campo</th>${Object.keys(b).length ? html`<th>Antes</th>` : ''}${Object.keys(a).length ? html`<th>Depois</th>` : ''}</tr></thead><tbody>
        ${keys.map((k) => html`<tr><td><b>${k}</b></td>${Object.keys(b).length ? html`<td class="old">${fmt(b[k])}</td>` : ''}${Object.keys(a).length ? html`<td class="new">${fmt(a[k])}</td>` : ''}</tr>`)}</tbody></table>` : html`<p class="muted small">Sem dados adicionais.</p>`}`,
  });
}

export { esc, options, fmtCPF };
