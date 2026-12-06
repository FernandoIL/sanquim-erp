// Telas de acesso: login, configuração inicial, recuperar/redefinir/trocar senha.
import { html, mount, $ } from '../core/dom.js';
import { api } from '../core/api.js';
import { go, parseHash } from '../core/router.js';
import { store, loadSession, school, clearSession } from '../core/store.js';
import { ic, toast, toastError, modal } from '../core/ui.js';

function shell(inner, kicker = 'Sistema de Gestão Acadêmica') {
  const sc = school();
  return html`<div class="auth"><div class="auth-inner">
    <div class="auth-logo"><img src="${sc.logo || '/img/logo.png'}" alt="${sc.name || 'Colégio Sanquim'}"></div>
    <div class="auth-kicker">${kicker}</div>
    ${inner}
    <div class="auth-foot"><b style="color:var(--brown)">${sc.motto || 'Educação que transforma oportunidades.'}</b><br>${sc.name || 'Colégio Sanquim'} · ${sc.city || 'Mogi Mirim'}/${sc.state || 'SP'}</div>
  </div></div>`;
}

const pwField = (id, label, auto = 'current-password', hint = '') => html`
  <div class="field"><label for="${id}">${label}</label>
    <div class="input-icon">${ic('lock-keyhole')}<input class="input" id="${id}" type="password" autocomplete="${auto}" required style="padding-right:44px">
      <button type="button" class="btn btn-ghost btn-icon btn-sm trail" data-eye="${id}" aria-label="Mostrar senha">${ic('eye')}</button></div>
    ${hint ? html`<span class="help">${hint}</span>` : ''}</div>`;

function bindEyes(root) {
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-eye]');
    if (!b) return;
    const input = root.querySelector(`#${b.dataset.eye}`);
    input.type = input.type === 'password' ? 'text' : 'password';
    b.innerHTML = String(ic(input.type === 'password' ? 'eye' : 'eye-off'));
  });
}

function busy(btn, on, label) {
  btn.disabled = on;
  if (on) { btn.dataset.label = btn.innerHTML; btn.innerHTML = `${ic('loader-circle', 'spin')}${label || 'Aguarde…'}`; } else if (btn.dataset.label) btn.innerHTML = btn.dataset.label;
}

const minPw = () => store.publicInfo?.security?.password_min || 8;

// ---------------------------------------------------------------------------
export async function loginPage(root, { query }) {
  if (store.publicInfo?.needs_setup) return go('/configuracao-inicial', { replace: true });
  mount(root, shell(html`<section class="card">
    <p class="xs muted" style="text-transform:uppercase;letter-spacing:.12em;font-weight:800;color:var(--primary)">Acesso ao sistema</p>
    <h1 style="font-size:24px">Bem-vindo(a)!</h1>
    <p class="muted small mb-3">Entre com seu e-mail ou CPF e sua senha.</p>
    <form id="f" class="stack" novalidate>
      <div class="field"><label for="login">E-mail ou CPF</label>
        <div class="input-icon">${ic('user-round')}<input class="input" id="login" autocomplete="username" required placeholder="seuemail@exemplo.com"></div></div>
      ${pwField('password', 'Senha')}
      <div class="alert error" id="err" hidden></div>
      <button class="btn btn-primary btn-block" id="go">Entrar no sistema ${ic('arrow-right')}</button>
      <div class="center"><a href="#/esqueci-senha">Esqueci minha senha</a></div>
    </form></section>`));
  bindEyes(root);
  $('#login').focus();
  $('#f').addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = $('#err');
    err.hidden = true;
    const login = $('#login').value.trim();
    const password = $('#password').value;
    if (!login || !password) { err.textContent = 'Preencha e-mail/CPF e senha.'; err.hidden = false; return; }
    const btn = $('#go');
    busy(btn, true, 'Validando acesso…');
    try {
      await api.post('/auth/login', { login, password });
      await loadSession();
      if (store.user.must_change_password) return go('/trocar-senha');
      go(query.next && query.next.startsWith('/') ? query.next : '/painel');
    } catch (ex) {
      err.textContent = ex.message; err.hidden = false;
      busy(btn, false);
      $('#password').select();
    }
  });
}

// ---------------------------------------------------------------------------
export async function setupPage(root) {
  if (!store.publicInfo?.needs_setup) return go('/login', { replace: true });
  mount(root, shell(html`<section class="card">
    <h1 style="font-size:22px">Configuração inicial</h1>
    <p class="muted small mb-3">O banco está pronto. Crie a conta de <b>administrador</b> — ela terá acesso total e poderá criar os demais usuários.</p>
    <form id="f" class="stack" novalidate>
      <div class="field"><label for="name">Seu nome</label><input class="input" id="name" required autocomplete="name"></div>
      <div class="field"><label for="email">E-mail</label><input class="input" id="email" type="email" required autocomplete="email"></div>
      ${pwField('password', 'Senha', 'new-password', `Mínimo de ${minPw()} caracteres, com letras e números.`)}
      ${pwField('password2', 'Confirme a senha', 'new-password')}
      <label class="switch"><input type="checkbox" id="demo" checked><span>Carregar <b>dados de demonstração</b> (turmas, alunos fictícios, notas, frequência e tutorias). Ideal para conhecer o sistema e para o teste de usabilidade.</span></label>
      <div class="alert error" id="err" hidden></div>
      <button class="btn btn-primary btn-block" id="go">${ic('check')}Criar administrador e entrar</button>
    </form></section>`, 'Primeiro acesso'));
  bindEyes(root);
  $('#name').focus();
  $('#f').addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = $('#err');
    err.hidden = true;
    const body = { name: $('#name').value.trim(), email: $('#email').value.trim(), password: $('#password').value, demo: $('#demo').checked };
    if (body.password !== $('#password2').value) { err.textContent = 'As senhas não coincidem.'; err.hidden = false; return; }
    const btn = $('#go');
    busy(btn, true, body.demo ? 'Criando dados de demonstração…' : 'Criando…');
    try {
      await api.post('/setup', body);
      store.publicInfo.needs_setup = false;
      await loadSession();
      if (body.demo) {
        await modal({
          title: 'Tudo pronto!',
          body: html`<p>Os dados de demonstração foram carregados. Para testar cada perfil, use estas contas — todas com <b>a mesma senha</b> que você acabou de criar:</p>
            <table class="table compact"><tbody>
              <tr><td>Secretaria</td><td><code>secretaria@sanquim.demo</code></td></tr>
              <tr><td>Coordenação</td><td><code>coordenacao@sanquim.demo</code></td></tr>
              <tr><td>Professora</td><td><code>professora@sanquim.demo</code></td></tr>
              <tr><td>Aluno</td><td><code>aluno@sanquim.demo</code></td></tr></tbody></table>
            <div class="alert warn mt-2">${ic('triangle-alert')}<div>Antes de usar com dados reais, desative essas contas em <b>Usuários</b>.</div></div>`,
          actions: [{ label: 'Começar', value: true }],
        });
      }
      go('/painel');
    } catch (ex) {
      err.textContent = ex.message; err.hidden = false;
      busy(btn, false);
    }
  });
}

// ---------------------------------------------------------------------------
export async function forgotPage(root) {
  mount(root, shell(html`<section class="card">
    <h1 style="font-size:22px">Recuperar acesso</h1>
    <div class="row mt-2 mb-3" aria-label="Etapas">${['1. Informe o e-mail', '2. Abra o link', '3. Nova senha'].map((t, i) => html`<span class="badge ${i === 0 ? 'teal' : 'gray'}">${t}</span>`)}</div>
    <form id="f" class="stack" novalidate>
      <div class="field"><label for="email">E-mail cadastrado</label>
        <div class="input-icon">${ic('mail')}<input class="input" id="email" type="email" required autocomplete="email"></div></div>
      <button class="btn btn-primary btn-block" id="go">Enviar link de recuperação</button>
      <div class="center"><a href="#/login">${ic('arrow-left', 'sm')} Voltar ao login</a></div>
    </form>
    <div id="done" hidden>
      <div class="alert success">${ic('mail')}<div id="msg"></div></div>
      <p class="small muted mt-2">Confira também a caixa de spam. O link vale por tempo limitado. Sem e-mail configurado, a secretaria pode gerar o link para você em <b>Usuários</b>.</p>
      <a class="btn btn-secondary btn-block mt-2" href="#/login">Voltar ao login</a>
    </div></section>`, 'Recuperação de acesso'));
  $('#email').focus();
  $('#f').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('#go');
    busy(btn, true);
    try {
      const r = await api.post('/auth/forgot', { email: $('#email').value.trim() });
      $('#msg').textContent = r.message;
      $('#f').hidden = true; $('#done').hidden = false;
    } catch (ex) { toastError(ex); busy(btn, false); }
  });
}

// ---------------------------------------------------------------------------
export async function resetPage(root, { query }) {
  const token = query.token;
  mount(root, shell(html`<section class="card">
    <h1 style="font-size:22px">Defina sua nova senha</h1>
    ${token ? html`<form id="f" class="stack mt-2" novalidate>
      ${pwField('p1', 'Nova senha', 'new-password', `Mínimo de ${minPw()} caracteres, com letras e números.`)}
      ${pwField('p2', 'Confirme a nova senha', 'new-password')}
      <div class="alert error" id="err" hidden></div>
      <button class="btn btn-primary btn-block" id="go">Salvar nova senha</button>
    </form>` : html`<div class="alert error mt-2">${ic('circle-alert')}<div>Link inválido. Peça um novo em "Esqueci minha senha".</div></div>`}
    <div class="center mt-2"><a href="#/login">Voltar ao login</a></div></section>`, 'Recuperação de acesso'));
  if (!token) return;
  bindEyes(root);
  $('#f').addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = $('#err');
    if ($('#p1').value !== $('#p2').value) { err.textContent = 'As senhas não coincidem.'; err.hidden = false; return; }
    const btn = $('#go');
    busy(btn, true);
    try {
      await api.post('/auth/reset', { token, password: $('#p1').value });
      toast('Senha redefinida. Já pode entrar.', 'success');
      go('/login');
    } catch (ex) { err.textContent = ex.message; err.hidden = false; busy(btn, false); }
  });
}

// ---------------------------------------------------------------------------
export async function mustChangePage(root) {
  if (!store.user) return go('/login', { replace: true });
  mount(root, shell(html`<section class="card">
    <h1 style="font-size:22px">Crie sua senha pessoal</h1>
    <p class="muted small mb-3">Olá, ${store.user.name.split(' ')[0]}! Você entrou com uma senha temporária. Para continuar, defina uma senha só sua.</p>
    <form id="f" class="stack" novalidate>
      ${pwField('cur', 'Senha temporária (atual)')}
      ${pwField('p1', 'Nova senha', 'new-password', `Mínimo de ${minPw()} caracteres, com letras e números.`)}
      ${pwField('p2', 'Confirme a nova senha', 'new-password')}
      <div class="alert error" id="err" hidden></div>
      <button class="btn btn-primary btn-block" id="go">Salvar e continuar</button>
      <button type="button" class="btn btn-ghost btn-block" id="out">Sair</button>
    </form></section>`, 'Segurança da conta'));
  bindEyes(root);
  $('#out').addEventListener('click', async () => { await api.post('/auth/logout').catch(() => {}); clearSession(); go('/login'); });
  $('#f').addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = $('#err');
    if ($('#p1').value !== $('#p2').value) { err.textContent = 'As senhas não coincidem.'; err.hidden = false; return; }
    const btn = $('#go');
    busy(btn, true);
    try {
      await api.post('/auth/password', { current_password: $('#cur').value, new_password: $('#p1').value });
      await loadSession();
      toast('Senha atualizada.', 'success');
      go('/painel');
    } catch (ex) { err.textContent = ex.message; err.hidden = false; busy(btn, false); }
  });
}

export { parseHash };
