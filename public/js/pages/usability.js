// Usabilidade: questionário SUS, sessões de teste moderado e métricas de uso.
// Atende ao método da equipe: Teste de Usabilidade + SUS + métricas (tempo, sucesso, erros, uso).
import { html, mount, on } from '../core/dom.js';
import { api } from '../core/api.js';
import { go } from '../core/router.js';
import { can } from '../core/store.js';
import { ic, toast, toastError, pageHeader, badge, tabsHtml, emptyState, loading, bars, kpi, downloadFile, toCSV } from '../core/ui.js';
import { fmtNum, fmtDateTime, fmtInt } from '../core/format.js';
import { entityTable, entityModal } from './entity.js';

export const SUS_QUESTIONS = [
  'Eu acho que gostaria de usar este sistema com frequência.',
  'Eu achei o sistema desnecessariamente complexo.',
  'Eu achei o sistema fácil de usar.',
  'Eu acho que precisaria da ajuda de uma pessoa com conhecimentos técnicos para usar o sistema.',
  'Eu achei que as várias funções do sistema estão bem integradas.',
  'Eu achei que o sistema apresenta muita inconsistência.',
  'Eu imagino que as pessoas aprenderão a usar este sistema rapidamente.',
  'Eu achei o sistema atrapalhado de usar.',
  'Eu me senti confiante ao usar o sistema.',
  'Eu precisei aprender várias coisas novas antes de conseguir usar o sistema.',
];

// ---------------------------------------------------------------------------
export async function susPage(view) {
  const last = await api.get('/sus/mine').catch(() => null);
  mount(view, html`
    ${pageHeader({ title: 'Avaliar o sistema', subtitle: 'Questionário SUS (System Usability Scale): 10 frases, de 1 (discordo totalmente) a 5 (concordo totalmente). Leva menos de 2 minutos e ajuda a melhorar o Sanquim ERP.' })}
    ${last ? html`<div class="alert info mb-2">${ic('info')}<div>Você já respondeu em ${fmtDateTime(last.created_at)}. Pode responder de novo se quiser registrar uma nova impressão.</div></div>` : ''}
    <form class="card" id="sus" style="max-width:860px">
      ${SUS_QUESTIONS.map((q, i) => html`<fieldset style="border:0;padding:0;margin:0 0 18px"><legend style="font-weight:600;color:var(--brown);margin-bottom:8px">${i + 1}. ${q}</legend>
        <div class="likert">${[1, 2, 3, 4, 5].map((v) => html`<label><input type="radio" name="q${i}" value="${v}" required>${v}</label>`)}</div>
        <div class="row between xs muted mt-1"><span>Discordo totalmente</span><span>Concordo totalmente</span></div></fieldset>`)}
      <div class="field"><label for="comment">Comentário (opcional)</label><textarea class="textarea" id="comment" placeholder="O que foi mais difícil? O que você mudaria?"></textarea></div>
      <div class="row end mt-2"><button class="btn btn-primary" type="submit">${ic('send')}Enviar avaliação</button></div>
    </form>`);
  view.querySelector('#sus').addEventListener('submit', async (e) => {
    e.preventDefault();
    const answers = SUS_QUESTIONS.map((_, i) => Number(view.querySelector(`[name=q${i}]:checked`)?.value || 0));
    const missing = answers.findIndex((a) => !a);
    if (missing >= 0) { toast(`Responda a pergunta ${missing + 1}.`, 'warn'); view.querySelector(`[name=q${missing}]`).focus(); return; }
    try {
      const r = await api.post('/sus', { answers, comment: view.querySelector('#comment').value });
      toast(`Obrigado! Sua nota de usabilidade: ${fmtNum(r.score, 1)} (${r.grade.label}).`, 'success', 7000);
      go('/painel');
    } catch (err) { toastError(err); }
  });
}

// ---------------------------------------------------------------------------
export async function usabilityPage(view, { query }) {
  let tab = query.aba || 'sus';
  mount(view, html`
    ${pageHeader({ title: 'Usabilidade', subtitle: 'Resultados do questionário SUS, registro das sessões de teste moderado (tempo, sucesso e erros por tarefa) e métricas de uso das telas.',
      actions: html`<a class="btn btn-secondary" href="#/avaliar">${ic('smile')}Responder o SUS</a>` })}
    <div data-tabs></div><div data-panel>${loading()}</div>`);
  const tabsEl = view.querySelector('[data-tabs]');
  const panel = view.querySelector('[data-panel]');
  let data = await api.get('/usability/summary');
  let sessionsTable = null;
  const render = async () => {
    tabsEl.innerHTML = String(tabsHtml([{ key: 'sus', label: 'Questionário SUS', icon: 'smile', count: data.sus.n }, { key: 'testes', label: 'Sessões de teste', icon: 'timer' }, { key: 'uso', label: 'Uso do sistema', icon: 'activity' }], tab));
    if (tab === 'sus') {
      const s = data.sus;
      mount(panel, html`<div class="grid grid-4 mb-3">
          ${kpi({ label: 'Escore SUS médio', value: s.n ? fmtNum(s.avg, 1) : '—', sub: s.grade ? `${s.grade.label} (referência: 68)` : 'Sem respostas ainda', iconName: 'gauge', tone: s.avg >= 68 ? 'teal' : 'yellow' })}
          ${kpi({ label: 'Respostas', value: fmtInt(s.n), iconName: 'users' })}
          ${kpi({ label: 'Menor escore', value: s.n ? fmtNum(s.min, 1) : '—', iconName: 'trending-up', tone: 'red' })}
          ${kpi({ label: 'Maior escore', value: s.n ? fmtNum(s.max, 1) : '—', iconName: 'award', tone: 'teal' })}</div>
        <div class="grid grid-2 mb-3">
          <div class="card"><h3 class="mb-2">Escore por perfil</h3>${data.byRole.length ? bars(data.byRole.map((r) => ({ label: `${r.role} (${r.n})`, value: Number(r.avg), color: Number(r.avg) >= 68 ? 'var(--primary)' : 'var(--warning)' })), { max: 100, valueLabel: (v) => fmtNum(v, 1) }) : emptyState('Sem respostas')}</div>
          <div class="card"><h3 class="mb-1">Média por pergunta</h3><p class="small muted mb-2">Perguntas ímpares: quanto maior, melhor. Pares: quanto menor, melhor.</p>
            ${data.questions.length ? html`<table class="table compact"><tbody>${data.questions.map((q) => { const good = q.q % 2 === 1 ? q.avg >= 4 : q.avg <= 2; return html`<tr><td class="small">${q.q}. ${SUS_QUESTIONS[q.q - 1]}</td><td class="right"><span class="badge ${good ? 'green' : 'yellow'}">${fmtNum(q.avg, 2)}</span></td></tr>`; })}</tbody></table>` : emptyState('Sem respostas')}</div></div>
        <div class="card"><h3 class="mb-2">Comentários recentes</h3>${data.comments.length ? html`<div class="list">${data.comments.map((c) => html`<div><span class="badge ${c.score >= 68 ? 'green' : 'yellow'}">${fmtNum(c.score, 0)}</span><span class="grow"><b>“${c.comment}”</b><span>${c.role_name || '—'} · ${fmtDateTime(c.created_at)}</span></span></div>`)}</div>` : html`<p class="muted small">Nenhum comentário ainda.</p>`}</div>`);
    } else if (tab === 'testes') {
      mount(panel, html`<div class="card pad-0 mb-3"><div class="card-head" style="padding:18px 20px 0"><div><h3>Métricas por tarefa</h3><p>Taxa de sucesso, tempo médio e erros (testes moderados)</p></div>
          <div class="row">${can('usabilidade', 'exportar') ? html`<button class="btn btn-secondary btn-sm" data-csv>${ic('download', 'sm')}CSV</button>` : ''}${can('usabilidade', 'criar') ? html`<button class="btn btn-primary btn-sm" data-new-session>${ic('plus', 'sm')}Registrar sessão</button>` : ''}</div></div>
        ${data.tasks.length ? html`<div class="table-wrap"><table class="table responsive"><thead><tr><th>Tarefa</th><th>Participantes</th><th>Taxa de sucesso</th><th>Tempo médio</th><th>Erros (média)</th></tr></thead><tbody>
          ${data.tasks.map((t) => html`<tr><td data-label="Tarefa" class="strong">${t.task}</td><td data-label="Participantes">${t.n}</td><td data-label="Sucesso">${badge(`${fmtNum(t.success_rate, 0)}%`, t.success_rate >= 80 ? 'green' : t.success_rate >= 50 ? 'yellow' : 'red')}</td>
            <td data-label="Tempo médio">${t.avg_seconds !== null ? `${Math.floor(t.avg_seconds / 60)}min ${String(t.avg_seconds % 60).padStart(2, '0')}s` : '—'}</td><td data-label="Erros">${fmtNum(t.avg_errors, 1)}</td></tr>`)}</tbody></table></div>` : emptyState('Nenhuma sessão registrada', 'Durante o teste moderado, registre cada tarefa executada por participante.')}</div>
        <h3 class="mb-2">Sessões registradas</h3><div data-t></div>`);
      sessionsTable = await entityTable(panel.querySelector('[data-t]'), 'usability_sessions', { persist: false });
    } else {
      mount(panel, html`<div class="grid grid-2">
        <div class="card"><h3 class="mb-1">Telas mais usadas</h3><p class="small muted mb-2">Últimos 30 dias (visualizações e usuários distintos)</p>
          ${data.routes.length ? bars(data.routes.map((r) => ({ label: r.route, value: r.views })), { valueLabel: (v, i) => `${fmtInt(v)} · ${i.users} usuário(s)` }) : emptyState('Sem dados ainda')}</div>
        <div class="card"><h3 class="mb-1">Erros na interface</h3><p class="small muted mb-2">Erros de JavaScript capturados nos navegadores dos usuários</p>
          ${data.errors.length ? html`<div class="list">${data.errors.map((e) => html`<div><span class="badge red">${e.role_name || '—'}</span><span class="grow"><b class="small">${e.detail}</b><span>${e.route} · ${fmtDateTime(e.at)}</span></span></div>`)}</div>` : html`<p class="muted small">Nenhum erro registrado. 🎉</p>`}</div></div>`);
    }
  };
  on(view, 'click', '[data-tab]', (e, b) => { tab = b.dataset.tab; render(); });
  on(panel, 'click', '[data-new-session]', async () => { if (await entityModal('usability_sessions', { values: { session_date: new Date().toISOString().slice(0, 10), success: true, errors: 0 } })) { data = await api.get('/usability/summary'); render(); } });
  on(panel, 'click', '[data-csv]', async () => {
    const r = await api.get('/e/usability_sessions', { size: 2000, export: 1 });
    downloadFile('sessoes-de-teste.csv', toCSV(r.rows, [{ key: 'session_date', label: 'Data' }, { key: 'participant', label: 'Participante' }, { key: 'profile', label: 'Perfil' }, { key: 'task', label: 'Tarefa' }, { key: 'duration_seconds', label: 'Tempo (s)' }, { label: 'Sucesso', value: (x) => (x.success ? 'sim' : 'não') }, { key: 'errors', label: 'Erros' }, { key: 'notes', label: 'Observações' }]), 'text/csv;charset=utf-8');
  });
  render();
  return () => sessionsTable;
}
