# Sanquim ERP — Gestão Acadêmica

Sistema web de gestão acadêmica do **Colégio Sanquim** (Mogi Mirim/SP): alunos, professores voluntários, cursos, ementas, turmas, matrículas e material didático, notas, frequência, **tutoria com preceptor e reuniões com a família**, boletim, histórico escolar, relatórios em PDF, perfis com permissão por módulo e auditoria completa.

Hospedagem: **Netlify** (site + uma Netlify Function) com banco **PostgreSQL** (Netlify Database). Não há etapa de build de front-end: é HTML, CSS e JavaScript puro, fácil de alterar.

---

## 1. Publicar no Netlify (quem administra)

1. Crie um repositório no GitHub e envie esta pasta inteira.
2. No Netlify: **Add new project → Import an existing project** → escolha o repositório.
   As configurações já vêm do `netlify.toml` (build `npm run build`, pasta `public`).
3. **Banco de dados**: crie um Postgres grátis no Neon (neon.tech) ou Supabase, copie a connection string e cadastre no Netlify como variável `DATABASE_URL` (Project configuration → Environment variables). No primeiro acesso a API cria as tabelas e carrega cursos, disciplinas com ementa, perfis e regras do Sanquim (pasta `database/migrations/`).
   - O Netlify Database exige um plano com créditos do Netlify. Se a conta não tiver, use a alternativa do item 2.
4. Abra o endereço do site. Aparece a **Configuração inicial**: crie o administrador e, se quiser, marque *Carregar dados de demonstração*.
5. (Opcional) Em **Project configuration → Environment variables**:

| Variável | Para quê |
|---|---|
| `RESEND_API_KEY` | Envia o e-mail de "Esqueci minha senha" ([resend.com](https://resend.com)). Sem ela, a secretaria gera o link em *Usuários → Acesso*. |
| `EMAIL_FROM` | Remetente, ex.: `Sanquim ERP <nao-responda@seudominio.com>` |
| `SESSION_SECRET` | 32+ caracteres. Se ausente, um segredo aleatório é criado e guardado no banco. |
| `SETUP_KEY` | Se definida, a configuração inicial exige essa chave. |

> Faça a configuração inicial logo após o primeiro deploy. Se carregar a demonstração, **desative as contas `@sanquim.demo`** em *Usuários* antes de usar dados reais.

### 2. Alternativa: outro Postgres (Neon, Supabase…)
Defina `DATABASE_URL` com a string de conexão. Na primeira requisição a API aplica as migrações sozinha (controle na tabela `_sanquim_migrations`).

### 3. Rodar no computador (sem banco nenhum)
```bash
npm install
npm run local          # http://localhost:8888  (banco PGlite salvo em ./.data)
npm run local -- --fresh   # começa do zero
npm test               # 11 testes ponta a ponta da API
```
Também funciona `netlify dev` (o Netlify CLI sobe um Postgres local; aplique as migrações com `netlify database migrations apply`).

---

## 2. Uso no dia a dia (secretaria, coordenação, professores)

| Tarefa | Onde |
|---|---|
| Cadastrar aluno (CEP preenche o endereço) | Alunos → Novo aluno |
| Matricular e controlar o material didático | Turma → aba Alunos → Matricular alunos |
| Criar turma com todas as disciplinas e professores sugeridos | Turmas → Nova turma → **Gerar pela matriz** |
| Lançar notas (Enter/setas para navegar, vírgula aceita) | Notas → turma e disciplina |
| Fazer a chamada (P / F / J) e registrar o conteúdo | Frequência → turma e disciplina |
| Registrar tutoria mensal ou reunião com a família | Tutoria e família → Registrar |
| Boletim, histórico, ata, diário, ementário, impacto social (PDF) | Relatórios |
| Encerrar o ano da turma (congela o histórico) | Turma → Encerrar turma |
| Dar acesso a professores e alunos de uma vez | Usuários → Criar acessos em lote |

**Professor** vê só as turmas em que leciona e os próprios tutorados. **Aluno/responsável** vê só o próprio boletim, histórico e as ementas.

---

## 3. O que foi pensado para o Sanquim

- **Método de educação personalizada**: cada aluno tem um preceptor; a tela *Tutoria e família* mostra quem está em dia com a tutoria mensal, atrasado ou sem preceptor, e guarda temas (família, valores, estudos, metas), metas combinadas e reuniões com a família (com opção de conteúdo sigiloso).
- **Cursos reais já cadastrados**: Fundamental II (tarde), Ensino Médio (manhã/noite), Pré-Vestibulinho ETEC (sábado), Pré-Vestibular, Empreendedorismo, História da Arte e Formação Musical, com **22 disciplinas com ementa, objetivos, conteúdo, metodologia, avaliação e bibliografia** e a matriz curricular por série.
- **Três formas de avaliação por curso**: nota + frequência (regular), acompanhamento por simulados sem reprovação (preparatórios) e certificação por frequência (cursos livres).
- **ONG**: vínculo do professor (voluntário/contratado/parceiro), aulas dadas por voluntários e o **Relatório de impacto social** para a página de Transparência; controle do material didático (o ensino é gratuito).
- **Método de UX da equipe**: questionário **SUS** em português dentro do sistema, registro das **sessões de teste moderado** (tempo, sucesso, erros por tarefa) e métricas de **telas mais usadas e erros** — o que a ficha avaliativa prevê para a análise quantitativa e qualitativa.

---

## 4. Personalizar (tudo sem mexer no código)

Em **Configurações**:
- **Identidade**: nome, logo, endereço, missão, quem assina os documentos.
- **Aparência**: todas as cores (pré-visualização ao vivo).
- **Regras acadêmicas**: média mínima, frequência mínima, recuperação, recuperação final, arredondamento, prefixo do RA, frequência da tutoria.
- **Listas de opções**: situações, turnos, áreas do conhecimento, tipos de avaliação, temas de tutoria etc.
- **Campos personalizados**: novos campos em Alunos, Professores e Turmas (texto, número, data, sim/não, lista) — aparecem no formulário, na ficha e no CSV.

Em **Cursos**: etapas (bimestres, ciclos, módulos e pesos), regras próprias e matriz curricular por série.
Em **Disciplinas**: ementa e plano de ensino (com pré-visualização e PDF).
Em **Perfis e permissões**: crie perfis e marque, por módulo, *ver / criar / editar / excluir / exportar* e o escopo *todos* ou *só os próprios*.

## 5. Personalizar no código

| Quero… | Arquivo |
|---|---|
| Adicionar um campo com coluna no banco | nova migração em `database/migrations/` (ex.: `202701100001_campo_x.sql` com `ALTER TABLE`) + o campo em `server/entities.mjs`. Formulário, lista, filtro e auditoria se ajustam sozinhos. |
| Mudar como a média é calculada | `server/grading.mjs` (classe `GradeCalculator`) |
| Criar um módulo de permissão | `server/permissions.mjs` (aparece na matriz de perfis) |
| Nova tela | arquivo em `public/js/pages/` + rota em `public/js/app.js` |
| Novo relatório em PDF | `public/js/pages/reports.js` (função `createPdf`) e a consulta em `server/services/insights.mjs` |
| Valores padrão de uma instalação nova | `server/defaults.mjs` e `scripts/seed-data.mjs` (rode `npm run gen:seed` **antes** do primeiro deploy) |

Regra de ouro das migrações: **nunca edite uma migração que já rodou em produção**; crie outra com número maior.

---

## 6. Segurança e auditoria

- Senhas com **scrypt**; sessão em cookie **HttpOnly + SameSite=Strict**; proteção **CSRF**; sessão invalidada ao trocar senha, desativar ou mudar perfil.
- Bloqueio após tentativas erradas (por usuário e por IP); senha temporária obriga a criar senha pessoal.
- O perfil Administrador é protegido e o sistema impede remover o último administrador.
- **Auditoria de tudo**: logins (inclusive falhos), criação/edição/exclusão com **antes e depois**, lançamento de notas nota a nota, chamadas, encerramento de turma, exportações/PDFs, acessos negados, erros e — opcionalmente — consultas a ficha, boletim e histórico (LGPD).
- CSP e cabeçalhos de segurança no `netlify.toml`; bibliotecas servidas localmente (sem CDN).

## 7. Estrutura

```
database/migrations/   SQL do banco (aplicado no deploy)
netlify/functions/api.mjs      Netlify Function que atende /api/*
server/                        API: rotas, autenticação, permissões, auditoria, cálculo de notas, serviços
public/                        Front-end (HTML, CSS, JS em módulos) e bibliotecas locais
scripts/                       servidor local, geração de seed e de ícones
tests/                         testes ponta a ponta da API (node --test)
```

### Observação sobre a ficha avaliativa
A ficha prevê **MySQL** (RNF002). O Netlify oferece Postgres nativo, por isso o projeto usa PostgreSQL. Todo o SQL está isolado em `server/` e nas migrações; o modelo de dados é o mesmo e pode ser apresentado como modelo relacional normalizado.
