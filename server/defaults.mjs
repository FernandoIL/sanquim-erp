// =====================================================================
// Valores padrão do Sanquim ERP.
// Tudo aqui pode ser alterado depois pela tela "Configurações".
// Se você mudar algo aqui, o valor vale para instalações novas e como
// reserva caso uma chave não exista no banco.
// =====================================================================

export const DEFAULT_SETTINGS = {
  school: {
    name: 'Colégio Sanquim',
    short_name: 'Sanquim',
    system_name: 'Sanquim ERP',
    legal_name: 'ONG Sanquim',
    cnpj: '',
    address: 'Praça Duque de Caxias, 169 – Centro',
    city: 'Mogi Mirim',
    state: 'SP',
    phones: '(19) 99391-0500 · (19) 3549-6712',
    whatsapp: '5519993910500',
    email: '',
    site: 'https://sanquim.com',
    instagram: '@colegiosanquim',
    mission: 'Transformar vidas por meio da educação e do conhecimento.',
    motto: 'Educação que transforma oportunidades.',
    director: '',
    secretary: '',
    logo: '/img/logo.png',
  },

  theme: {
    primary: '#2C7A7A',
    primary_hover: '#379090',
    accent: '#FFC544',
    accent_strong: '#FFBF1A',
    turquoise: '#00BFB0',
    brown: '#3E3632',
    ink: '#232323',
    rose: '#FFF3F3',
  },

  academic: {
    grade_max: 10,
    min_grade: 6,
    min_attendance: 75,
    decimals: 1,
    rounding: 'decimal',            // decimal | meio_ponto
    recovery_rule: 'substitui_se_maior', // substitui_se_maior | media_se_maior | nenhuma
    final_exam: true,               // recuperação final ao término do ano
    final_exam_min_average: 3,      // média mínima para ter direito à recuperação final
    final_exam_pass_grade: 5,       // nota após (média + recuperação final) / 2
    justified_absence_counts: false,// falta justificada conta como falta?
    ra_prefix: 'SQ',
    ra_digits: 5,
    tutoring_frequency_days: 30,    // tutoria individual mensal
  },

  security: {
    session_hours: 12,
    max_failed_logins: 5,
    lock_minutes: 15,
    password_min: 8,
    audit_reads: true,              // registra consultas a dados sensíveis (ficha do aluno, boletim, histórico)
    reset_token_minutes: 60,
  },

  email: {
    from: 'Sanquim ERP <nao-responda@sanquim.com>',
    reply_to: '',
  },

  lists: {
    student_status: [
      { value: 'ativo', label: 'Ativo', color: 'green' },
      { value: 'pre_matricula', label: 'Pré-matrícula', color: 'yellow' },
      { value: 'trancado', label: 'Trancado', color: 'gray' },
      { value: 'transferido', label: 'Transferido', color: 'gray' },
      { value: 'desistente', label: 'Desistente', color: 'red' },
      { value: 'concluido', label: 'Concluído', color: 'teal' },
    ],
    enrollment_status: [
      { value: 'cursando', label: 'Cursando', color: 'teal' },
      { value: 'aprovado', label: 'Aprovado', color: 'green' },
      { value: 'recuperacao', label: 'Em recuperação', color: 'yellow' },
      { value: 'reprovado', label: 'Reprovado', color: 'red' },
      { value: 'concluido', label: 'Concluído', color: 'green' },
      { value: 'transferido', label: 'Transferido', color: 'gray' },
      { value: 'desistente', label: 'Desistente', color: 'red' },
    ],
    material_status: [
      { value: 'pendente', label: 'Pendente', color: 'yellow' },
      { value: 'parcial', label: 'Pago parcialmente', color: 'yellow' },
      { value: 'pago', label: 'Pago', color: 'green' },
      { value: 'isento', label: 'Isento', color: 'teal' },
    ],
    teacher_bond: [
      { value: 'voluntario', label: 'Voluntário', color: 'teal' },
      { value: 'contratado', label: 'Contratado', color: 'yellow' },
      { value: 'parceiro', label: 'Parceiro / convênio', color: 'gray' },
    ],
    course_kind: [
      { value: 'regular', label: 'Ensino regular' },
      { value: 'preparatorio', label: 'Curso preparatório' },
      { value: 'livre', label: 'Curso livre / cultural' },
    ],
    grading_mode: [
      { value: 'nota_frequencia', label: 'Aprovação por nota e frequência' },
      { value: 'frequencia', label: 'Certificação por frequência' },
      { value: 'acompanhamento', label: 'Acompanhamento (simulados, sem reprovação)' },
    ],
    shifts: [
      { value: 'Manhã', label: 'Manhã' },
      { value: 'Tarde', label: 'Tarde' },
      { value: 'Noite', label: 'Noite' },
      { value: 'Sábado', label: 'Sábado' },
    ],
    knowledge_areas: [
      { value: 'Linguagens', label: 'Linguagens e suas Tecnologias' },
      { value: 'Matemática', label: 'Matemática e suas Tecnologias' },
      { value: 'Ciências da Natureza', label: 'Ciências da Natureza' },
      { value: 'Ciências Humanas', label: 'Ciências Humanas e Sociais' },
      { value: 'Formação Humana', label: 'Formação Humana e Projeto de Vida' },
      { value: 'Arte e Cultura', label: 'Arte e Cultura' },
      { value: 'Empreendedorismo', label: 'Empreendedorismo e Trabalho' },
    ],
    assessment_kinds: [
      { value: 'prova', label: 'Prova' },
      { value: 'trabalho', label: 'Trabalho / projeto' },
      { value: 'simulado', label: 'Simulado' },
      { value: 'redacao', label: 'Redação' },
      { value: 'participacao', label: 'Participação' },
      { value: 'recuperacao', label: 'Recuperação' },
    ],
    tutoring_kinds: [
      { value: 'tutoria', label: 'Tutoria individual', color: 'teal' },
      { value: 'reuniao_familia', label: 'Reunião com a família', color: 'yellow' },
      { value: 'orientacao', label: 'Orientação de estudos', color: 'green' },
    ],
    tutoring_topics: [
      { value: 'familia', label: 'Família' },
      { value: 'valores', label: 'Valores éticos' },
      { value: 'estudos', label: 'Dificuldades de estudo' },
      { value: 'metas', label: 'Metas e projeto de vida' },
      { value: 'convivencia', label: 'Convivência e socialização' },
      { value: 'emocional', label: 'Bem-estar emocional' },
      { value: 'vestibular', label: 'Vestibular / vestibulinho' },
    ],
    guardian_relation: [
      { value: 'Mãe', label: 'Mãe' },
      { value: 'Pai', label: 'Pai' },
      { value: 'Avó/Avô', label: 'Avó / Avô' },
      { value: 'Tia/Tio', label: 'Tia / Tio' },
      { value: 'Responsável legal', label: 'Responsável legal' },
      { value: 'O próprio aluno', label: 'O próprio aluno (maior de idade)' },
    ],
    year_status: [
      { value: 'planejamento', label: 'Em planejamento', color: 'gray' },
      { value: 'aberto', label: 'Em andamento', color: 'green' },
      { value: 'encerrado', label: 'Encerrado', color: 'gray' },
    ],
  },

  // Campos extras que a escola quiser nos cadastros, sem mexer no banco.
  // Tipos: text, textarea, number, date, boolean, select (com options).
  custom_fields: {
    students: [
      { name: 'cf_transporte', label: 'Usa transporte escolar?', type: 'boolean' },
      { name: 'cf_cadunico', label: 'Família no CadÚnico?', type: 'boolean' },
      { name: 'cf_como_conheceu', label: 'Como conheceu o Sanquim?', type: 'select',
        options: ['Igreja', 'Indicação de amigo', 'Redes sociais', 'Escola', 'Outro'] },
    ],
    teachers: [
      { name: 'cf_termo_voluntariado', label: 'Termo de voluntariado assinado?', type: 'boolean' },
    ],
    classes: [],
  },
};

// Etapas e regras padrão por tipo de curso (usadas quando um curso novo é criado)
export const DEFAULT_TERMS = {
  bimestral: [
    { key: 'B1', name: '1º Bimestre', weight: 1 },
    { key: 'B2', name: '2º Bimestre', weight: 1 },
    { key: 'B3', name: '3º Bimestre', weight: 1 },
    { key: 'B4', name: '4º Bimestre', weight: 1 },
  ],
  ciclos: [
    { key: 'C1', name: '1º Ciclo de simulados', weight: 1 },
    { key: 'C2', name: '2º Ciclo de simulados', weight: 1 },
    { key: 'C3', name: '3º Ciclo de simulados', weight: 1 },
    { key: 'C4', name: '4º Ciclo de simulados', weight: 1 },
  ],
  modulos: [
    { key: 'M1', name: 'Módulo 1', weight: 1 },
    { key: 'M2', name: 'Módulo 2', weight: 1 },
  ],
};
