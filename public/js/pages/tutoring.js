// Tutoria e família: o método do Sanquim (preceptor, tutoria mensal, reunião com a família).
import { html, mount, on } from '../core/dom.js';
import { api } from '../core/api.js';
import { can, scope, options } from '../core/store.js';
import { ic, pageHeader, badge, tabsHtml, emptyState, loading, errorState } from '../core/ui.js';
import { fmtDate, today } from '../core/format.js';
import { entityTable, entityModal } from './entity.js';
import { showTutoring } from './people.js';

const STATES = {
  em_dia: { label: 'Em dia', tone: 'green' },
  atrasada: { label: 'Tutoria atrasada', tone: 'yellow' },
  nunca: { label: 'Sem tutoria ainda', tone: 'red' },
  sem_preceptor: { label: 'Sem preceptor', tone: 'gray' },
};

export async function tutoringPage(view, { query }) {
  let tab = query.aba || 'acompanhamento';
  let filter = query.situacao || '';
  const all = scope('tutoria') === 'todos';
  const [preceptors, courses] = await Promise.all([all ? options('teachers') : [], options('courses').catch(() => [])]);
  mount(view, html`
    ${pageHeader({
      title: 'Tutoria e família',
      subtitle: 'Educação personalizada: cada aluno tem um(a) preceptor(a), tutoria individual mensal (família, valores, dificuldades de estudo e metas) e reuniões periódicas com a família.',
      actions: can('tutoria', 'criar') ? html`<button class="btn btn-primary" data-new>${ic('plus')}Registrar encontro</button>` : '',
    })}
    <div data-tabs></div><div data-panel></div>`);
  const panel = view.querySelector('[data-panel]');
  let table = null;

  const render = async () => {
    view.querySelector('[data-tabs]').innerHTML = String(tabsHtml([{ key: 'acompanhamento', label: 'Acompanhamento', icon: 'heart-handshake' }, { key: 'registros', label: 'Registros', icon: 'list' }], tab));
    if (tab === 'registros') {
      mount(panel, '<div data-t></div>');
      table = await entityTable(panel.querySelector('[data-t]'), 'tutoring_sessions', { onRow: (row) => showTutoring(row).then(() => table.reload()) });
      return;
    }
    mount(panel, html`<div class="card pad-0"><div class="toolbar">
        ${all ? html`<select class="select" data-f="preceptor_id"><option value="">Preceptor(a): todos</option>${preceptors.map((p) => html`<option value="${p.id}">${p.label}</option>`)}</select>` : ''}
        <select class="select" data-f="course_id"><option value="">Curso: todos</option>${courses.map((c) => html`<option value="${c.id}">${c.label}</option>`)}</select>
        <div class="row" data-states></div></div><div data-body>${loading()}</div></div>`);
    load();
  };

  const load = async () => {
    const body = panel.querySelector('[data-body]');
    const q = {};
    panel.querySelectorAll('[data-f]').forEach((s) => { if (s.value) q[s.dataset.f] = s.value; });
    let r;
    try { r = await api.get('/tutoring/overview', q); } catch (e) { mount(body, errorState(e)); return; }
    const st = r.stats;
    panel.querySelector('[data-states]').innerHTML = String(html`${[['', `Todos (${st.total})`], ['em_dia', `Em dia (${st.em_dia})`], ['atrasada', `Atrasadas (${st.atrasada})`], ['nunca', `Sem tutoria (${st.nunca})`], ...(all ? [['sem_preceptor', `Sem preceptor (${st.sem_preceptor})`]] : [])]
      .map(([k, l]) => html`<button class="btn btn-sm ${filter === k ? 'btn-primary' : 'btn-ghost'}" data-state="${k}">${l}</button>`)}`);
    const rows = r.rows.filter((x) => !filter || x.state === filter);
    mount(body, rows.length ? html`<div class="table-wrap"><table class="table responsive"><thead><tr><th>Aluno</th><th>Turma</th><th>Preceptor(a)</th><th>Última tutoria</th><th>Reunião com família</th><th>Próximo encontro</th><th>Situação</th><th></th></tr></thead><tbody>
      ${rows.map((x) => html`<tr><td data-label="Aluno">${can('alunos') ? html`<a class="strong" href="#/alunos/${x.id}?aba=tutoria">${x.name}</a>` : html`<b>${x.name}</b>`}</td>
        <td data-label="Turma">${x.classes || '—'}</td><td data-label="Preceptor(a)">${x.preceptor_name || '—'}</td>
        <td data-label="Última tutoria">${fmtDate(x.last_tutoring)}${x.days_since !== undefined ? html` <span class="xs muted">(${x.days_since} dias)</span>` : ''}</td>
        <td data-label="Reunião com família">${fmtDate(x.last_family)}</td><td data-label="Próximo encontro">${fmtDate(x.next_date)}</td>
        <td data-label="Situação">${badge(STATES[x.state].label, STATES[x.state].tone)}</td>
        <td class="actions">${can('tutoria', 'criar') && x.preceptor_id ? html`<button class="btn btn-secondary btn-sm" data-reg="${x.id}">${ic('plus', 'sm')}Registrar</button>` : ''}</td></tr>`)}
    </tbody></table></div><div class="pager"><span>Frequência esperada: uma tutoria a cada ${r.frequency_days} dias (ajuste em Configurações).</span></div>`
      : emptyState(filter ? 'Ninguém nesta situação' : 'Nenhum tutorado', all ? 'Defina o preceptor de cada aluno na ficha do aluno.' : 'Você ainda não é preceptor(a) de nenhum aluno.'));
  };

  on(view, 'click', '[data-tab]', (e, b) => { tab = b.dataset.tab; render(); });
  on(view, 'change', '[data-f]', () => load());
  on(view, 'click', '[data-state]', (e, b) => { filter = b.dataset.state; load(); });
  on(view, 'click', '[data-reg]', async (e, b) => {
    if (await entityModal('tutoring_sessions', { values: { student_id: Number(b.dataset.reg), session_date: today(), kind: 'tutoria' } })) load();
  });
  on(view, 'click', '[data-new]', async () => {
    if (await entityModal('tutoring_sessions', { values: { session_date: today(), kind: 'tutoria' } })) { if (tab === 'registros') table?.reload(); else load(); }
  });
  render();
}
