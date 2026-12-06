// =====================================================================
// Sanquim ERP — casca da aplicação (menu, topo, rotas)
// Para adicionar uma tela: crie o arquivo em js/pages e registre a rota abaixo.
// =====================================================================
import { html, raw, $, mount, on, debounce, esc, freshEl } from './core/dom.js';
import { api, onApi } from './core/api.js';
import { route, start, go, onRender, setCleanup, parseHash } from './core/router.js';
import { store, can, loadSession, clearSession, applyTheme, school, isStudent } from './core/store.js';
import { ic, toast, errorState, loading } from './core/ui.js';
import { initials } from './core/format.js';
import { trackView } from './core/track.js';

// ---- Menu lateral --------------------------------------------------------------
const NAV = [
  { group: 'Visão geral', items: [{ path: '/painel', label: 'Painel', icon: 'layout-dashboard', module: 'dashboard' }] },
  { group: 'Acadêmico', items: [
    { path: '/alunos', label: 'Alunos', icon: 'users', module: 'alunos' },
    { path: '/professores', label: 'Professores', icon: 'graduation-cap', module: 'professores' },
    { path: '/turmas', label: () => (isStudent() ? 'Minhas turmas' : 'Turmas'), icon: 'school', module: 'turmas' },
    { path: '/matriculas', label: 'Matrículas e material', icon: 'clipboard-list', module: 'matriculas' },
    { path: '/notas', label: 'Notas', icon: 'notebook-pen', module: 'notas' },
    { path: '/frequencia', label: 'Frequência', icon: 'calendar-check', module: 'frequencia' },
    { path: '/tutoria', label: 'Tutoria e família', icon: 'heart-handshake', module: 'tutoria' },
  ] },
  { group: 'Consultas', items: [
    { path: '/boletim', label: () => (isStudent() ? 'Meu boletim' : 'Boletim'), icon: 'file-text', module: 'boletim' },
    { path: '/historico', label: () => (isStudent() ? 'Meu histórico' : 'Histórico escolar'), icon: 'scroll-text', module: 'historico' },
    { path: '/relatorios', label: 'Relatórios', icon: 'file-chart-column', module: 'relatorios' },
  ] },
  { group: 'Estrutura', items: [
    { path: '/cursos', label: 'Cursos e matriz', icon: 'library', module: 'cursos' },
    { path: '/disciplinas', label: () => (isStudent() ? 'Ementas' : 'Disciplinas e ementas'), icon: 'book-open', module: 'disciplinas' },
    { path: '/anos-letivos', label: 'Anos letivos', icon: 'calendar-days', module: 'anos_letivos' },
  ] },
  { group: 'Administração', items: [
    { path: '/usuarios', label: 'Usuários', icon: 'user-cog', module: 'usuarios' },
    { path: '/perfis', label: 'Perfis e permissões', icon: 'shield-check', module: 'perfis' },
    { path: '/auditoria', label: 'Auditoria', icon: 'history', module: 'auditoria' },
    { path: '/usabilidade', label: 'Usabilidade (SUS)', icon: 'gauge', module: 'usabilidade' },
    { path: '/configuracoes', label: 'Configurações', icon: 'settings', module: 'configuracoes' },
  ] },
];

// ---- Rotas -------------------------------------------------------------------------
const lazy = (file, name = 'default', ...args) => () => import(`./pages/${file}.js`).then((m) => (args.length ? m[name](...args) : m[name]));
route('/login', lazy('auth', 'loginPage'), { public: true, title: 'Entrar' });
route('/configuracao-inicial', lazy('auth', 'setupPage'), { public: true, title: 'Configuração inicial' });
route('/esqueci-senha', lazy('auth', 'forgotPage'), { public: true, title: 'Recuperar senha' });
route('/redefinir-senha', lazy('auth', 'resetPage'), { public: true, title: 'Nova senha' });
route('/trocar-senha', lazy('auth', 'mustChangePage'), { public: true, title: 'Trocar senha' });

route('/', () => (v) => go('/painel', { replace: true }));
route('/painel', lazy('dashboard'), { module: 'dashboard', title: 'Painel' });
route('/alunos', lazy('entity', 'listPage', 'students'), { module: 'alunos', title: 'Alunos' });
route('/alunos/novo', lazy('entity', 'formPage', 'students'), { module: 'alunos', title: 'Novo aluno' });
route('/alunos/:id/editar', lazy('entity', 'formPage', 'students'), { module: 'alunos', title: 'Editar aluno' });
route('/alunos/:id', lazy('people', 'studentPage'), { module: 'alunos', title: 'Aluno' });
route('/professores', lazy('entity', 'listPage', 'teachers'), { module: 'professores', title: 'Professores' });
route('/professores/novo', lazy('entity', 'formPage', 'teachers'), { module: 'professores', title: 'Novo professor' });
route('/professores/:id/editar', lazy('entity', 'formPage', 'teachers'), { module: 'professores', title: 'Editar professor' });
route('/professores/:id', lazy('people', 'teacherPage'), { module: 'professores', title: 'Professor' });
route('/turmas', lazy('entity', 'listPage', 'classes'), { module: 'turmas', title: 'Turmas' });
route('/turmas/nova', lazy('entity', 'formPage', 'classes'), { module: 'turmas', title: 'Nova turma' });
route('/turmas/:id/editar', lazy('entity', 'formPage', 'classes'), { module: 'turmas', title: 'Editar turma' });
route('/turmas/:id', lazy('classes', 'classPage'), { module: 'turmas', title: 'Turma' });
route('/matriculas', lazy('entity', 'listPage', 'enrollments'), { module: 'matriculas', title: 'Matrículas' });
route('/notas', lazy('gradebook', 'pickerPage', 'notas'), { module: 'notas', title: 'Notas' });
route('/notas/:id', lazy('gradebook', 'gradebookPage'), { module: 'notas', title: 'Lançamento de notas' });
route('/frequencia', lazy('gradebook', 'pickerPage', 'frequencia'), { module: 'frequencia', title: 'Frequência' });
route('/frequencia/:id', lazy('attendance', 'attendancePage'), { module: 'frequencia', title: 'Diário de classe' });
route('/tutoria', lazy('tutoring', 'tutoringPage'), { module: 'tutoria', title: 'Tutoria e família' });
route('/boletim', lazy('records', 'reportCardIndex'), { module: 'boletim', title: 'Boletim' });
route('/boletim/:id', lazy('records', 'reportCardPage'), { module: 'boletim', title: 'Boletim' });
route('/historico', lazy('records', 'transcriptIndex'), { module: 'historico', title: 'Histórico escolar' });
route('/historico/:id', lazy('records', 'transcriptPage'), { module: 'historico', title: 'Histórico escolar' });
route('/relatorios', lazy('reports', 'reportsPage'), { module: 'relatorios', title: 'Relatórios' });
route('/cursos', lazy('entity', 'listPage', 'courses'), { module: 'cursos', title: 'Cursos' });
route('/cursos/novo', lazy('entity', 'formPage', 'courses'), { module: 'cursos', title: 'Novo curso' });
route('/cursos/:id/editar', lazy('entity', 'formPage', 'courses'), { module: 'cursos', title: 'Editar curso' });
route('/cursos/:id', lazy('structure', 'coursePage'), { module: 'cursos', title: 'Curso' });
route('/disciplinas', lazy('entity', 'listPage', 'subjects'), { module: 'disciplinas', title: 'Disciplinas' });
route('/disciplinas/nova', lazy('entity', 'formPage', 'subjects'), { module: 'disciplinas', title: 'Nova disciplina' });
route('/disciplinas/:id/editar', lazy('entity', 'formPage', 'subjects'), { module: 'disciplinas', title: 'Editar disciplina' });
route('/disciplinas/:id', lazy('structure', 'subjectPage'), { module: 'disciplinas', title: 'Disciplina' });
route('/anos-letivos', lazy('entity', 'listPage', 'school_years'), { module: 'anos_letivos', title: 'Anos letivos' });
route('/usuarios', lazy('admin', 'usersPage'), { module: 'usuarios', title: 'Usuários' });
route('/perfis', lazy('admin', 'rolesPage'), { module: 'perfis', title: 'Perfis e permissões' });
route('/perfis/:id', lazy('admin', 'roleEditPage'), { module: 'perfis', title: 'Perfil' });
route('/auditoria', lazy('admin', 'auditPage'), { module: 'auditoria', title: 'Auditoria' });
route('/usabilidade', lazy('usability', 'usabilityPage'), { module: 'usabilidade', title: 'Usabilidade' });
route('/configuracoes', lazy('settings', 'settingsPage'), { module: 'configuracoes', title: 'Configurações' });
route('/minha-conta', lazy('account', 'accountPage'), { title: 'Minha conta' });
route('/avaliar', lazy('usability', 'susPage'), { title: 'Avaliar o sistema' });

// ---- Casca ---------------------------------------------------------------------------
let root = $('#root');
let shellReady = false;
let docListener = false;

function navLabel(i) { return typeof i.label === 'function' ? i.label() : i.label; }

function renderShell() {
  const sc = school();
  const u = store.user;
  const groups = NAV.map((g) => ({ ...g, items: g.items.filter((i) => can(i.module, 'ver')) })).filter((g) => g.items.length);
  root = freshEl(root);
  mount(root, html`<div class="app">
    <aside class="sidebar" id="sidebar" aria-label="Menu principal">
      <div class="sidebar-brand">
        <a href="#/painel" style="display:flex;flex-direction:column;gap:2px;text-decoration:none">
          <img src="${sc.logo || '/img/logo.png'}" alt="${sc.name || 'Colégio Sanquim'}">
          <span class="tag-sys">Gestão acadêmica</span>
        </a>
        <button class="btn btn-ghost btn-icon only-mobile" data-close-nav aria-label="Fechar menu" style="margin-left:auto">${ic('x')}</button>
      </div>
      <nav class="nav">${groups.map((g) => html`<div class="nav-group"><div class="nav-title">${g.group}</div>
        ${g.items.map((i) => html`<a href="#${i.path}" data-path="${i.path}">${ic(i.icon)}<span>${navLabel(i)}</span></a>`)}</div>`)}</nav>
      <div class="sidebar-foot"><div class="mission"><strong>${ic('heart-handshake', 'sm')}Educação para todos</strong>${sc.mission || ''}</div></div>
    </aside>
    <div class="overlay" data-close-nav></div>
    <div class="main">
      <header class="topbar">
        <button class="btn btn-ghost btn-icon only-mobile" data-open-nav aria-label="Abrir menu">${ic('menu')}</button>
        <div class="title grow" style="max-width:340px"><small id="crumb">${sc.short_name || 'Sanquim'}</small><strong id="pageTitle">Painel</strong></div>
        ${(can('alunos') || can('turmas')) && !isStudent() ? html`<div class="gsearch" id="gsearch">
          <div class="input-icon">${ic('search')}<input class="input" id="gsearchInput" placeholder="Buscar alunos, turmas, professores…" autocomplete="off" aria-label="Busca global"></div>
          <div class="gsearch-results" id="gsearchResults" hidden></div></div>
          <button class="btn btn-ghost btn-icon only-mobile" data-open-search aria-label="Buscar">${ic('search')}</button>` : ''}
        <div class="usermenu">
          <button id="userBtn" aria-haspopup="true" aria-expanded="false">
            <div class="who"><b>${u.name}</b><span>${u.role_name}</span></div>
            <span class="avatar">${initials(u.name)}</span>
          </button>
          <div class="menu" id="userMenu" hidden>
            <div style="padding:8px 11px 10px"><b style="color:var(--brown)">${u.name}</b><div class="xs muted">${u.email}</div></div>
            <hr>
            <a href="#/minha-conta">${ic('user-round')}Minha conta</a>
            <a href="#/avaliar">${ic('smile')}Avaliar o sistema (SUS)</a>
            <hr>
            <button data-logout>${ic('log-out')}Sair</button>
          </div>
        </div>
      </header>
      <main class="content" id="view" tabindex="-1"></main>
    </div>
  </div>`);
  shellReady = true;

  const sidebar = $('#sidebar');
  const overlay = $('.overlay');
  const setNav = (open) => { sidebar.classList.toggle('open', open); overlay.classList.toggle('show', open); };
  on(root, 'click', '[data-open-nav]', () => setNav(true));
  on(root, 'click', '[data-close-nav]', () => setNav(false));
  on(root, 'click', '.nav a', () => setNav(false));
  const menu = $('#userMenu');
  const btn = $('#userBtn');
  btn.addEventListener('click', (e) => { e.stopPropagation(); menu.hidden = !menu.hidden; btn.setAttribute('aria-expanded', String(!menu.hidden)); });
  if (!docListener) {
    docListener = true;
    document.addEventListener('click', (e) => {
      const m = $('#userMenu');
      if (m && !e.target.closest('.usermenu')) m.hidden = true;
      if (!e.target.closest('#gsearch') && !e.target.closest('[data-open-search]')) { const r = $('#gsearchResults'); if (r) r.hidden = true; $('#gsearch')?.classList.remove('mobile-open'); }
    });
  }
  on(root, 'click', '[data-logout]', logout);
  on(root, 'click', '.menu a', () => { menu.hidden = true; });
  bindGlobalSearch();
}

function bindGlobalSearch() {
  const input = $('#gsearchInput');
  if (!input) return;
  const box = $('#gsearchResults');
  on(root, 'click', '[data-open-search]', () => { $('#gsearch').classList.add('mobile-open'); input.focus(); });
  const run = debounce(async () => {
    const q = input.value.trim();
    if (q.length < 2) { box.hidden = true; return; }
    const [st, cl, te] = await Promise.all([
      can('alunos') ? api.get('/e/students', { q, size: 6 }).catch(() => ({ rows: [] })) : { rows: [] },
      can('turmas') ? api.get('/e/classes', { q, size: 4 }).catch(() => ({ rows: [] })) : { rows: [] },
      can('professores') ? api.get('/e/teachers', { q, size: 4 }).catch(() => ({ rows: [] })) : { rows: [] },
    ]);
    const parts = [];
    if (st.rows.length) parts.push(html`<div class="grp">Alunos</div>${st.rows.map((s) => html`<a href="#/alunos/${s.id}">${ic('user-round')}<span class="grow">${s.name}</span><span class="xs muted">${s.ra || ''}</span></a>`)}`);
    if (cl.rows.length) parts.push(html`<div class="grp">Turmas</div>${cl.rows.map((c) => html`<a href="#/turmas/${c.id}">${ic('school')}<span class="grow">${c.name}</span><span class="xs muted">${c.year_name}</span></a>`)}`);
    if (te.rows.length) parts.push(html`<div class="grp">Professores</div>${te.rows.map((t) => html`<a href="#/professores/${t.id}">${ic('graduation-cap')}<span class="grow">${t.name}</span></a>`)}`);
    box.innerHTML = parts.length ? parts.map(String).join('') : '<div class="state" style="padding:18px"><p>Nada encontrado.</p></div>';
    box.hidden = false;
  }, 280);
  input.addEventListener('input', run);
  input.addEventListener('keydown', (e) => { if (e.key === 'Escape') { box.hidden = true; input.blur(); } if (e.key === 'Enter') box.querySelector('a')?.click(); });
  box.addEventListener('click', (e) => { if (e.target.closest('a')) { box.hidden = true; input.value = ''; $('#gsearch').classList.remove('mobile-open'); } });
}

async function logout() {
  await api.post('/auth/logout').catch(() => {});
  clearSession();
  shellReady = false;
  go('/login');
}

function setTitle(title, path) {
  document.title = `${title} · ${school().system_name || 'Sanquim ERP'}`;
  const t = $('#pageTitle'); if (t) t.textContent = title;
  const top = path.split('/')[1];
  root.querySelectorAll('.nav a').forEach((a) => a.classList.toggle('active', a.dataset.path === `/${top}` || (top === '' && a.dataset.path === '/painel')));
}

onRender(async (m, path, query) => {
  // fecha diálogos e o menu do celular ao trocar de página
  $('#sidebar')?.classList.remove('open');
  document.querySelector('.overlay')?.classList.remove('show');
  document.querySelectorAll('dialog.modal[open]').forEach((d) => { d.dispatchEvent(new Event('cancel', { cancelable: true })); if (d.open) { d.close(); d.remove(); } });
  if (!m) {
    if (!store.user) return go('/login');
    if (!shellReady) renderShell();
    mount(freshEl($('#view')), html`<div class="state">${ic('circle-help')}<h3>Página não encontrada</h3><p>O endereço ${path} não existe.</p><a class="btn btn-primary mt-2" href="#/painel">Ir para o painel</a></div>`);
    return;
  }
  const r = m.route;
  if (r.public) {
    if (store.user && !store.user.must_change_password && ['/login', '/configuracao-inicial'].includes(path)) return go('/painel', { replace: true });
    shellReady = false;
    root = freshEl(root);
    const page = await r.load();
    document.title = `${r.title} · ${school().system_name || 'Sanquim ERP'}`;
    const cleanup = await page(root, { params: m.params, query, path });
    setCleanup(cleanup);
    return;
  }
  if (!store.user) return go(`/login?next=${encodeURIComponent(path)}`, { replace: true });
  if (store.user.must_change_password) return go('/trocar-senha', { replace: true });
  if (!shellReady) renderShell();
  setTitle(r.title, path);
  const view = freshEl($('#view')); // contêiner limpo: sem eventos da página anterior
  if (r.module && !can(r.module, 'ver')) {
    mount(view, errorState({ status: 403, message: 'Seu perfil não tem acesso a esta área. Fale com a administração se precisar.' }, false));
    return;
  }
  mount(view, loading());
  try {
    const page = await r.load();
    const cleanup = await page(view, { params: m.params, query, path, setTitle: (t) => setTitle(t, path) });
    setCleanup(cleanup);
    trackView(path);
    view.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  } catch (e) {
    console.error(e);
    mount(view, errorState(e));
    view.querySelector('[data-retry]')?.addEventListener('click', () => go(path));
  }
});

onApi('unauthorized', () => {
  if (!store.user) return;
  clearSession();
  shellReady = false;
  toast('Sua sessão expirou. Entre novamente.', 'warn');
  go(`/login?next=${encodeURIComponent(parseHash().path)}`);
});
onApi('mustChange', () => go('/trocar-senha'));

// ---- Início -----------------------------------------------------------------------------
async function boot() {
  try {
    store.publicInfo = await api.get('/public');
    applyTheme(store.publicInfo.theme);
  } catch (e) {
    mount(root, html`<div class="auth"><div class="auth-inner"><div class="card">${errorState(e, false)}
      <p class="small muted center">Se você acabou de publicar o sistema, confira se o banco de dados está ativo (veja o README).</p></div></div></div>`);
    return;
  }
  if (store.publicInfo.needs_setup) {
    if (parseHash().path !== '/configuracao-inicial') history.replaceState(null, '', '#/configuracao-inicial');
  } else {
    try { await loadSession(); } catch { clearSession(); }
  }
  start();
}
boot();
