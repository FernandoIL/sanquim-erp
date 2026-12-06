// Minha conta: dados do usuário e troca de senha.
import { html, mount, $ } from '../core/dom.js';
import { api } from '../core/api.js';
import { store, loadSession } from '../core/store.js';
import { ic, toast, toastError, pageHeader, badge } from '../core/ui.js';
import { fmtDateTime, initials } from '../core/format.js';

export async function accountPage(view) {
  const u = store.user;
  mount(view, html`
    ${pageHeader({ title: 'Minha conta' })}
    <div class="grid grid-2">
      <div class="card"><div class="hero mb-3"><span class="avatar lg">${initials(u.name)}</span><div><h2>${u.name}</h2><p class="muted small" style="margin:0">${u.email}</p></div></div>
        <dl class="dl"><div><dt>Perfil</dt><dd>${badge(u.role_name, u.is_admin ? 'yellow' : 'teal')}</dd></div>
          <div><dt>Vínculo</dt><dd>${u.teacher_name ? `Professor(a): ${u.teacher_name}` : u.student_name ? `Aluno: ${u.student_name}` : '—'}</dd></div>
          <div><dt>Acesso anterior</dt><dd>${fmtDateTime(u.last_login_at)}</dd></div></dl>
        <p class="small muted mt-3">Para mudar nome, e-mail ou perfil, fale com a secretaria. Todas as suas ações ficam registradas na auditoria.</p>
        <a class="btn btn-secondary mt-1" href="#/avaliar">${ic('smile')}Avaliar o sistema (SUS)</a></div>
      <form class="card" id="pw" novalidate><h3 class="mb-2">Trocar senha</h3><div class="stack">
        <div class="field"><label for="cur">Senha atual</label><input class="input" type="password" id="cur" autocomplete="current-password" required></div>
        <div class="field"><label for="p1">Nova senha</label><input class="input" type="password" id="p1" autocomplete="new-password" required><span class="help">Mínimo de ${store.meta?.settings?.security?.password_min || 8} caracteres, com letras e números.</span></div>
        <div class="field"><label for="p2">Confirme a nova senha</label><input class="input" type="password" id="p2" autocomplete="new-password" required></div>
        <div class="row end"><button class="btn btn-primary">${ic('key-round')}Salvar nova senha</button></div></div>
        <p class="xs muted mt-2">Ao trocar a senha, as sessões abertas em outros aparelhos são encerradas.</p></form>
    </div>`);
  $('#pw').addEventListener('submit', async (e) => {
    e.preventDefault();
    if ($('#p1').value !== $('#p2').value) { toast('As senhas não coincidem.', 'error'); return; }
    try {
      await api.post('/auth/password', { current_password: $('#cur').value, new_password: $('#p1').value });
      await loadSession();
      e.target.reset();
      toast('Senha alterada.', 'success');
    } catch (err) { toastError(err); }
  });
}
