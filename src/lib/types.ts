export type Recorrencia = 'diaria' | 'semanal' | 'mensal' | null
export type StatusEvento = 'pendente' | 'concluido' | 'cancelado'
/** compromisso (padrão) | auditorio = evento no auditório do escritório (0023) */
export type TipoEvento = 'compromisso' | 'auditorio'

export type Evento = {
  id: string
  user_id: string
  titulo: string
  descricao: string | null
  inicio: string // ISO (timestamptz)
  fim: string | null
  lembrar_min_antes: number
  adiar_ate: string | null
  lembrete_enviado_em: string | null
  recorrencia: Recorrencia
  status: StatusEvento
  transcricao: string | null
  /** avisos já enviados no ciclo atual (1º + reenvios) */
  lembretes_enviados: number
  /** série recorrente: mesma para todas as ocorrências */
  serie_id: string | null
  ocorrencia_n: number | null
  /** null = do dono da conta; nome = membro da equipe */
  responsavel: string | null
  tipo: TipoEvento
  /** repetição calculada (ainda não gravada no banco): só para exibir no calendário */
  prevista?: boolean
}

/** Preferências da pessoa (agenda.perfis) */
export type Perfil = {
  id: string
  nome: string | null
  fuso: string
  reenviar_a_cada_min: number
  max_reenvios: number
  equipe: string[]
}

// ---- aba Apartamentos (dados do escritório, compartilhados entre os usuários habilitados) ----

export type StatusUnidade = 'vago' | 'ocupado'

/** Apartamento ou sala (agenda.unidades) */
export type Unidade = {
  id: string
  predio_id: string
  /** como está na porta: "304", "12" */
  numero: string
  status: StatusUnidade
  /** início do status atual; null = não se sabe (veio da carga inicial) */
  status_desde: string | null
  atualizado_em: string | null
  atualizado_por_nome: string | null
}

/** Prédio com as suas unidades (agenda.predios) */
export type Predio = {
  id: string
  nome: string
  /** 'imovel' = casa de temporada: uma unidade só, chamada pelo nome do imóvel */
  tipo_unidade: 'apartamento' | 'sala' | 'imovel'
  /** locacao = prédio de apartamentos/salas; temporada = casa de temporada */
  categoria: 'locacao' | 'temporada'
  /** quem pode mudar o status (null = qualquer habilitado); nome para a tela */
  editavel_por_nome: string | null
  /** calculado no app: a pessoa logada pode mudar o status das unidades deste prédio */
  pode_alterar: boolean
  ordem: number
  unidades: Unidade[]
}

/** O que a IA devolve e o usuário confere antes de salvar */
export type Rascunho = {
  titulo: string
  descricao: string | null
  inicio: string
  fim: string | null
  lembrar_min_antes: number
  recorrencia: Recorrencia
  transcricao: string | null
  /** de quem é (equipe); null = do dono da conta */
  responsavel?: string | null
  /** evento do auditório? (sugerido pela fala; a pessoa confirma) */
  tipo?: TipoEvento
}

// ---------------------------------------------------------------
// Ordens de Serviço (schema agenda, migration 0004)
// ---------------------------------------------------------------
export type StatusOS = 'aberta' | 'em_andamento' | 'aguardando_peca' | 'concluida' | 'cancelada'
export type TipoOS = 'corretiva' | 'preventiva' | 'instalacao' | 'garantia' | 'vistoria' | 'outro'
export type PrioridadeOS = 'baixa' | 'media' | 'alta' | 'urgente'
export type MomentoFoto = 'antes' | 'durante' | 'depois'

export type OrdemServico = {
  id: string
  user_id: string
  numero: string
  cliente: string
  unidade: string | null
  solicitante: string | null
  contato: string | null
  tecnico: string | null
  tipo: TipoOS
  prioridade: PrioridadeOS
  equipamento: string | null
  marca: string | null
  modelo: string | null
  numero_serie: string | null
  patrimonio: string | null
  problema: string
  diagnostico: string | null
  servico_executado: string | null
  pecas: string | null
  observacoes: string | null
  valor: number | null
  status: StatusOS
  prazo: string | null
  aberta_em: string
  iniciada_em: string | null
  concluida_em: string | null
  cancelada_em: string | null
  motivo_cancelamento: string | null
  atualizada_em: string
  equipe_id: string | null
  tecnico_id: string | null
  /** apartamento/sala/casa (agenda.unidades); null = OS fora de imóvel */
  unidade_id: string | null
  /** prédio da OS: o da unidade, ou o prédio todo quando unidade_id é nulo (0020) */
  predio_id: string | null
  /** "Prédio · Apto 304" | "Prédio · prédio todo", gravado pelo banco no vínculo */
  unidade_rotulo: string | null
  /** resposta ao fechar: teve gasto? (null = ainda não respondido) */
  teve_gasto: boolean | null
  /** com o quê e quanto */
  gastos: Gasto[]
  /** soma dos gastos, calculada pelo banco */
  gasto_total: number
  categoria: string | null
  checklist: ItemChecklist[]
  assinatura_caminho: string | null
  assinatura_nome: string | null
  assinado_em: string | null
}

/** Um gasto da OS: com o quê e quanto (R$) */
export type Gasto = { descricao: string; valor: number }

export type RespostaChecklist = 'ok' | 'nao_ok' | 'na' | null
export type ItemChecklist = { item: string; resposta: RespostaChecklist; obs?: string }


/** Campos que a pessoa preenche (o resto o servidor carimba) */
export type DadosOS = Pick<
  OrdemServico,
  | 'cliente' | 'unidade' | 'solicitante' | 'contato' | 'tecnico' | 'tipo' | 'prioridade'
  | 'equipamento' | 'marca' | 'modelo' | 'numero_serie' | 'patrimonio' | 'problema'
  | 'diagnostico' | 'servico_executado' | 'pecas' | 'observacoes' | 'valor' | 'prazo'
  | 'equipe_id' | 'tecnico_id' | 'categoria' | 'unidade_id' | 'predio_id'
>

export type FotoOS = {
  id: string
  os_id: string
  momento: MomentoFoto
  caminho: string
  legenda: string | null
  tamanho_bytes: number | null
  largura: number | null
  altura: number | null
  criado_em: string
  /** URL assinada temporária (preenchida no app) */
  url?: string
}

export type HistoricoOS = {
  id: number
  quando: string
  acao: 'abertura' | 'status' | 'foto_incluida' | 'foto_removida' | 'edicao' | 'atribuicao' | 'assinatura' | 'assinatura_removida'
  autor_nome: string | null
  de: string | null
  para: string | null
  detalhe: string | null
}
