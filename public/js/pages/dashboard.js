// Painel inicial: muda conforme o perfil (gestão, professor ou aluno).
import { html, mount } from '../core/dom.js';
import { api } from '../core/api.js';
import { store, can, listLabel, listItems, settings, school } from '../core/store.js';
import { ic, kpi, bars, badge, emptyState, pageHeader } from '../core/ui.js';
import { fmtGrade, fmtPct, fmtInt, fmtDate, fmtDateTime, greeting, fmtMoney } from '../core/format.js';

const sum = (arr, k = 'n') => arr.reduce((a, b) => a + Number(b[k] || 0), 0);
const byKey = (arr, key, val) => arr.find((x) => x[key] === val)?.n || 0;

function donut(parts, center, label) {
  const total = parts.reduce((a, p) => a + p.value, 0) || 1;
  let acc = 0;
  const stops = parts.map((p) => { const from = (acc / total) * 100; acc += p.value; return `${p.color} ${from}% ${(acc / total) * 100}%`; }).join(', ');
  return html`<div class="donut" style="background:conic-gradient(${stops})"><div><b>${center}</b><span class="xs muted">${label}</span></div></div>
    <div class="legend mt-2">${parts.map((p) => html`<div><span><i style="background:${p.color}"></i>${p.label}</span><b>${fmtInt(p.value)} <span class="muted xs">(${Math.round((p.value / total) * 100)}%)</span></b></div>`)}</div>`;
}

function staffSection(d) {
  const s = d.staff;
  const active = byKey(s.students, 'status', 'ativo');
  const openClasses = byKey(s.classes, 'status', 'aberta');
  const teachersTotal = sum(s.teachers);
  const vol = byKey(s.teachers, 'bond', 'voluntario');
  const matPend = s.material.filter((m) => ['pendente', 'parcial'].includes(m.material_status)).reduce((a, m) => a + m.n, 0);
  const matTotal = sum(s.material);
  const t = s.tutoring;
  const toneColors = { voluntario: 'var(--primary)', contratado: 'var(--accent)', parceiro: '#C8A99B' };
  return html`
    <div class="grid grid-4 mb-3">
      ${kpi({ label: 'Alunos ativos', value: fmtInt(active), sub: `${fmtInt(sum(s.byCourse))} matriculados em ${d.year?.name || '—'}`, iconName: 'users', href: '/alunos' })}
      ${kpi({ label: 'Turmas abertas', value: fmtInt(openClasses), sub: `${s.byCourse.filter((c) => c.n).length} cursos com alunos`, iconName: 'school', tone: 'teal', href: '/turmas' })}
      ${kpi({ label: 'Professores', value: fmtInt(teachersTotal), sub: `${fmtInt(vol)} voluntários`, iconName: 'graduation-cap', tone: 'yellow', href: '/professores' })}
      ${kpi({ label: 'Atenção acadêmica', value: fmtInt(s.risk_students), sub: 'alunos com nota ou frequência em risco', iconName: 'triangle-alert', tone: 'red' })}
    </div>
    <div class="grid grid-3 mb-3">
      <div class="card span-2"><div class="card-head"><div><h3>Alunos por curso</h3><p>Ano letivo ${d.year?.name || '—'}</p></div></div>
        ${s.byCourse.length ? bars(s.byCourse.map((c) => ({ label: c.name, value: c.n, color: c.color })), { valueLabel: (v) => `${fmtInt(v)} aluno(s)` }) : emptyState('Sem matrículas')}
        ${s.byShift.length ? html`<div class="row mt-3 small muted">${s.byShift.map((x) => html`<span class="badge gray">${x.shift}: ${x.n}</span>`)}</div>` : ''}
      </div>
      <div class="card"><div class="card-head"><div><h3>Equipe docente</h3><p>Professores ativos por vínculo</p></div></div>
        ${teachersTotal ? donut(s.teachers.map((x) => ({ label: listLabel('teacher_bond', x.bond), value: x.n, color: toneColors[x.bond] || '#999' })), teachersTotal, 'professores') : emptyState('Nenhum professor')}
      </div>
    </div>
    <div class="grid grid-3 mb-3">
      <div class="card span-2 pad-0"><div class="card-head" style="padding:20px 20px 0"><div><h3>Alunos em atenção</h3><p>Abaixo da média (${fmtGrade(settings().academic?.min_grade)}) ou com frequência baixa, nas turmas abertas</p></div>
          ${can('relatorios') ? html`<a class="btn btn-ghost btn-sm" href="#/relatorios">Relatórios ${ic('chevron-right', 'sm')}</a>` : ''}</div>
        ${s.risk.length ? html`<div class="table-wrap" style="max-height:340px;overflow:auto"><table class="table responsive compact"><thead><tr><th>Aluno</th><th>Turma</th><th>Disciplina</th><th>Média</th><th>Freq.</th><th>Situação</th></tr></thead>
          <tbody>${s.risk.slice(0, 25).map((r) => html`<tr><td data-label="Aluno"><a href="#/alunos/${r.student_id}">${r.student}</a></td><td data-label="Turma">${r.class_name}</td><td data-label="Disciplina">${r.subject}</td>
            <td data-label="Média"><span class="grade ${r.average !== null && r.average < settings().academic?.min_grade ? 'low' : ''}">${fmtGrade(r.average)}</span></td><td data-label="Freq.">${fmtPct(r.attendance)}</td><td data-label="Situação">${badge(r.situation_label, r.tone)}</td></tr>`)}</tbody></table></div>`
          : emptyState('Nenhum aluno em risco', 'Todas as médias e frequências estão dentro do esperado.')}
      </div>
      <div class="stack">
        ${t ? html`<a class="card" href="#/tutoria" style="display:block;color:inherit"><div class="card-head" style="margin-bottom:10px"><div><h3>Tutoria mensal</h3><p>Acompanhamento individual com preceptor</p></div>${ic('heart-handshake')}</div>
          ${bars([
            { label: 'Em dia', value: t.em_dia, color: 'var(--success)' },
            { label: 'Atrasada', value: t.atrasada, color: 'var(--warning)' },
            { label: 'Nunca atendidos', value: t.nunca, color: 'var(--danger)' },
            { label: 'Sem preceptor', value: t.sem_preceptor, color: '#C8A99B' },
          ], { max: t.total || 1 })}</a>` : ''}
        ${can('matriculas') ? html`<a class="card" href="#/matriculas?material_status=pendente" style="display:block;color:inherit"><div class="kpi"><div><div class="lbl">Material didático</div>
          <div class="val">${fmtInt(matPend)}</div><div class="sub">matrícula(s) com pagamento pendente ou parcial, de ${fmtInt(matTotal)}</div></div><div class="ico yellow">${ic('book-marked', 'lg')}</div></div></a>` : ''}
      </div>
    </div>
    <div class="grid grid-3 mb-3">
      <div class="card"><div class="card-head"><div><h3>Aniversariantes do mês</h3><p>Alunos ativos</p></div>${ic('cake')}</div>
        ${s.birthdays.length ? html`<div class="list">${s.birthdays.slice(0, 8).map((b) => html`<a class="list-link" href="#/alunos/${b.id}"><span class="badge yellow">${fmtDate(b.birth_date).slice(0, 5)}</span><span class="grow"><b>${b.name}</b></span></a>`)}</div>` : html`<p class="muted small">Ninguém faz aniversário este mês.</p>`}
      </div>
      ${d.activity ? html`<div class="card"><div class="card-head"><div><h3>Atividade recente</h3><p>Últimos registros da auditoria</p></div><a class="btn btn-ghost btn-sm" href="#/auditoria">Ver tudo</a></div>
        <div class="list">${d.activity.map((a) => html`<div><span class="avatar" style="width:30px;height:30px;font-size:11px;border:0">${(a.user_name || '?').slice(0, 1)}</span><span class="grow"><b>${a.summary || a.action}</b><span>${a.user_name || 'Sistema'} · ${fmtDateTime(a.at)}</span></span></div>`)}</div></div>` : ''}
      <div class="card"><h3>Atalhos</h3><p class="muted small mb-2">Tarefas mais usadas</p><div class="stack" style="--gap:8px">
        ${can('alunos', 'criar') ? html`<a class="btn btn-secondary btn-block" href="#/alunos/novo">${ic('user-plus')}Cadastrar aluno</a>` : ''}
        ${can('turmas', 'criar') ? html`<a class="btn btn-secondary btn-block" href="#/turmas/nova">${ic('school')}Nova turma</a>` : ''}
        ${can('notas') ? html`<a class="btn btn-secondary btn-block" href="#/notas">${ic('notebook-pen')}Lançar notas</a>` : ''}
        ${can('relatorios') ? html`<a class="btn btn-secondary btn-block" href="#/relatorios">${ic('file-down')}Gerar relatório em PDF</a>` : ''}
      </div></div>
    </div>`;
}

function teacherSection(t) {
  const days = t.tutoring_days;
  const late = (d) => !d || (Date.now() - new Date(`${d}T12:00:00`)) / 86400000 > days;
  return html`<div class="grid grid-3 mb-3">
    <div class="card span-2 pad-0"><div class="card-head" style="padding:20px 20px 0"><div><h3>Minhas turmas e disciplinas</h3><p>Lance notas e registre a frequência</p></div></div>
      ${t.classSubjects.length ? html`<div class="table-wrap"><table class="table responsive"><thead><tr><th>Turma</th><th>Disciplina</th><th>Alunos</th><th>Última aula</th><th></th></tr></thead><tbody>
        ${t.classSubjects.map((c) => html`<tr><td data-label="Turma"><b>${c.class_name}</b></td><td data-label="Disciplina">${c.subject_name}</td><td data-label="Alunos">${c.students}</td><td data-label="Última aula">${fmtDate(c.last_lesson)}</td>
          <td class="actions">${can('notas') ? html`<a class="btn btn-secondary btn-sm" href="#/notas/${c.id}">${ic('notebook-pen', 'sm')}Notas</a>` : ''} ${can('frequencia') ? html`<a class="btn btn-secondary btn-sm" href="#/frequencia/${c.id}">${ic('calendar-check', 'sm')}Chamada</a>` : ''}</td></tr>`)}</tbody></table></div>`
        : emptyState('Nenhuma disciplina atribuída', 'Peça à coordenação para vincular você às turmas.')}
    </div>
    <div class="card"><div class="card-head"><div><h3>Meus tutorados</h3><p>Tutoria individual a cada ${days} dias</p></div>${can('tutoria') ? html`<a class="btn btn-ghost btn-sm" href="#/tutoria">Abrir</a>` : ''}</div>
      ${t.tutees.length ? html`<div class="list">${t.tutees.map((s) => html`<div><span class="grow"><b>${s.name}</b><span>Última: ${fmtDate(s.last_tutoring)}${s.next_date ? ` · Próxima: ${fmtDate(s.next_date)}` : ''}</span></span>${late(s.last_tutoring) ? badge('Pendente', 'yellow') : badge('Em dia', 'green')}</div>`)}</div>`
        : html`<p class="muted small">Você não é preceptor(a) de nenhum aluno.</p>`}
    </div></div>`;
}

function studentSection(d) {
  return html`${d.student?.preceptor_name ? html`<div class="alert info mb-3">${ic('heart-handshake')}<div>Seu(sua) preceptor(a) é <b>${d.student.preceptor_name}</b>.${d.next_tutoring ? html` Próxima tutoria: <b>${fmtDate(d.next_tutoring)}</b>.` : ''}</div></div>` : ''}
    ${d.mine.length ? d.mine.map((m) => html`<div class="card mb-3">
      <div class="card-head"><div><h3>${m.class_name}</h3><p>${m.course_name}</p></div>${badge(m.overall.label, m.overall.tone)}</div>
      <div class="grid grid-3 mb-2">
        ${m.mode !== 'frequencia' ? kpi({ label: 'Média geral', value: fmtGrade(m.average), sub: m.mode === 'acompanhamento' ? 'Média dos simulados' : `Mínimo para aprovação: ${fmtGrade(m.min_grade)}`, iconName: 'award', tone: 'teal' }) : ''}
        ${kpi({ label: 'Frequência', value: fmtPct(m.attendance), sub: `Mínimo: ${fmtPct(m.min_attendance)}`, iconName: 'calendar-check', tone: m.attendance !== null && m.attendance < m.min_attendance ? 'red' : '' })}
        <div class="card row center" style="justify-content:center"><a class="btn btn-primary" href="#/boletim/${m.enrollment_id}">${ic('file-text')}Ver boletim completo</a></div>
      </div>
      <div class="table-wrap"><table class="table responsive compact"><thead><tr><th>Disciplina</th><th>Professor(a)</th><th>Média</th><th>Frequência</th><th>Situação</th></tr></thead><tbody>
        ${m.subjects.map((s) => html`<tr><td data-label="Disciplina"><b>${s.name}</b></td><td data-label="Professor(a)">${s.teacher || '—'}</td><td data-label="Média"><span class="grade ${s.average !== null && s.average < m.min_grade && m.mode === 'nota_frequencia' ? 'low' : ''}">${fmtGrade(s.average)}</span></td><td data-label="Frequência">${fmtPct(s.attendance)}</td><td data-label="Situação">${badge(s.situation_label, s.tone)}</td></tr>`)}
      </tbody></table></div></div>`) : emptyState('Nenhuma matrícula neste ano', 'Quando você for matriculado(a), suas notas aparecerão aqui.')}`;
}

export default async function dashboard(view) {
  const d = await api.get('/dashboard');
  const first = store.user.name.split(' ')[0];
  mount(view, html`
    ${pageHeader({
      title: html`${greeting()}, ${first}! ${ic('sun')}`,
      subtitle: `${d.staff ? `Resumo da gestão acadêmica do ${school().name || 'Sanquim'}` : d.mine ? 'Acompanhe suas notas, frequência e situação.' : 'Suas turmas, lançamentos e tutorados.'} · Ano letivo ${d.year?.name || '—'}`,
      actions: can('alunos', 'criar') ? html`<a class="btn btn-primary" href="#/alunos/novo">${ic('user-plus')}Nova matrícula</a>` : '',
    })}
    ${d.mine ? studentSection(d) : ''}
    ${d.teacher ? teacherSection(d.teacher) : ''}
    ${d.staff ? staffSection(d) : ''}
    ${!d.mine && !d.teacher && !d.staff ? emptyState('Bem-vindo(a)!', 'Use o menu ao lado para acessar as áreas liberadas para o seu perfil.') : ''}
  `);
}

export { listItems };
