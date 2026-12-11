import type { CasoAberto as CasoAbertoDoNucleo } from "@/components/seguranca-do-paciente/CasoDoNucleo";
import type { Dossie } from "@/components/ouvidoria/Dossie";
import type { CasoAberto as CasoDoComite } from "@/lib/conduta/comite";
import type { PedidoDeProrrogacao } from "@/lib/ouvidoria/setor";

import { PESSOAS, type Acesso } from "../acessos";
import type { RotaFicticia } from "../rotas";
import { dia, momento } from "./datas";

/*
 * As páginas de um caso (issue #2408): um caso da Ouvidoria, um do NSP, um do
 * Comitê de Conduta e uma Reunião Programada, para a conferência por foto.
 */

const COM_OUVIDORIA: Acesso[] = ["ouvidoria", "super_admin", "secretaria", "facilitador"];
const PROTOCOLO_DA_OUVIDORIA = "OUV-2026-0482";
const ID_DA_OUVIDORIA = "manif-3";

const DOSSIE: Dossie = {
  id: ID_DA_OUVIDORIA,
  protocolo: PROTOCOLO_DA_OUVIDORIA,
  assunto: "Refeição chegou fria ao quarto",
  data_abertura: momento(-11),
  prazo_resposta: dia(4),
  status: "aguardando_area",
  tipo_manifestacao: "reclamacao",
  categoria: "Atendimento",
  setor: "Ala Exemplo",
  resumo:
    "A acompanhante conta que a refeição do jantar chegou fria ao quarto por três noites seguidas. Enviado à Ala Exemplo, que está com o prazo estourado.",
  relato_integral:
    "Estou acompanhando a minha mãe fictícia no quarto modelo e por três noites o jantar chegou frio. Avisei a copa e nada mudou.",
  manifestante_nome: "Pessoa Manifestante Fictícia",
  manifestante_contato: "manifestante@exemplo.invalid",
  manifestante_vinculo: "acompanhante",
  anonimo: false,
  sigilo_reforcado: false,
  dados_incompletos: false,
  desfecho: null,
  desfecho_descricao: null,
  gravidade: "alto",
  prazo_area_em: momento(-4),
  validada_em: momento(-10),
  respondida_em: null,
  resposta_da_area: null,
  respondida_por_nome: null,
  encerrada_em: null,
  pausada_em: null,
  minutos_pausados: 0,
  reincidencia: false,
  reaberta_em: null,
  canal: "email",
  canal_setor: null,
  canal_ponto: null,
  natureza_informada: null,
  nivel_do_prazo: 5,
  rotulo_do_selo: "Vencido há 4 dias",
};

const PRORROGACOES: PedidoDeProrrogacao[] = [
  {
    id: "prorrogacao-1",
    justificativa: "A nutricionista responsável está de férias.",
    dias_uteis_pedidos: 5,
    prazo_anterior: dia(-4),
    prazo_novo: dia(3),
    status: "pendente",
    solicitada_em: momento(-1),
    solicitante_nome: PESSOAS.facilitador.participante.nome_completo,
    decidida_em: null,
    decidida_por_nome: null,
    decisao_justificativa: null,
    aprovacao_possivel: true,
    motivo_da_aprovacao: null,
  },
];

const DA_OUVIDORIA = new RegExp(`^/ouvidoria/manifestacoes/${ID_DA_OUVIDORIA}/`);

const CASO_DO_NSP: CasoAbertoDoNucleo = {
  id: "nsp-caso-2",
  protocolo: "NSP-2026-0101",
  estado: "em_triagem",
  origem: "modulo",
  relato:
    "Medicação de exemplo foi preparada com a dose trocada na troca de plantão e corrigida antes da aplicação.",
  leito_ou_atendimento: "Leito 7",
  setor: "Unidade Teste",
  data_ocorrencia: dia(-1),
  turno: "noite",
  chegou_ao_paciente: "nao",
  grave_ou_morte: true,
  criado_em: momento(-1),
  anonimo: false,
  notificante: { nome: "Pessoa Notificante Fictícia", contato: null },
  anexos: [{ id: "nsp-anexo-1", content_type: "application/pdf", tamanho_bytes: 182_000 }],
  encaminhamento_externo: null,
  faixa: null,
  faixa_sugerida: "A",
  categoria: "Erro de medicação",
  nivel_do_prazo: 3,
  rotulo_do_selo: "Aguarda triagem",
  prazos: [
    { marco: "notificacao_vigilancia", rotulo: "Notificação à vigilância sanitária", tipo: "legal", valor: 72, unidade: "horas corridas", vence_em: momento(2) },
    { marco: "complementacao", rotulo: "Complementação da notificação", tipo: "legal", valor: 60, unidade: "dias corridos", vence_em: momento(59) },
    { marco: "triagem", rotulo: "Triagem", tipo: "interno", valor: 1, unidade: "dia", vence_em: momento(0.2) },
  ],
  notificacao_externa: {
    sistema: "vigimed",
    rotulo: "VigiMed",
    prazo_legal: "72 horas",
    estado: "pendente",
  },
  linha_do_tempo: [
    { marco: "registrada", em: momento(-1), origem: "modulo" },
    { marco: "sugestao", em: momento(-1), faixa: "A" },
  ],
};

const CASO_DO_COMITE: CasoDoComite = {
  id: "caso-conduta-2",
  protocolo: "CC-2026-0015",
  etapa: "voto",
  rito: "completo",
  categoria: "A",
  situacao: "em_andamento",
  prazo_em: dia(19),
  prazo_vencido: false,
  faltam_dias: 19,
  nivel_do_prazo: 2,
  rotulo_do_selo: "No prazo",
  origem: "canal",
  recebido_em: momento(-41),
  membros_do_caso: [
    { id: "membro-1", nome: PESSOAS.presidente_comite.participante.nome_completo, papel: "coordenacao" },
    { id: "membro-2", nome: PESSOAS.membro_comite.participante.nome_completo, papel: "votante" },
    { id: "membro-3", nome: "Hugo Imaginário", papel: "votante" },
  ],
  pode_contestar_participacao: false,
  contestacoes_de_participacao: [],
  citados: [],
  relato: "Relato fictício de comentários humilhantes repetidos numa equipe modelo.",
  relator_nome: null,
  anexos: [],
  escopo: "dentro",
  destino: null,
  papel: "coordenacao",
  trilho: [
    { nome: "Triagem", estado: "concluida" },
    { nome: "Depoimentos", estado: "concluida" },
    { nome: "Relatório", estado: "concluida" },
    { nome: "Voto e ata", estado: "atual" },
    { nome: "Medida", estado: "pendente" },
    { nome: "Retorno e verificação", estado: "pendente" },
  ],
  o_que_fazer_agora: {
    frase: "Votar",
    botao: "Votar",
    como_fazer: [],
    acao: "votar",
    bloqueio: null,
  },
  contestacao: null,
  pode_contestar: false,
  prorrogacao: { justificativa: null, bloqueio: null },
  orientacao: null,
  triagem_em: momento(-38),
  conferida_em: momento(-37),
  encerrado_em: null,
  desfecho: null,
  depoimentos: [],
  avanco_da_apuracao: null,
  pode_registrar_afastamento: true,
  afastamentos: [],
  votacao: {
    rodada: 1,
    votantes: 3,
    votaram: 2,
    meu_voto: null,
    pode_votar: true,
    bloqueio_do_voto: null,
    reuniao_curta_convocada: false,
    rodadas: [],
    resultado: null,
    concluida: null,
    pode_concluir: false,
    bloqueio_da_conclusao: null,
  },
  trava: { itens: [], preenchida_em: null, pode_preencher: false, ciencia: [] },
  ata: { documento: null, pode_gerar: false, bloqueio_da_geracao: "A ata sai depois dos três votos.", pode_enviar: false },
  trilha: {
    linha_do_tempo: [],
    gavetas: [],
    conferencia: { intacta: true, linhas_adulteradas: [], texto: "A trilha confere." },
    pode_baixar_dossie: true,
  },
};

const ID_DA_REUNIAO = "reuniao-ficticia-1";
const FACILITADOR = PESSOAS.facilitador.participante;

const PARTICIPANTES_DA_REUNIAO = [
  { id: FACILITADOR.id, nome: FACILITADOR.nome_completo, cargo: "Coordenador fictício", email: FACILITADOR.email },
  { id: "00000000-0000-4000-8000-000000000041", nome: "Nina Hipotética", cargo: "Enfermeira fictícia", email: "nina@exemplo.invalid" },
  { id: "00000000-0000-4000-8000-000000000042", nome: "Otto Suposto", cargo: "Analista fictício", email: "otto@exemplo.invalid" },
  { id: "00000000-0000-4000-8000-000000000043", nome: "Paula Exemplar", cargo: "Médica fictícia", email: "paula@exemplo.invalid" },
];

const REUNIAO = {
  id_reuniao: ID_DA_REUNIAO,
  data: dia(0),
  tipo: "Ordinária",
  titulo: "Reunião da Diretoria Assistencial",
  objetivo: "1. Plano de ação da auditoria de prontuários\n2. Escala de enfermagem do terceiro andar\n3. Casos da Ouvidoria da semana",
  setor: "Setor Modelo",
  local: "Sala de reuniões modelo",
  codigo_gravacao: null,
  status_ata: "PROGRAMADA",
  total_acoes: 0,
  acoes_concluidas: 0,
  hora_inicio: "14:00",
  hora_fim: "15:00",
  json_ata: null,
  url_pdf_preliminar: null,
  url_pdf_assinado: null,
  url_transcricao: null,
  envelope_key_clicksign: null,
  data_assinatura: null,
  fonte: "AGENDAMENTO",
  created_at: momento(-7),
  facilitador_id: FACILITADOR.id,
  participantes_programada: PARTICIPANTES_DA_REUNIAO,
};

export const ROTAS_DAS_PAGINAS_DE_CASO: RotaFicticia[] = [
  {
    caminho: `/ouvidoria/manifestacoes/por-protocolo/${PROTOCOLO_DA_OUVIDORIA}`,
    acessos: COM_OUVIDORIA,
    responder: () => DOSSIE,
  },
  { caminho: `/ouvidoria/manifestacoes/${ID_DA_OUVIDORIA}/prorrogacoes`, acessos: COM_OUVIDORIA, responder: () => ({ prorrogacoes: PRORROGACOES }) },
  {
    caminho: DA_OUVIDORIA,
    acessos: COM_OUVIDORIA,
    responder: ({ caminho }) => {
      const lista = caminho.split("/").pop() ?? "";
      if (lista === "movimentos") return { movimentos: [], degradado: null };
      if (lista === "tentativas-contato") return { tentativas: [] };
      return { [lista]: [] };
    },
  },
  { caminho: `/nsp/notificacoes/${CASO_DO_NSP.id}`, acessos: ["nucleo_nsp"], responder: () => CASO_DO_NSP },
  {
    // Antes da triagem, o servidor recusa a designação com esta mensagem (422).
    caminho: `/nsp/designacao/${CASO_DO_NSP.id}`,
    acessos: ["nucleo_nsp"],
    responder: () => ({ status: 422, corpo: { detail: "Faça a triagem do caso antes de designar quem investiga." } }),
  },
  { caminho: `/comite-de-conduta/casos/${CASO_DO_COMITE.id}`, acessos: ["membro_comite", "presidente_comite"], responder: () => CASO_DO_COMITE },
  {
    caminho: `/comite-de-conduta/casos/${CASO_DO_COMITE.id}/convites`,
    acessos: ["membro_comite", "presidente_comite"],
    responder: ({ acesso }) => ({ pode_convidar: acesso === "presidente_comite", convidados: [] }),
  },
  { caminho: `/reunioes/${ID_DA_REUNIAO}`, responder: () => REUNIAO },
];
