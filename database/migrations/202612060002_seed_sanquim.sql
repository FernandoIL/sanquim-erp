-- Gerado por scripts/gen-seed-sql.mjs — dados iniciais do Colégio Sanquim.
-- Não edite depois do deploy: ajuste pelas telas do sistema.

INSERT INTO settings (key, value) VALUES ('school', '{"name":"Colégio Sanquim","short_name":"Sanquim","system_name":"Sanquim ERP","legal_name":"ONG Sanquim","cnpj":"","address":"Praça Duque de Caxias, 169 – Centro","city":"Mogi Mirim","state":"SP","phones":"(19) 99391-0500 · (19) 3549-6712","whatsapp":"5519993910500","email":"","site":"https://sanquim.com","instagram":"@colegiosanquim","mission":"Transformar vidas por meio da educação e do conhecimento.","motto":"Educação que transforma oportunidades.","director":"","secretary":"","logo":"/img/logo.png"}'::jsonb) ON CONFLICT (key) DO NOTHING;
INSERT INTO settings (key, value) VALUES ('theme', '{"primary":"#2C7A7A","primary_hover":"#379090","accent":"#FFC544","accent_strong":"#FFBF1A","turquoise":"#00BFB0","brown":"#3E3632","ink":"#232323","rose":"#FFF3F3"}'::jsonb) ON CONFLICT (key) DO NOTHING;
INSERT INTO settings (key, value) VALUES ('academic', '{"grade_max":10,"min_grade":6,"min_attendance":75,"decimals":1,"rounding":"decimal","recovery_rule":"substitui_se_maior","final_exam":true,"final_exam_min_average":3,"final_exam_pass_grade":5,"justified_absence_counts":false,"ra_prefix":"SQ","ra_digits":5,"tutoring_frequency_days":30}'::jsonb) ON CONFLICT (key) DO NOTHING;
INSERT INTO settings (key, value) VALUES ('security', '{"session_hours":12,"max_failed_logins":5,"lock_minutes":15,"password_min":8,"audit_reads":true,"reset_token_minutes":60}'::jsonb) ON CONFLICT (key) DO NOTHING;
INSERT INTO settings (key, value) VALUES ('email', '{"from":"Sanquim ERP <nao-responda@sanquim.com>","reply_to":""}'::jsonb) ON CONFLICT (key) DO NOTHING;
INSERT INTO settings (key, value) VALUES ('lists', '{"student_status":[{"value":"ativo","label":"Ativo","color":"green"},{"value":"pre_matricula","label":"Pré-matrícula","color":"yellow"},{"value":"trancado","label":"Trancado","color":"gray"},{"value":"transferido","label":"Transferido","color":"gray"},{"value":"desistente","label":"Desistente","color":"red"},{"value":"concluido","label":"Concluído","color":"teal"}],"enrollment_status":[{"value":"cursando","label":"Cursando","color":"teal"},{"value":"aprovado","label":"Aprovado","color":"green"},{"value":"recuperacao","label":"Em recuperação","color":"yellow"},{"value":"reprovado","label":"Reprovado","color":"red"},{"value":"concluido","label":"Concluído","color":"green"},{"value":"transferido","label":"Transferido","color":"gray"},{"value":"desistente","label":"Desistente","color":"red"}],"material_status":[{"value":"pendente","label":"Pendente","color":"yellow"},{"value":"parcial","label":"Pago parcialmente","color":"yellow"},{"value":"pago","label":"Pago","color":"green"},{"value":"isento","label":"Isento","color":"teal"}],"teacher_bond":[{"value":"voluntario","label":"Voluntário","color":"teal"},{"value":"contratado","label":"Contratado","color":"yellow"},{"value":"parceiro","label":"Parceiro / convênio","color":"gray"}],"course_kind":[{"value":"regular","label":"Ensino regular"},{"value":"preparatorio","label":"Curso preparatório"},{"value":"livre","label":"Curso livre / cultural"}],"grading_mode":[{"value":"nota_frequencia","label":"Aprovação por nota e frequência"},{"value":"frequencia","label":"Certificação por frequência"},{"value":"acompanhamento","label":"Acompanhamento (simulados, sem reprovação)"}],"shifts":[{"value":"Manhã","label":"Manhã"},{"value":"Tarde","label":"Tarde"},{"value":"Noite","label":"Noite"},{"value":"Sábado","label":"Sábado"}],"knowledge_areas":[{"value":"Linguagens","label":"Linguagens e suas Tecnologias"},{"value":"Matemática","label":"Matemática e suas Tecnologias"},{"value":"Ciências da Natureza","label":"Ciências da Natureza"},{"value":"Ciências Humanas","label":"Ciências Humanas e Sociais"},{"value":"Formação Humana","label":"Formação Humana e Projeto de Vida"},{"value":"Arte e Cultura","label":"Arte e Cultura"},{"value":"Empreendedorismo","label":"Empreendedorismo e Trabalho"}],"assessment_kinds":[{"value":"prova","label":"Prova"},{"value":"trabalho","label":"Trabalho / projeto"},{"value":"simulado","label":"Simulado"},{"value":"redacao","label":"Redação"},{"value":"participacao","label":"Participação"},{"value":"recuperacao","label":"Recuperação"}],"tutoring_kinds":[{"value":"tutoria","label":"Tutoria individual","color":"teal"},{"value":"reuniao_familia","label":"Reunião com a família","color":"yellow"},{"value":"orientacao","label":"Orientação de estudos","color":"green"}],"tutoring_topics":[{"value":"familia","label":"Família"},{"value":"valores","label":"Valores éticos"},{"value":"estudos","label":"Dificuldades de estudo"},{"value":"metas","label":"Metas e projeto de vida"},{"value":"convivencia","label":"Convivência e socialização"},{"value":"emocional","label":"Bem-estar emocional"},{"value":"vestibular","label":"Vestibular / vestibulinho"}],"guardian_relation":[{"value":"Mãe","label":"Mãe"},{"value":"Pai","label":"Pai"},{"value":"Avó/Avô","label":"Avó / Avô"},{"value":"Tia/Tio","label":"Tia / Tio"},{"value":"Responsável legal","label":"Responsável legal"},{"value":"O próprio aluno","label":"O próprio aluno (maior de idade)"}],"year_status":[{"value":"planejamento","label":"Em planejamento","color":"gray"},{"value":"aberto","label":"Em andamento","color":"green"},{"value":"encerrado","label":"Encerrado","color":"gray"}]}'::jsonb) ON CONFLICT (key) DO NOTHING;
INSERT INTO settings (key, value) VALUES ('custom_fields', '{"students":[{"name":"cf_transporte","label":"Usa transporte escolar?","type":"boolean"},{"name":"cf_cadunico","label":"Família no CadÚnico?","type":"boolean"},{"name":"cf_como_conheceu","label":"Como conheceu o Sanquim?","type":"select","options":["Igreja","Indicação de amigo","Redes sociais","Escola","Outro"]}],"teachers":[{"name":"cf_termo_voluntariado","label":"Termo de voluntariado assinado?","type":"boolean"}],"classes":[]}'::jsonb) ON CONFLICT (key) DO NOTHING;

INSERT INTO roles (name, description, is_system, home, permissions) VALUES ('Administrador', 'Acesso total. Não pode ser editado nem excluído.', true, 'staff', '{"dashboard":{"escopo":"todos","ver":true},"alunos":{"escopo":"todos","ver":true,"criar":true,"editar":true,"excluir":true,"exportar":true},"professores":{"escopo":"todos","ver":true,"criar":true,"editar":true,"excluir":true,"exportar":true},"turmas":{"escopo":"todos","ver":true,"criar":true,"editar":true,"excluir":true,"exportar":true},"matriculas":{"escopo":"todos","ver":true,"criar":true,"editar":true,"excluir":true,"exportar":true},"notas":{"escopo":"todos","ver":true,"criar":true,"editar":true,"excluir":true,"exportar":true},"frequencia":{"escopo":"todos","ver":true,"criar":true,"editar":true,"excluir":true,"exportar":true},"tutoria":{"escopo":"todos","ver":true,"criar":true,"editar":true,"excluir":true,"exportar":true},"boletim":{"escopo":"todos","ver":true,"exportar":true},"historico":{"escopo":"todos","ver":true,"exportar":true},"relatorios":{"escopo":"todos","ver":true,"exportar":true},"cursos":{"escopo":"todos","ver":true,"criar":true,"editar":true,"excluir":true,"exportar":true},"disciplinas":{"escopo":"todos","ver":true,"criar":true,"editar":true,"excluir":true,"exportar":true},"anos_letivos":{"escopo":"todos","ver":true,"criar":true,"editar":true,"excluir":true,"exportar":true},"usuarios":{"escopo":"todos","ver":true,"criar":true,"editar":true,"excluir":true,"exportar":true},"perfis":{"escopo":"todos","ver":true,"criar":true,"editar":true,"excluir":true,"exportar":true},"auditoria":{"escopo":"todos","ver":true,"exportar":true},"usabilidade":{"escopo":"todos","ver":true,"criar":true,"editar":true,"excluir":true,"exportar":true},"configuracoes":{"escopo":"todos","ver":true,"editar":true}}'::jsonb) ON CONFLICT (name) DO NOTHING;
INSERT INTO roles (name, description, is_system, home, permissions) VALUES ('Secretaria', 'Cadastros, matrículas, material didático, boletins e históricos.', false, 'staff', '{"dashboard":{"escopo":"todos","ver":true},"alunos":{"escopo":"todos","ver":true,"criar":true,"editar":true,"excluir":true,"exportar":true},"professores":{"escopo":"todos","ver":true,"criar":true,"editar":true,"exportar":true},"turmas":{"escopo":"todos","ver":true,"criar":true,"editar":true,"exportar":true},"matriculas":{"escopo":"todos","ver":true,"criar":true,"editar":true,"excluir":true,"exportar":true},"notas":{"escopo":"todos","ver":true},"frequencia":{"escopo":"todos","ver":true},"boletim":{"escopo":"todos","ver":true,"exportar":true},"historico":{"escopo":"todos","ver":true,"exportar":true},"relatorios":{"escopo":"todos","ver":true,"exportar":true},"cursos":{"escopo":"todos","ver":true},"disciplinas":{"escopo":"todos","ver":true,"exportar":true},"anos_letivos":{"escopo":"todos","ver":true},"usuarios":{"escopo":"todos","ver":true,"criar":true,"editar":true}}'::jsonb) ON CONFLICT (name) DO NOTHING;
INSERT INTO roles (name, description, is_system, home, permissions) VALUES ('Coordenação pedagógica', 'Gestão pedagógica completa: cursos, ementas, notas, frequência e tutoria.', false, 'staff', '{"dashboard":{"escopo":"todos","ver":true},"alunos":{"escopo":"todos","ver":true,"editar":true,"exportar":true},"professores":{"escopo":"todos","ver":true,"criar":true,"editar":true,"excluir":true,"exportar":true},"turmas":{"escopo":"todos","ver":true,"criar":true,"editar":true,"excluir":true,"exportar":true},"matriculas":{"escopo":"todos","ver":true,"criar":true,"editar":true},"notas":{"escopo":"todos","ver":true,"criar":true,"editar":true,"excluir":true,"exportar":true},"frequencia":{"escopo":"todos","ver":true,"criar":true,"editar":true,"excluir":true,"exportar":true},"tutoria":{"escopo":"todos","ver":true,"criar":true,"editar":true,"excluir":true,"exportar":true},"boletim":{"escopo":"todos","ver":true,"exportar":true},"historico":{"escopo":"todos","ver":true,"exportar":true},"relatorios":{"escopo":"todos","ver":true,"exportar":true},"cursos":{"escopo":"todos","ver":true,"criar":true,"editar":true,"excluir":true,"exportar":true},"disciplinas":{"escopo":"todos","ver":true,"criar":true,"editar":true,"excluir":true,"exportar":true},"anos_letivos":{"escopo":"todos","ver":true,"criar":true,"editar":true,"excluir":true,"exportar":true},"auditoria":{"escopo":"todos","ver":true},"usabilidade":{"escopo":"todos","ver":true,"criar":true,"editar":true,"excluir":true,"exportar":true}}'::jsonb) ON CONFLICT (name) DO NOTHING;
INSERT INTO roles (name, description, is_system, home, permissions) VALUES ('Professor', 'Vê só as próprias turmas. Lança notas, frequência e registra tutorias dos seus tutorados.', false, 'teacher', '{"dashboard":{"escopo":"todos","ver":true},"alunos":{"escopo":"proprios","ver":true},"turmas":{"escopo":"proprios","ver":true},"notas":{"escopo":"proprios","ver":true,"criar":true,"editar":true,"excluir":true,"exportar":true},"frequencia":{"escopo":"proprios","ver":true,"criar":true,"editar":true,"excluir":true,"exportar":true},"tutoria":{"escopo":"proprios","ver":true,"criar":true,"editar":true},"boletim":{"escopo":"proprios","ver":true,"exportar":true},"historico":{"escopo":"proprios","ver":true},"relatorios":{"escopo":"proprios","ver":true,"exportar":true},"disciplinas":{"escopo":"todos","ver":true,"exportar":true}}'::jsonb) ON CONFLICT (name) DO NOTHING;
INSERT INTO roles (name, description, is_system, home, permissions) VALUES ('Aluno', 'Consulta o próprio boletim, histórico, turmas e ementas.', false, 'student', '{"dashboard":{"escopo":"todos","ver":true},"turmas":{"escopo":"proprios","ver":true},"boletim":{"escopo":"proprios","ver":true,"exportar":true},"historico":{"escopo":"proprios","ver":true,"exportar":true},"disciplinas":{"escopo":"todos","ver":true}}'::jsonb) ON CONFLICT (name) DO NOTHING;
INSERT INTO roles (name, description, is_system, home, permissions) VALUES ('Responsável', 'Pai, mãe ou responsável: acompanha boletim e histórico do aluno vinculado.', false, 'student', '{"dashboard":{"escopo":"todos","ver":true},"turmas":{"escopo":"proprios","ver":true},"boletim":{"escopo":"proprios","ver":true,"exportar":true},"historico":{"escopo":"proprios","ver":true,"exportar":true}}'::jsonb) ON CONFLICT (name) DO NOTHING;

INSERT INTO school_years (name, start_date, end_date, status, is_current) VALUES ('2026', '2026-02-02', '2026-12-11', 'aberto', true) ON CONFLICT (name) DO NOTHING;
INSERT INTO school_years (name, start_date, end_date, status, is_current) VALUES ('2027', '2027-02-01', '2027-12-10', 'planejamento', false) ON CONFLICT (name) DO NOTHING;

INSERT INTO subjects (code, name, area, workload_hours, syllabus, objectives, program, methodology, evaluation, bibliography) VALUES ('LP', 'Língua Portuguesa', 'Linguagens', 160, 'Leitura, interpretação e produção de textos de diferentes gêneros. Análise linguística e semiótica: morfologia, sintaxe, semântica e variação linguística. Uso da norma-padrão em situações formais.', '- Ler e interpretar textos verbais e multimodais com autonomia.
- Produzir textos coesos e coerentes adequados à situação comunicativa.
- Refletir sobre a língua e suas variedades sem preconceito linguístico.', '- Gêneros textuais e tipologias
- Interpretação e inferência
- Classes de palavras
- Período simples e composto
- Concordância, regência e crase
- Pontuação
- Variação linguística', 'Aulas dialogadas, leitura compartilhada, oficinas de escrita com reescrita orientada.', 'Provas, produções textuais e participação. Recuperação contínua por bimestre.', 'BRASIL. Ministério da Educação. Base Nacional Comum Curricular. Brasília: MEC, 2018.
Material didático adotado pelo Colégio Sanquim no ano letivo.') ON CONFLICT (code) DO NOTHING;
INSERT INTO subjects (code, name, area, workload_hours, syllabus, objectives, program, methodology, evaluation, bibliography) VALUES ('LIT', 'Literatura', 'Linguagens', 80, 'Estudo da literatura brasileira e portuguesa em seus contextos históricos e estéticos, do Trovadorismo à produção contemporânea. Leitura das obras exigidas nos principais vestibulares.', '- Reconhecer estilos de época e suas características.
- Relacionar obras literárias ao contexto histórico.
- Desenvolver o gosto pela leitura literária.', '- Trovadorismo e Humanismo
- Classicismo e Barroco
- Arcadismo
- Romantismo
- Realismo e Naturalismo
- Parnasianismo e Simbolismo
- Pré-Modernismo e Modernismo
- Literatura contemporânea
- Obras de leitura obrigatória dos vestibulares', 'Leitura de obras, seminários, rodas de leitura e análise comparada.', 'Provas, seminários e fichas de leitura.', 'BRASIL. Ministério da Educação. Base Nacional Comum Curricular. Brasília: MEC, 2018.
Obras literárias indicadas pelos vestibulares do ano.') ON CONFLICT (code) DO NOTHING;
INSERT INTO subjects (code, name, area, workload_hours, syllabus, objectives, program, methodology, evaluation, bibliography) VALUES ('RED', 'Redação', 'Linguagens', 80, 'Produção de texto dissertativo-argumentativo nos moldes do ENEM e dos vestibulares. Estrutura, repertório sociocultural, coesão, coerência e proposta de intervenção.', '- Dominar a estrutura do texto dissertativo-argumentativo.
- Construir argumentação consistente com repertório legitimado.
- Elaborar proposta de intervenção completa.', '- As cinco competências do ENEM
- Introdução, desenvolvimento e conclusão
- Repertório sociocultural
- Mecanismos de coesão
- Proposta de intervenção
- Temas recorrentes', 'Produção semanal com correção individual e devolutiva por competência.', 'Redações corrigidas pelas competências do ENEM (0 a 1000 convertidas para 0 a 10).', 'INEP. A redação no ENEM: cartilha do participante (edição vigente).') ON CONFLICT (code) DO NOTHING;
INSERT INTO subjects (code, name, area, workload_hours, syllabus, objectives, program, methodology, evaluation, bibliography) VALUES ('ING', 'Língua Inglesa', 'Linguagens', 80, 'Compreensão e produção oral e escrita em língua inglesa, com ênfase em leitura instrumental de textos autênticos e estratégias para provas de vestibular.', '- Ler textos em inglês usando estratégias de skimming e scanning.
- Ampliar vocabulário e estruturas gramaticais básicas.
- Comunicar-se em situações simples do cotidiano.', '- Estratégias de leitura
- Cognatos e falsos cognatos
- Tempos verbais
- Modal verbs
- Conectivos
- Interpretação de textos de vestibular', 'Leitura instrumental, atividades em pares, músicas e vídeos.', 'Provas de interpretação e atividades.', 'BRASIL. Ministério da Educação. Base Nacional Comum Curricular. Brasília: MEC, 2018.
Material didático adotado pelo Colégio Sanquim no ano letivo.') ON CONFLICT (code) DO NOTHING;
INSERT INTO subjects (code, name, area, workload_hours, syllabus, objectives, program, methodology, evaluation, bibliography) VALUES ('ART', 'Arte', 'Arte e Cultura', 40, 'Linguagens artísticas (artes visuais, dança, música e teatro), seus processos de criação e contextos culturais. Patrimônio artístico local e brasileiro.', '- Experimentar processos de criação nas diferentes linguagens.
- Apreciar e contextualizar produções artísticas.', '- Elementos da linguagem visual
- Arte brasileira
- Arte e cultura popular
- Música e teatro na escola', 'Oficinas práticas e apreciação de obras.', 'Produções, portfólio e participação.', 'BRASIL. Ministério da Educação. Base Nacional Comum Curricular. Brasília: MEC, 2018.') ON CONFLICT (code) DO NOTHING;
INSERT INTO subjects (code, name, area, workload_hours, syllabus, objectives, program, methodology, evaluation, bibliography) VALUES ('EF', 'Educação Física', 'Linguagens', 80, 'Práticas corporais (esportes, ginásticas, danças, lutas e jogos) como cultura corporal de movimento, saúde e convivência.', '- Vivenciar práticas corporais diversas.
- Relacionar atividade física, saúde e qualidade de vida.', '- Esportes coletivos
- Jogos cooperativos
- Ginástica e saúde
- Danças', 'Aulas práticas e rodas de conversa.', 'Participação, atitudes e trabalhos.', 'BRASIL. Ministério da Educação. Base Nacional Comum Curricular. Brasília: MEC, 2018.') ON CONFLICT (code) DO NOTHING;
INSERT INTO subjects (code, name, area, workload_hours, syllabus, objectives, program, methodology, evaluation, bibliography) VALUES ('MAT', 'Matemática', 'Matemática', 160, 'Números, álgebra, geometria, grandezas e medidas, probabilidade e estatística. Resolução de problemas e modelagem de situações reais.', '- Resolver problemas com estratégias variadas.
- Interpretar e construir gráficos e tabelas.
- Desenvolver raciocínio lógico e argumentação matemática.', '- Conjuntos numéricos
- Razão, proporção e porcentagem
- Funções (afim, quadrática, exponencial e logarítmica)
- Progressões
- Geometria plana e espacial
- Trigonometria
- Análise combinatória e probabilidade
- Estatística', 'Resolução de problemas, listas graduadas e monitoria entre pares.', 'Provas, listas e simulados.', 'BRASIL. Ministério da Educação. Base Nacional Comum Curricular. Brasília: MEC, 2018.
Material didático adotado pelo Colégio Sanquim no ano letivo.') ON CONFLICT (code) DO NOTHING;
INSERT INTO subjects (code, name, area, workload_hours, syllabus, objectives, program, methodology, evaluation, bibliography) VALUES ('CIE', 'Ciências', 'Ciências da Natureza', 120, 'Matéria e energia, vida e evolução, Terra e universo. Investigação científica aplicada ao cotidiano e à saúde.', '- Compreender fenômenos naturais com base em evidências.
- Relacionar ciência, tecnologia e sociedade.', '- Corpo humano e saúde
- Ecologia
- Substâncias e misturas
- Energia e movimento
- Sistema solar', 'Experimentos simples, investigação e leitura científica.', 'Provas, relatórios de experimentos e trabalhos.', 'BRASIL. Ministério da Educação. Base Nacional Comum Curricular. Brasília: MEC, 2018.
Material didático adotado pelo Colégio Sanquim no ano letivo.') ON CONFLICT (code) DO NOTHING;
INSERT INTO subjects (code, name, area, workload_hours, syllabus, objectives, program, methodology, evaluation, bibliography) VALUES ('FIS', 'Física', 'Ciências da Natureza', 80, 'Mecânica, termologia, óptica, ondulatória e eletricidade, com ênfase na interpretação de fenômenos e na resolução de exercícios de vestibular.', '- Aplicar leis físicas a situações do cotidiano.
- Interpretar gráficos e unidades de medida.', '- Cinemática
- Leis de Newton
- Energia e trabalho
- Termologia
- Óptica geométrica
- Ondas
- Eletrodinâmica', 'Aulas expositivas com demonstrações e resolução de exercícios.', 'Provas e listas.', 'BRASIL. Ministério da Educação. Base Nacional Comum Curricular. Brasília: MEC, 2018.
Material didático adotado pelo Colégio Sanquim no ano letivo.') ON CONFLICT (code) DO NOTHING;
INSERT INTO subjects (code, name, area, workload_hours, syllabus, objectives, program, methodology, evaluation, bibliography) VALUES ('QUI', 'Química', 'Ciências da Natureza', 80, 'Estrutura da matéria, ligações químicas, funções inorgânicas e orgânicas, estequiometria, soluções e química ambiental.', '- Compreender transformações químicas e suas representações.
- Relacionar química, ambiente e sociedade.', '- Modelos atômicos e tabela periódica
- Ligações químicas
- Funções inorgânicas
- Reações e estequiometria
- Soluções
- Química orgânica', 'Aulas expositivas, experimentos demonstrativos e exercícios.', 'Provas e listas.', 'BRASIL. Ministério da Educação. Base Nacional Comum Curricular. Brasília: MEC, 2018.
Material didático adotado pelo Colégio Sanquim no ano letivo.') ON CONFLICT (code) DO NOTHING;
INSERT INTO subjects (code, name, area, workload_hours, syllabus, objectives, program, methodology, evaluation, bibliography) VALUES ('BIO', 'Biologia', 'Ciências da Natureza', 80, 'Citologia, genética, evolução, ecologia, fisiologia humana e biodiversidade, com foco em saúde e sustentabilidade.', '- Compreender a organização dos seres vivos.
- Posicionar-se sobre temas de saúde e ambiente.', '- Citologia
- Genética e hereditariedade
- Evolução
- Ecologia
- Fisiologia humana
- Botânica e zoologia', 'Aulas dialogadas, esquemas e estudos de caso.', 'Provas e trabalhos.', 'BRASIL. Ministério da Educação. Base Nacional Comum Curricular. Brasília: MEC, 2018.
Material didático adotado pelo Colégio Sanquim no ano letivo.') ON CONFLICT (code) DO NOTHING;
INSERT INTO subjects (code, name, area, workload_hours, syllabus, objectives, program, methodology, evaluation, bibliography) VALUES ('HIS', 'História', 'Ciências Humanas', 80, 'Processos históricos do Brasil e do mundo, da Antiguidade à contemporaneidade, com análise de fontes e relações entre passado e presente.', '- Analisar fontes históricas.
- Compreender permanências e rupturas.
- Exercer a cidadania com consciência histórica.', '- Antiguidade e Idade Média
- Idade Moderna e colonização
- Brasil Colônia e Império
- Revoluções e industrialização
- Brasil República
- Século XX e mundo contemporâneo', 'Aulas dialogadas, análise de documentos e debates.', 'Provas e trabalhos.', 'BRASIL. Ministério da Educação. Base Nacional Comum Curricular. Brasília: MEC, 2018.
Material didático adotado pelo Colégio Sanquim no ano letivo.') ON CONFLICT (code) DO NOTHING;
INSERT INTO subjects (code, name, area, workload_hours, syllabus, objectives, program, methodology, evaluation, bibliography) VALUES ('GEO', 'Geografia', 'Ciências Humanas', 80, 'Espaço geográfico, cartografia, natureza e sociedade, geopolítica, urbanização, agropecuária e questões ambientais.', '- Ler mapas e representações espaciais.
- Analisar fenômenos geográficos em diferentes escalas.', '- Cartografia
- Geologia e relevo
- Clima e biomas
- População e urbanização
- Globalização
- Geografia do Brasil', 'Aulas dialogadas, mapas e estudos do meio.', 'Provas e trabalhos.', 'BRASIL. Ministério da Educação. Base Nacional Comum Curricular. Brasília: MEC, 2018.
Material didático adotado pelo Colégio Sanquim no ano letivo.') ON CONFLICT (code) DO NOTHING;
INSERT INTO subjects (code, name, area, workload_hours, syllabus, objectives, program, methodology, evaluation, bibliography) VALUES ('FIL', 'Filosofia', 'Ciências Humanas', 40, 'Introdução ao pensamento filosófico: conhecimento, ética, política e existência. Leitura de textos clássicos e debate argumentativo.', '- Desenvolver pensamento crítico e argumentação.
- Refletir sobre valores éticos e cidadania.', '- O que é filosofia
- Filosofia antiga
- Ética e moral
- Filosofia política
- Teoria do conhecimento', 'Leitura de textos e debates.', 'Dissertações e participação.', 'BRASIL. Ministério da Educação. Base Nacional Comum Curricular. Brasília: MEC, 2018.') ON CONFLICT (code) DO NOTHING;
INSERT INTO subjects (code, name, area, workload_hours, syllabus, objectives, program, methodology, evaluation, bibliography) VALUES ('SOC', 'Sociologia', 'Ciências Humanas', 40, 'Sociedade, cultura, trabalho, desigualdade, cidadania e movimentos sociais a partir dos clássicos da sociologia.', '- Desnaturalizar fenômenos sociais.
- Compreender direitos e deveres na vida em sociedade.', '- Durkheim, Weber e Marx
- Cultura e identidade
- Trabalho
- Desigualdade social
- Cidadania', 'Debates, pesquisas e análise de dados sociais.', 'Trabalhos e provas.', 'BRASIL. Ministério da Educação. Base Nacional Comum Curricular. Brasília: MEC, 2018.') ON CONFLICT (code) DO NOTHING;
INSERT INTO subjects (code, name, area, workload_hours, syllabus, objectives, program, methodology, evaluation, bibliography) VALUES ('PV', 'Projeto de Vida', 'Formação Humana', 40, 'Autoconhecimento, valores, planejamento de metas pessoais, acadêmicas e profissionais. Articulado à tutoria individual e ao acompanhamento da família.', '- Construir um projeto de vida com metas claras.
- Fortalecer valores de ética, responsabilidade, perseverança e solidariedade.', '- Autoconhecimento
- Valores e convivência
- Organização dos estudos
- Escolhas profissionais
- Plano de metas', 'Rodas de conversa, dinâmicas e registros no plano de metas acompanhado pelo preceptor.', 'Participação e portfólio de metas.', 'BRASIL. Ministério da Educação. Base Nacional Comum Curricular. Brasília: MEC, 2018.') ON CONFLICT (code) DO NOTHING;
INSERT INTO subjects (code, name, area, workload_hours, syllabus, objectives, program, methodology, evaluation, bibliography) VALUES ('TEA', 'Teatro e Comunicação', 'Arte e Cultura', 40, 'Expressão corporal e vocal, improvisação, oratória e comunicação em público.', '- Desenvolver desinibição e expressão.
- Falar em público com clareza.', '- Jogos teatrais
- Voz e dicção
- Improvisação
- Montagem de cena
- Oratória', 'Oficinas práticas e apresentações.', 'Participação e apresentação final.', 'SPOLIN, Viola. Jogos teatrais na sala de aula. São Paulo: Perspectiva.') ON CONFLICT (code) DO NOTHING;
INSERT INTO subjects (code, name, area, workload_hours, syllabus, objectives, program, methodology, evaluation, bibliography) VALUES ('EMP', 'Empreendedorismo e Inovação', 'Empreendedorismo', 40, 'Comportamento empreendedor, identificação de oportunidades, modelo de negócios, validação de ideias e apresentação de projetos, em teoria e prática.', '- Identificar oportunidades na comunidade.
- Estruturar uma ideia em modelo de negócio.
- Apresentar um projeto (pitch).', '- Perfil empreendedor
- Problema e oportunidade
- Canvas de modelo de negócios
- Validação com clientes
- Marketing básico
- Pitch', 'Aprendizagem por projetos com mentoria de voluntários.', 'Projeto final e frequência.', 'SEBRAE. Materiais do programa de educação empreendedora (edição vigente).') ON CONFLICT (code) DO NOTHING;
INSERT INTO subjects (code, name, area, workload_hours, syllabus, objectives, program, methodology, evaluation, bibliography) VALUES ('FIN', 'Educação Financeira', 'Empreendedorismo', 20, 'Orçamento pessoal e familiar, consumo consciente, crédito, juros, poupança e noções de investimento.', '- Organizar um orçamento.
- Compreender juros e crédito.', '- Orçamento
- Consumo consciente
- Juros simples e compostos
- Crédito e endividamento
- Poupança', 'Estudos de caso e planilhas.', 'Atividades práticas.', 'BANCO CENTRAL DO BRASIL. Caderno de Educação Financeira.') ON CONFLICT (code) DO NOTHING;
INSERT INTO subjects (code, name, area, workload_hours, syllabus, objectives, program, methodology, evaluation, bibliography) VALUES ('HART', 'História da Arte', 'Arte e Cultura', 40, 'Panorama da história da arte ocidental e brasileira, da pré-história à arte contemporânea, com leitura de imagens e visitas a museus.', '- Reconhecer movimentos e artistas.
- Ler e contextualizar imagens.', '- Arte pré-histórica e antiga
- Arte medieval
- Renascimento e Barroco
- Arte moderna
- Modernismo brasileiro
- Arte contemporânea', 'Aulas com imagens, debates e visitas a museus.', 'Frequência e participação (curso livre).', 'GOMBRICH, E. H. A história da arte. Rio de Janeiro: LTC.') ON CONFLICT (code) DO NOTHING;
INSERT INTO subjects (code, name, area, workload_hours, syllabus, objectives, program, methodology, evaluation, bibliography) VALUES ('TMUS', 'Teoria e Percepção Musical', 'Arte e Cultura', 40, 'Fundamentos da linguagem musical: notação, ritmo, melodia, harmonia básica e percepção auditiva.', '- Ler partituras simples.
- Reconhecer elementos musicais pela audição.', '- Propriedades do som
- Notação musical
- Ritmo e compasso
- Escalas e intervalos
- Acordes básicos', 'Aulas práticas com solfejo e exercícios de percepção.', 'Frequência e avaliação prática.', 'MED, Bohumil. Teoria da música. Brasília: Musimed.') ON CONFLICT (code) DO NOTHING;
INSERT INTO subjects (code, name, area, workload_hours, syllabus, objectives, program, methodology, evaluation, bibliography) VALUES ('PMUS', 'Prática Instrumental e Canto Coral', 'Arte e Cultura', 60, 'Prática de instrumento e canto em grupo, técnica básica, repertório e apresentações.', '- Desenvolver técnica instrumental e vocal básica.
- Tocar e cantar em conjunto.', '- Postura e técnica
- Repertório popular e sacro
- Prática de conjunto
- Apresentações', 'Ensaios em grupo e prática orientada.', 'Frequência e apresentação.', 'Repertório definido pelo professor.') ON CONFLICT (code) DO NOTHING;

INSERT INTO courses (code, name, kind, description, target, duration, levels, shifts, terms, grading, is_free, color) VALUES ('FUND2', 'Ensino Fundamental II', 'regular', 'Anos finais do ensino fundamental, no período da tarde. Educação personalizada com preceptor e tutoria mensal.', 'Alunos do 6º ao 9º ano', '4 anos', '["6º ano","7º ano","8º ano","9º ano"]'::jsonb, '["Tarde"]'::jsonb, '[{"key":"B1","name":"1º Bimestre","weight":1},{"key":"B2","name":"2º Bimestre","weight":1},{"key":"B3","name":"3º Bimestre","weight":1},{"key":"B4","name":"4º Bimestre","weight":1}]'::jsonb, '{"mode":"nota_frequencia"}'::jsonb, true, '#00BFB0') ON CONFLICT (code) DO NOTHING;
INSERT INTO courses (code, name, kind, description, target, duration, levels, shifts, terms, grading, is_free, color) VALUES ('EM', 'Ensino Médio', 'regular', 'Ensino médio regular com educação personalizada: cada aluno tem um preceptor, tutoria individual mensal e reuniões periódicas com a família.', 'Concluintes do ensino fundamental', '3 anos', '["1ª série","2ª série","3ª série"]'::jsonb, '["Manhã","Noite"]'::jsonb, '[{"key":"B1","name":"1º Bimestre","weight":1},{"key":"B2","name":"2º Bimestre","weight":1},{"key":"B3","name":"3º Bimestre","weight":1},{"key":"B4","name":"4º Bimestre","weight":1}]'::jsonb, '{"mode":"nota_frequencia"}'::jsonb, true, '#2C7A7A') ON CONFLICT (code) DO NOTHING;
INSERT INTO courses (code, name, kind, description, target, duration, levels, shifts, terms, grading, is_free, color) VALUES ('PVTINHO', 'Pré-Vestibulinho (ETEC)', 'preparatorio', 'Preparação para o vestibulinho das ETECs, aos sábados. Avaliação por simulados, sem reprovação.', 'Alunos do 9º ano e concluintes do fundamental', '1 ano', '["Turma única"]'::jsonb, '["Sábado"]'::jsonb, '[{"key":"C1","name":"1º Ciclo de simulados","weight":1},{"key":"C2","name":"2º Ciclo de simulados","weight":1},{"key":"C3","name":"3º Ciclo de simulados","weight":1},{"key":"C4","name":"4º Ciclo de simulados","weight":1}]'::jsonb, '{"mode":"acompanhamento"}'::jsonb, true, '#FFBF1A') ON CONFLICT (code) DO NOTHING;
INSERT INTO courses (code, name, kind, description, target, duration, levels, shifts, terms, grading, is_free, color) VALUES ('PVEST', 'Pré-Vestibular', 'preparatorio', 'Preparação para ENEM e grandes vestibulares, à noite ou aos sábados. Avaliação por simulados.', 'Alunos do 3º ano e concluintes do ensino médio', '1 ano', '["Extensivo"]'::jsonb, '["Noite","Sábado"]'::jsonb, '[{"key":"C1","name":"1º Ciclo de simulados","weight":1},{"key":"C2","name":"2º Ciclo de simulados","weight":1},{"key":"C3","name":"3º Ciclo de simulados","weight":1},{"key":"C4","name":"4º Ciclo de simulados","weight":1}]'::jsonb, '{"mode":"acompanhamento"}'::jsonb, true, '#E8A317') ON CONFLICT (code) DO NOTHING;
INSERT INTO courses (code, name, kind, description, target, duration, levels, shifts, terms, grading, is_free, color) VALUES ('EMPREEND', 'Empreendedorismo', 'livre', 'Curso de empreendedorismo com teoria e prática. Certificado por frequência.', 'Jovens e adultos da comunidade', '1 semestre', '["Turma única"]'::jsonb, '["Noite"]'::jsonb, '[{"key":"M1","name":"Módulo 1","weight":1},{"key":"M2","name":"Módulo 2","weight":1}]'::jsonb, '{"mode":"frequencia"}'::jsonb, true, '#8DB7A0') ON CONFLICT (code) DO NOTHING;
INSERT INTO courses (code, name, kind, description, target, duration, levels, shifts, terms, grading, is_free, color) VALUES ('HARTE', 'História da Arte', 'livre', 'Curso gratuito de História da Arte. Certificado por frequência.', 'Comunidade', '1 semestre', '["Turma única"]'::jsonb, '["Sábado"]'::jsonb, '[{"key":"M1","name":"Módulo único","weight":1}]'::jsonb, '{"mode":"frequencia"}'::jsonb, true, '#C8A99B') ON CONFLICT (code) DO NOTHING;
INSERT INTO courses (code, name, kind, description, target, duration, levels, shifts, terms, grading, is_free, color) VALUES ('MUSICA', 'Formação Musical', 'livre', 'Formação musical com teoria e prática em grupo. Certificado por frequência.', 'Comunidade', '1 ano', '["Turma única"]'::jsonb, '["Sábado"]'::jsonb, '[{"key":"M1","name":"Módulo 1","weight":1},{"key":"M2","name":"Módulo 2","weight":1}]'::jsonb, '{"mode":"frequencia"}'::jsonb, true, '#B58BB5') ON CONFLICT (code) DO NOTHING;

INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '6º ano', s.workload_hours, 0 FROM courses c, subjects s WHERE c.code = 'FUND2' AND s.code = 'LP' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '6º ano', s.workload_hours, 1 FROM courses c, subjects s WHERE c.code = 'FUND2' AND s.code = 'MAT' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '6º ano', s.workload_hours, 2 FROM courses c, subjects s WHERE c.code = 'FUND2' AND s.code = 'CIE' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '6º ano', s.workload_hours, 3 FROM courses c, subjects s WHERE c.code = 'FUND2' AND s.code = 'HIS' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '6º ano', s.workload_hours, 4 FROM courses c, subjects s WHERE c.code = 'FUND2' AND s.code = 'GEO' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '6º ano', s.workload_hours, 5 FROM courses c, subjects s WHERE c.code = 'FUND2' AND s.code = 'ING' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '6º ano', s.workload_hours, 6 FROM courses c, subjects s WHERE c.code = 'FUND2' AND s.code = 'ART' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '6º ano', s.workload_hours, 7 FROM courses c, subjects s WHERE c.code = 'FUND2' AND s.code = 'EF' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '6º ano', s.workload_hours, 8 FROM courses c, subjects s WHERE c.code = 'FUND2' AND s.code = 'PV' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '7º ano', s.workload_hours, 0 FROM courses c, subjects s WHERE c.code = 'FUND2' AND s.code = 'LP' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '7º ano', s.workload_hours, 1 FROM courses c, subjects s WHERE c.code = 'FUND2' AND s.code = 'MAT' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '7º ano', s.workload_hours, 2 FROM courses c, subjects s WHERE c.code = 'FUND2' AND s.code = 'CIE' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '7º ano', s.workload_hours, 3 FROM courses c, subjects s WHERE c.code = 'FUND2' AND s.code = 'HIS' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '7º ano', s.workload_hours, 4 FROM courses c, subjects s WHERE c.code = 'FUND2' AND s.code = 'GEO' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '7º ano', s.workload_hours, 5 FROM courses c, subjects s WHERE c.code = 'FUND2' AND s.code = 'ING' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '7º ano', s.workload_hours, 6 FROM courses c, subjects s WHERE c.code = 'FUND2' AND s.code = 'ART' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '7º ano', s.workload_hours, 7 FROM courses c, subjects s WHERE c.code = 'FUND2' AND s.code = 'EF' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '7º ano', s.workload_hours, 8 FROM courses c, subjects s WHERE c.code = 'FUND2' AND s.code = 'PV' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '8º ano', s.workload_hours, 0 FROM courses c, subjects s WHERE c.code = 'FUND2' AND s.code = 'LP' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '8º ano', s.workload_hours, 1 FROM courses c, subjects s WHERE c.code = 'FUND2' AND s.code = 'MAT' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '8º ano', s.workload_hours, 2 FROM courses c, subjects s WHERE c.code = 'FUND2' AND s.code = 'CIE' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '8º ano', s.workload_hours, 3 FROM courses c, subjects s WHERE c.code = 'FUND2' AND s.code = 'HIS' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '8º ano', s.workload_hours, 4 FROM courses c, subjects s WHERE c.code = 'FUND2' AND s.code = 'GEO' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '8º ano', s.workload_hours, 5 FROM courses c, subjects s WHERE c.code = 'FUND2' AND s.code = 'ING' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '8º ano', s.workload_hours, 6 FROM courses c, subjects s WHERE c.code = 'FUND2' AND s.code = 'ART' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '8º ano', s.workload_hours, 7 FROM courses c, subjects s WHERE c.code = 'FUND2' AND s.code = 'EF' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '8º ano', s.workload_hours, 8 FROM courses c, subjects s WHERE c.code = 'FUND2' AND s.code = 'PV' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '9º ano', s.workload_hours, 0 FROM courses c, subjects s WHERE c.code = 'FUND2' AND s.code = 'LP' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '9º ano', s.workload_hours, 1 FROM courses c, subjects s WHERE c.code = 'FUND2' AND s.code = 'MAT' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '9º ano', s.workload_hours, 2 FROM courses c, subjects s WHERE c.code = 'FUND2' AND s.code = 'CIE' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '9º ano', s.workload_hours, 3 FROM courses c, subjects s WHERE c.code = 'FUND2' AND s.code = 'HIS' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '9º ano', s.workload_hours, 4 FROM courses c, subjects s WHERE c.code = 'FUND2' AND s.code = 'GEO' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '9º ano', s.workload_hours, 5 FROM courses c, subjects s WHERE c.code = 'FUND2' AND s.code = 'ING' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '9º ano', s.workload_hours, 6 FROM courses c, subjects s WHERE c.code = 'FUND2' AND s.code = 'ART' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '9º ano', s.workload_hours, 7 FROM courses c, subjects s WHERE c.code = 'FUND2' AND s.code = 'EF' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '9º ano', s.workload_hours, 8 FROM courses c, subjects s WHERE c.code = 'FUND2' AND s.code = 'PV' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '1ª série', s.workload_hours, 0 FROM courses c, subjects s WHERE c.code = 'EM' AND s.code = 'LP' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '1ª série', s.workload_hours, 1 FROM courses c, subjects s WHERE c.code = 'EM' AND s.code = 'LIT' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '1ª série', s.workload_hours, 2 FROM courses c, subjects s WHERE c.code = 'EM' AND s.code = 'RED' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '1ª série', s.workload_hours, 3 FROM courses c, subjects s WHERE c.code = 'EM' AND s.code = 'ING' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '1ª série', s.workload_hours, 4 FROM courses c, subjects s WHERE c.code = 'EM' AND s.code = 'ART' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '1ª série', s.workload_hours, 5 FROM courses c, subjects s WHERE c.code = 'EM' AND s.code = 'EF' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '1ª série', s.workload_hours, 6 FROM courses c, subjects s WHERE c.code = 'EM' AND s.code = 'MAT' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '1ª série', s.workload_hours, 7 FROM courses c, subjects s WHERE c.code = 'EM' AND s.code = 'FIS' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '1ª série', s.workload_hours, 8 FROM courses c, subjects s WHERE c.code = 'EM' AND s.code = 'QUI' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '1ª série', s.workload_hours, 9 FROM courses c, subjects s WHERE c.code = 'EM' AND s.code = 'BIO' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '1ª série', s.workload_hours, 10 FROM courses c, subjects s WHERE c.code = 'EM' AND s.code = 'HIS' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '1ª série', s.workload_hours, 11 FROM courses c, subjects s WHERE c.code = 'EM' AND s.code = 'GEO' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '1ª série', s.workload_hours, 12 FROM courses c, subjects s WHERE c.code = 'EM' AND s.code = 'FIL' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '1ª série', s.workload_hours, 13 FROM courses c, subjects s WHERE c.code = 'EM' AND s.code = 'SOC' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '1ª série', s.workload_hours, 14 FROM courses c, subjects s WHERE c.code = 'EM' AND s.code = 'PV' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '2ª série', s.workload_hours, 0 FROM courses c, subjects s WHERE c.code = 'EM' AND s.code = 'LP' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '2ª série', s.workload_hours, 1 FROM courses c, subjects s WHERE c.code = 'EM' AND s.code = 'LIT' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '2ª série', s.workload_hours, 2 FROM courses c, subjects s WHERE c.code = 'EM' AND s.code = 'RED' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '2ª série', s.workload_hours, 3 FROM courses c, subjects s WHERE c.code = 'EM' AND s.code = 'ING' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '2ª série', s.workload_hours, 4 FROM courses c, subjects s WHERE c.code = 'EM' AND s.code = 'ART' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '2ª série', s.workload_hours, 5 FROM courses c, subjects s WHERE c.code = 'EM' AND s.code = 'EF' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '2ª série', s.workload_hours, 6 FROM courses c, subjects s WHERE c.code = 'EM' AND s.code = 'MAT' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '2ª série', s.workload_hours, 7 FROM courses c, subjects s WHERE c.code = 'EM' AND s.code = 'FIS' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '2ª série', s.workload_hours, 8 FROM courses c, subjects s WHERE c.code = 'EM' AND s.code = 'QUI' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '2ª série', s.workload_hours, 9 FROM courses c, subjects s WHERE c.code = 'EM' AND s.code = 'BIO' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '2ª série', s.workload_hours, 10 FROM courses c, subjects s WHERE c.code = 'EM' AND s.code = 'HIS' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '2ª série', s.workload_hours, 11 FROM courses c, subjects s WHERE c.code = 'EM' AND s.code = 'GEO' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '2ª série', s.workload_hours, 12 FROM courses c, subjects s WHERE c.code = 'EM' AND s.code = 'FIL' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '2ª série', s.workload_hours, 13 FROM courses c, subjects s WHERE c.code = 'EM' AND s.code = 'SOC' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '2ª série', s.workload_hours, 14 FROM courses c, subjects s WHERE c.code = 'EM' AND s.code = 'PV' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '3ª série', s.workload_hours, 0 FROM courses c, subjects s WHERE c.code = 'EM' AND s.code = 'LP' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '3ª série', s.workload_hours, 1 FROM courses c, subjects s WHERE c.code = 'EM' AND s.code = 'LIT' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '3ª série', s.workload_hours, 2 FROM courses c, subjects s WHERE c.code = 'EM' AND s.code = 'RED' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '3ª série', s.workload_hours, 3 FROM courses c, subjects s WHERE c.code = 'EM' AND s.code = 'ING' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '3ª série', s.workload_hours, 4 FROM courses c, subjects s WHERE c.code = 'EM' AND s.code = 'ART' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '3ª série', s.workload_hours, 5 FROM courses c, subjects s WHERE c.code = 'EM' AND s.code = 'EF' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '3ª série', s.workload_hours, 6 FROM courses c, subjects s WHERE c.code = 'EM' AND s.code = 'MAT' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '3ª série', s.workload_hours, 7 FROM courses c, subjects s WHERE c.code = 'EM' AND s.code = 'FIS' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '3ª série', s.workload_hours, 8 FROM courses c, subjects s WHERE c.code = 'EM' AND s.code = 'QUI' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '3ª série', s.workload_hours, 9 FROM courses c, subjects s WHERE c.code = 'EM' AND s.code = 'BIO' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '3ª série', s.workload_hours, 10 FROM courses c, subjects s WHERE c.code = 'EM' AND s.code = 'HIS' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '3ª série', s.workload_hours, 11 FROM courses c, subjects s WHERE c.code = 'EM' AND s.code = 'GEO' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '3ª série', s.workload_hours, 12 FROM courses c, subjects s WHERE c.code = 'EM' AND s.code = 'FIL' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '3ª série', s.workload_hours, 13 FROM courses c, subjects s WHERE c.code = 'EM' AND s.code = 'SOC' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, '3ª série', s.workload_hours, 14 FROM courses c, subjects s WHERE c.code = 'EM' AND s.code = 'PV' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, 'Turma única', s.workload_hours, 0 FROM courses c, subjects s WHERE c.code = 'PVTINHO' AND s.code = 'LP' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, 'Turma única', s.workload_hours, 1 FROM courses c, subjects s WHERE c.code = 'PVTINHO' AND s.code = 'MAT' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, 'Turma única', s.workload_hours, 2 FROM courses c, subjects s WHERE c.code = 'PVTINHO' AND s.code = 'CIE' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, 'Turma única', s.workload_hours, 3 FROM courses c, subjects s WHERE c.code = 'PVTINHO' AND s.code = 'HIS' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, 'Turma única', s.workload_hours, 4 FROM courses c, subjects s WHERE c.code = 'PVTINHO' AND s.code = 'GEO' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, 'Extensivo', s.workload_hours, 0 FROM courses c, subjects s WHERE c.code = 'PVEST' AND s.code = 'LP' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, 'Extensivo', s.workload_hours, 1 FROM courses c, subjects s WHERE c.code = 'PVEST' AND s.code = 'LIT' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, 'Extensivo', s.workload_hours, 2 FROM courses c, subjects s WHERE c.code = 'PVEST' AND s.code = 'RED' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, 'Extensivo', s.workload_hours, 3 FROM courses c, subjects s WHERE c.code = 'PVEST' AND s.code = 'ING' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, 'Extensivo', s.workload_hours, 4 FROM courses c, subjects s WHERE c.code = 'PVEST' AND s.code = 'MAT' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, 'Extensivo', s.workload_hours, 5 FROM courses c, subjects s WHERE c.code = 'PVEST' AND s.code = 'FIS' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, 'Extensivo', s.workload_hours, 6 FROM courses c, subjects s WHERE c.code = 'PVEST' AND s.code = 'QUI' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, 'Extensivo', s.workload_hours, 7 FROM courses c, subjects s WHERE c.code = 'PVEST' AND s.code = 'BIO' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, 'Extensivo', s.workload_hours, 8 FROM courses c, subjects s WHERE c.code = 'PVEST' AND s.code = 'HIS' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, 'Extensivo', s.workload_hours, 9 FROM courses c, subjects s WHERE c.code = 'PVEST' AND s.code = 'GEO' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, 'Extensivo', s.workload_hours, 10 FROM courses c, subjects s WHERE c.code = 'PVEST' AND s.code = 'FIL' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, 'Extensivo', s.workload_hours, 11 FROM courses c, subjects s WHERE c.code = 'PVEST' AND s.code = 'SOC' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, 'Turma única', s.workload_hours, 0 FROM courses c, subjects s WHERE c.code = 'EMPREEND' AND s.code = 'EMP' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, 'Turma única', s.workload_hours, 1 FROM courses c, subjects s WHERE c.code = 'EMPREEND' AND s.code = 'FIN' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, 'Turma única', s.workload_hours, 2 FROM courses c, subjects s WHERE c.code = 'EMPREEND' AND s.code = 'TEA' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, 'Turma única', s.workload_hours, 0 FROM courses c, subjects s WHERE c.code = 'HARTE' AND s.code = 'HART' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, 'Turma única', s.workload_hours, 0 FROM courses c, subjects s WHERE c.code = 'MUSICA' AND s.code = 'TMUS' ON CONFLICT DO NOTHING;
INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, 'Turma única', s.workload_hours, 1 FROM courses c, subjects s WHERE c.code = 'MUSICA' AND s.code = 'PMUS' ON CONFLICT DO NOTHING;
