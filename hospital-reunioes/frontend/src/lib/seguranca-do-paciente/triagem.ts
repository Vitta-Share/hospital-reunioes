/**
 * A tela de triagem do Núcleo (issue #1992, PRD #1979): os tipos que a API
 * devolve, os rótulos da tela e as regras que a tela aplica antes de enviar.
 * Quem decide de verdade é o servidor; aqui a tela só não oferece o que ele
 * vai recusar.
 *
 * Desde a issue #2532 o tipo é o do formulário do Núcleo no Notivisa (tipo,
 * sublista com as opções exatas e sistema de destino), e o evento da lista
 * "possível" conta as 72 horas até a Presidência confirmar ou descartar, com
 * o motivo.
 */

export const ORIENTACAO_DA_TRIAGEM =
  "Leia o relato, confira a sugestão e confirme. Se discordar, ajuste: o sistema aprende com a diferença.";
export const ORIENTACAO_DO_CASO_GRAVE = "Caso grave: confirme cada campo. O prazo legal já está correndo.";

export interface ItemDaFila {
  id: string;
  protocolo: string;
  criado_em: string;
  data_ocorrencia: string | null;
  setor: string | null;
  grave_ou_morte: boolean | null;
  faixa: string | null;
  assunto: string | null;
  classificar_manualmente: boolean;
  /** Sugestão nas faixas D ou E sem conferência campo a campo (issue #2002). */
  cabe_no_lote: boolean;
  /** As 72 horas do evento da lista "possível", enquanto ninguém decide (issue #2532). */
  prazo_provisorio?: string | null;
}

/** O que `GET /nsp/triagem` devolve: a fila e se a aprovação em lote está ligada. */
export interface RespostaDaFila {
  fila: ItemDaFila[];
  lote_ligado: boolean;
}

export interface Evento {
  situacao: "sim" | "possivel" | "nao" | null;
  item: number | null;
  motivo: string | null;
}

/** A resposta de uma pergunta da sublista: uma opção, ou várias no local da queda. */
export type Sublista = Record<string, string | string[]>;

/** O tipo do Notivisa, a sublista e o sistema de destino. */
export interface NoNotivisa {
  tipo: string | null;
  sublista: Sublista;
  destino: string | null;
}

/** Um dos 22 tipos do formulário do Núcleo, com as perguntas da sublista. */
export interface TipoDoNotivisa {
  nome: string;
  sublista: { pergunta: string; opcoes: string[]; multipla: boolean }[];
}

export interface LinhaDeTriagem {
  assunto: string;
  natureza: string;
  grau_de_dano: string;
  notivisa: NoNotivisa;
  incidente: string | null;
  evento: Evento;
  iras: boolean;
  risco_de_imagem: boolean;
  protocolo_basico: string;
  canais: string[];
  motivo_do_encaminhamento: string | null;
  faixa: string;
  revisao: string;
  justificativa: string | null;
  confianca: "alta" | "media" | "baixa" | null;
  motivo_da_confianca: string | null;
  alertas: string[];
  perguntas_de_esclarecimento: string[];
  divergencias: string[] | null;
  frequencia: string | null;
  prioridade: string | null;
}

export interface CasoParecido {
  id: string;
  protocolo: string;
  data_ocorrencia: string;
  estado: string;
  assunto: string | null;
}

export interface Cortes {
  janela_meses: number;
  incomum_a_partir: number;
  ocasional_a_partir: number;
  frequente_a_partir: number;
}

/** Os cortes na Configuração: o servidor diz se a pessoa edita (issue #2154). */
export interface CortesDaConfiguracao extends Cortes {
  pode_editar: boolean;
}

export interface Contexto {
  recorrencia: number | null;
  janela_da_recorrencia_dias: number;
  parecidos: CasoParecido[];
  anteriores: number | null;
  frequencia: string | null;
  prioridade: string | null;
  cortes: Cortes;
}

/** A classificação que a pessoa envia ao ajustar ou ao classificar à mão. */
export interface Classificacao {
  assunto: string;
  natureza: string;
  grau_de_dano: string;
  notivisa: { tipo: string; sublista: Sublista; destino: string };
  incidente: string;
  evento_situacao: string;
  evento_item: number | null;
  evento_motivo: string;
  iras: boolean;
  risco_de_imagem: boolean;
  protocolo_basico: string;
  canais: string[];
}

export const CLASSIFICACAO_EM_BRANCO: Classificacao = {
  assunto: "",
  natureza: "",
  grau_de_dano: "",
  notivisa: { tipo: "", sublista: {}, destino: "" },
  incidente: "",
  evento_situacao: "",
  evento_item: null,
  evento_motivo: "",
  iras: false,
  risco_de_imagem: false,
  protocolo_basico: "",
  canais: ["NSP"],
};

/** O ajuste parte da sugestão. O "possível" não vem: a pessoa confirma ou
 * descarta, e escreve o motivo. */
export function classificacaoDaSugestao(s: LinhaDeTriagem): Classificacao {
  const possivel = s.evento.situacao === "possivel";
  return {
    assunto: s.assunto,
    natureza: s.natureza,
    grau_de_dano: s.grau_de_dano,
    notivisa: {
      tipo: s.notivisa?.tipo ?? "",
      sublista: { ...(s.notivisa?.sublista ?? {}) },
      destino: s.notivisa?.destino ?? "",
    },
    incidente: s.incidente ?? "",
    evento_situacao: possivel ? "" : (s.evento.situacao ?? "nao"),
    evento_item: s.evento.item,
    evento_motivo: possivel ? "" : (s.evento.motivo ?? ""),
    iras: s.iras,
    risco_de_imagem: s.risco_de_imagem,
    protocolo_basico: s.protocolo_basico,
    canais: [...s.canais],
  };
}

type Opcoes = { valor: string; rotulo: string }[];

export const NATUREZAS: Opcoes = [
  { valor: "circunstancia_de_risco", rotulo: "Circunstância de risco" },
  { valor: "quase_erro", rotulo: "Quase erro" },
  { valor: "incidente_sem_dano", rotulo: "Incidente sem dano" },
  { valor: "evento_adverso", rotulo: "Evento adverso" },
  { valor: "nao_e_do_nsp", rotulo: "Não é do Núcleo" },
  { valor: "indeterminada", rotulo: "Indeterminada" },
];

export const GRAUS_DE_DANO: Opcoes = [
  { valor: "nenhum", rotulo: "Nenhum" },
  { valor: "leve", rotulo: "Leve" },
  { valor: "moderado", rotulo: "Moderado" },
  { valor: "grave", rotulo: "Grave" },
  { valor: "obito", rotulo: "Óbito" },
  { valor: "nao_se_aplica", rotulo: "Não se aplica" },
];

export const SITUACOES_DA_LISTA: Opcoes = [
  { valor: "nao", rotulo: "Não" },
  { valor: "possivel", rotulo: "Possível" },
  { valor: "sim", rotulo: "Sim" },
];

/** O que a pessoa escolhe: o "possível" é só do agente. */
export const SITUACOES_DA_DECISAO: Opcoes = SITUACOES_DA_LISTA.filter((o) => o.valor !== "possivel");

/** O grau de dano com as palavras da seção 2 do Notivisa. */
export const GRAUS_NO_NOTIVISA: Record<string, string> = {
  nenhum: "Nenhum (incidente sem dano)",
  leve: "Leve",
  moderado: "Moderado",
  grave: "Grave",
  obito: "Óbito em decorrência do evento adverso",
};

/** O sistema de destino: o formulário do Núcleo ou o setor que notifica fora dele. */
export const DESTINOS: Opcoes = [
  { valor: "notivisa", rotulo: "Notivisa, formulário do Núcleo" },
  { valor: "medicamento", rotulo: "Farmácia, no VigiMed" },
  { valor: "infeccao", rotulo: "CCIH, no Notivisa 1.0" },
  { valor: "transfusao", rotulo: "Agência Transfusional, no Notivisa 1.0" },
  { valor: "nenhum", rotulo: "Nenhum, não é do Núcleo" },
];

export const PROTOCOLOS_BASICOS: Opcoes = [
  { valor: "nenhum", rotulo: "Nenhum" },
  { valor: "identificacao", rotulo: "Identificação do paciente" },
  { valor: "higiene_das_maos", rotulo: "Higiene das mãos" },
  { valor: "cirurgia_segura", rotulo: "Cirurgia segura" },
  { valor: "medicamentos", rotulo: "Medicamentos" },
  { valor: "quedas", rotulo: "Quedas" },
  { valor: "lesao_por_pressao", rotulo: "Lesão por pressão" },
];

export const CANAIS: Opcoes = [
  { valor: "NSP", rotulo: "Núcleo" },
  { valor: "OUV", rotulo: "Ouvidoria" },
  { valor: "COND", rotulo: "Canal de Conduta" },
  { valor: "SST", rotulo: "Segurança do Trabalho" },
  { valor: "QT", rotulo: "Queixa técnica" },
  { valor: "FORA", rotulo: "Fora de escopo" },
];

// Os destinos do botão Encaminhar (issues #1995 e #1996), na ordem do envio.
// `pedeSetor`: o destino vai ao titular do setor da taxonomia que a
// Presidência escolhe, com o botão "Recebido" no e-mail.
export const DESTINOS_DO_ENCAMINHAMENTO: { valor: string; rotulo: string; explicacao: string; pedeSetor?: boolean }[] = [
  { valor: "nucleo", rotulo: "Núcleo", explicacao: "O caso continua na triagem do Núcleo, junto do outro destino." },
  { valor: "ouvidoria", rotulo: "Ouvidoria", explicacao: "O ouvidor recebe por e-mail o protocolo, o motivo e o relato." },
  {
    valor: "canal_de_conduta",
    rotulo: "Canal de Conduta",
    explicacao: "Nada é enviado: a tela mostra como orientar quem notificou.",
  },
  {
    valor: "seguranca_do_trabalho",
    rotulo: "Segurança do Trabalho",
    explicacao: 'O titular do setor recebe um e-mail com o resumo e o botão "Recebido".',
    pedeSetor: true,
  },
  {
    valor: "queixa_tecnica",
    rotulo: "Queixa técnica",
    explicacao: 'Farmácia ou Engenharia Clínica: o titular recebe um e-mail com o resumo e o botão "Recebido".',
    pedeSetor: true,
  },
  {
    valor: "fora_de_escopo",
    rotulo: "Fora de escopo",
    explicacao: "Encerra o caso com uma orientação a quem notificou. Vai sozinho.",
  },
];

export const CONFIANCAS: Record<string, string> = { alta: "alta", media: "média", baixa: "baixa" };
export const FREQUENCIAS: Record<string, string> = {
  remoto: "Remota",
  incomum: "Incomum",
  ocasional: "Ocasional",
  frequente: "Frequente",
};
export const PRIORIDADES: Record<string, string> = { alta: "Alta", moderada: "Moderada", baixa: "Baixa" };

/** Os campos que a Presidência confere um a um, na ordem da tela. */
export const CAMPOS: { campo: string; rotulo: string }[] = [
  { campo: "assunto", rotulo: "Assunto" },
  { campo: "natureza", rotulo: "Natureza" },
  { campo: "grau_de_dano", rotulo: "Grau de dano" },
  { campo: "notivisa", rotulo: "Tipo do Notivisa" },
  { campo: "incidente", rotulo: "Incidente" },
  { campo: "evento", rotulo: "Evento que nunca deveria ocorrer" },
  { campo: "iras", rotulo: "IRAS" },
  { campo: "risco_de_imagem", rotulo: "Risco de imagem" },
  { campo: "protocolo_basico", rotulo: "Protocolo básico" },
  { campo: "canais", rotulo: "Canal" },
  { campo: "faixa", rotulo: "Faixa" },
];

export const MOTIVOS_DA_CONFERENCIA: Record<string, string> = {
  faixa: "Faixa A ou B.",
  morte: "O relato fala em morte.",
  evento_possivel: "Evento que nunca deveria ocorrer marcado como possível.",
  grave_marcado: "Quem notificou marcou grave, e a sugestão ficou abaixo da faixa B.",
  agente: "O agente pediu a conferência campo a campo.",
};

export function rotulo(opcoes: Opcoes, valor: string | null | undefined): string {
  return opcoes.find((o) => o.valor === valor)?.rotulo ?? valor ?? "";
}

export function rotuloDaFaixa(faixa: string | null | undefined): string {
  if (!faixa) return "Sem faixa";
  return faixa === "nao_se_aplica" ? "Faixa não se aplica" : `Faixa ${faixa}`;
}

/** A recorrência como a tela mostra: "3ª ocorrência deste tipo neste setor em 60 dias". */
export function textoDaRecorrencia(contexto: Contexto): string | null {
  if (contexto.recorrencia === null) return null;
  return `${contexto.recorrencia}ª ocorrência deste tipo neste setor em ${contexto.janela_da_recorrencia_dias} dias`;
}

/** O que a recorrência compara: o tipo do Notivisa, ou o destino externo. */
export function tipoDaRecorrencia(n: { tipo: string | null; destino: string | null }): string {
  if (n.tipo) return n.tipo;
  return n.destino && !["notivisa", "nenhum"].includes(n.destino) ? n.destino : "";
}

/** A faixa pela regra de coerência do Anexo B, a mesma do servidor: o
 * "possível" já acende a faixa A, provisória. */
export function faixaEsperada(natureza: string, grauDeDano: string, situacaoDaLista: string): string {
  if (grauDeDano === "obito" || situacaoDaLista === "sim" || situacaoDaLista === "possivel") return "A";
  if (grauDeDano === "grave") return "B";
  if (grauDeDano === "moderado") return "C";
  if (grauDeDano === "leve" || natureza === "incidente_sem_dano") return "D";
  if (natureza === "quase_erro" || natureza === "circunstancia_de_risco") return "E";
  return "nao_se_aplica";
}

/** Confirmar só libera, na revisão campo a campo, com todos os campos marcados. */
export function podeConfirmar(campoACampo: boolean, marcados: ReadonlySet<string>): boolean {
  return !campoACampo || CAMPOS.every(({ campo }) => marcados.has(campo));
}

/** A classificação completa o bastante para ir ao servidor. `exigeMotivo`:
 * a sugestão marcou o evento da lista como possível. */
export function classificacaoPreenchida(c: Classificacao, exigeMotivo = false): boolean {
  return Boolean(
    c.assunto.trim() &&
      c.natureza &&
      c.grau_de_dano &&
      c.notivisa.destino &&
      (c.notivisa.destino !== "notivisa" || c.notivisa.tipo) &&
      c.evento_situacao &&
      c.evento_situacao !== "possivel" &&
      (!exigeMotivo || c.evento_motivo.trim()) &&
      (c.evento_situacao === "nao" || c.evento_item !== null) &&
      c.protocolo_basico &&
      c.canais.length > 0
  );
}
