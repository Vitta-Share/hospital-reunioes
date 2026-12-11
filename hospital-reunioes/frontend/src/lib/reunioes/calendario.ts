// O Calendário de Reuniões no design system (issue #2413, PRD #2342, ADR 0118).
//
// As leituras que a tela faz do dado da reunião, sem deduzir cor: o papel de
// quem vê (que pinta o evento da grade) e o selo (que pinta pelo Nível do prazo
// do servidor e fica cinza quando a reunião não tem prazo). Os grupos da
// referência moram na lista de Reuniões (`lista.ts`).

import type { NivelDoPrazo } from "@/components/ui/SeloDeSituacao";

export interface EventoCalendario {
  id_reuniao: string;
  data: string;
  hora_inicio: string | null;
  tipo: string | null;
  titulo: string | null;
  objetivo: string | null;
  status_ata: string;
  facilitador_id?: string | null;
  id_grupo_recorrencia?: string | null;
  nome_grupo_recorrencia?: string | null;
  participantes: { id: string; nome: string; cargo: string }[];
  /** O Nível do prazo que o servidor calculou pelo estado da Ata (issue #2413). */
  nivel_do_prazo?: number | null;
  /** O rótulo curto do selo, que vem junto com o nível. */
  rotulo_do_selo?: string | null;
  /** Se quem vê é Signatária e ainda não assinou (o Registro de Aceites). */
  falta_minha_assinatura?: boolean;
  /** O nome de quem conduz, quando ele não está entre os participantes. */
  facilitador_nome?: string | null;
}

/**
 * O papel de quem está vendo (`PLATAFORMA.md` 4.17): conduz, participa, ata
 * parada (já passou e a ata ainda não fechou) ou já aconteceu.
 */
export type PapelNoCalendario = "conduz" | "participa" | "precisa" | "encerrada";

/** O texto de cada papel, na ordem da legenda. */
export const PAPEIS_DA_LEGENDA: readonly { papel: PapelNoCalendario; rotulo: string }[] = [
  { papel: "conduz", rotulo: "Você conduz" },
  { papel: "participa", rotulo: "Você participa" },
  { papel: "precisa", rotulo: "Ata parada" },
  { papel: "encerrada", rotulo: "Já aconteceu" },
];

/** Os estados em que a ata não espera mais ninguém (os mesmos `FECHADAS` do backend). */
const ESTADOS_FECHADOS = new Set(["ASSINADA", "APROVADA", "CANCELADA", "NAO_INSTALADA", "MIGRADA"]);

/** Se a ata da reunião já fechou: assinada, aprovada, desmarcada, sem quórum ou legada importada. */
export function ataFechada(evento: Pick<EventoCalendario, "status_ata">): boolean {
  return ESTADOS_FECHADOS.has(evento.status_ata);
}

/**
 * O papel de quem vê nesta reunião, pelo dado: a data, o estado da ata e o
 * facilitador. A reunião de um dia que já passou é "ata parada" se a ata não
 * fechou e "já aconteceu" se fechou; a de hoje em diante é "conduz" para o
 * facilitador e "participa" para os outros.
 */
export function papelDoEvento(
  evento: Pick<EventoCalendario, "data" | "status_ata" | "facilitador_id">,
  idDeQuemVe: string | null,
  hoje: string,
): PapelNoCalendario {
  if (evento.data < hoje) return ataFechada(evento) ? "encerrada" : "precisa";
  return idDeQuemVe !== null && evento.facilitador_id === idDeQuemVe ? "conduz" : "participa";
}

/** O fundo e o texto do evento de cada papel, em token (`PLATAFORMA.md` 4.17). */
export const COR_DO_PAPEL: Record<PapelNoCalendario, { fundo: string; texto: string }> = {
  conduz: { fundo: "var(--azul-100)", texto: "var(--azul-800)" },
  participa: { fundo: "var(--cinza-100)", texto: "var(--cinza-900)" },
  precisa: { fundo: "var(--cor-atencao-fundo)", texto: "var(--cor-atencao-texto)" },
  encerrada: { fundo: "transparent", texto: "var(--cor-texto-secundario)" },
};

/** O que o selo diz de cada estado da ata, em até 20 letras. */
const ROTULO_DO_ESTADO: Record<string, string> = {
  PROGRAMADA: "Programada",
  PROCESSANDO: "Processando",
  AGUARDANDO_VALIDACAO: "Ata para validar",
  AGUARDANDO_ASSINATURA: "Aguarda assinatura",
  ASSINADA: "Assinada",
  APROVADA: "Aprovada",
  ERRO: "Erro na ata",
  CANCELADA: "Desmarcada",
  NAO_INSTALADA: "Não instalada",
};

function nivelValido(valor: unknown): valor is NivelDoPrazo {
  return typeof valor === "number" && Number.isInteger(valor) && valor >= 0 && valor <= 5;
}

/**
 * O selo da reunião na Lista. Com o Nível do prazo do servidor, a cor e o
 * rótulo são os dele; sem nível (a agenda não tem prazo), o selo é cinza e
 * diz o estado da ata. A tela nunca deduz a cor.
 */
export function seloDaReuniao(
  evento: Pick<EventoCalendario, "status_ata" | "nivel_do_prazo" | "rotulo_do_selo">,
): { nivel: NivelDoPrazo; rotulo: string } {
  const doEstado = ROTULO_DO_ESTADO[evento.status_ata] ?? evento.status_ata;
  if (!nivelValido(evento.nivel_do_prazo)) return { nivel: 0, rotulo: doEstado };
  return { nivel: evento.nivel_do_prazo, rotulo: evento.rotulo_do_selo?.trim() || doEstado };
}

/**
 * A janela da lista de Reuniões e da Lista do Calendário (issue #2413): 90
 * dias para trás e 60 à frente, mais as Atas ainda abertas de antes.
 */
export const DIAS_PARA_TRAS = 90;
export const DIAS_PARA_FRENTE = 60;

/** `AAAA-MM-DD` no fuso de quem vê. */
export function chaveDoDia(data: Date): string {
  return `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, "0")}-${String(data.getDate()).padStart(2, "0")}`;
}

/** O dia que fica `dias` depois de hoje (antes, com número negativo). */
export function diasDepoisDeHoje(dias: number): string {
  const data = new Date();
  data.setDate(data.getDate() + dias);
  return chaveDoDia(data);
}

export interface DiaDaGrade {
  /** `AAAA-MM-DD`. */
  dia: string;
  data: Date;
  /** Do mês vizinho: o número fica apagado. */
  fora: boolean;
}

/**
 * A grade do Mês da referência: semanas de segunda a domingo, com os dias
 * dos meses vizinhos que completam a primeira e a última semana.
 */
export function gradeDoMesComVizinhos(ano: number, mes: number): DiaDaGrade[] {
  const primeiro = new Date(ano, mes, 1);
  // Segunda é 0, domingo é 6.
  const recuo = (primeiro.getDay() + 6) % 7;
  const ultimo = new Date(ano, mes + 1, 0);
  const avanco = 6 - ((ultimo.getDay() + 6) % 7);
  const total = recuo + ultimo.getDate() + avanco;
  return Array.from({ length: total }, (_, i) => {
    const data = new Date(ano, mes, 1 - recuo + i);
    return { dia: chaveDoDia(data), data, fora: data.getMonth() !== mes };
  });
}

/** A Lista do Calendário: corrida, por data e hora, sem grupos (os grupos moram em Reuniões). */
export function listaCorrida(eventos: readonly EventoCalendario[]): EventoCalendario[] {
  const quando = (e: EventoCalendario) => `${e.data} ${e.hora_inicio ?? "99"}`;
  return [...eventos].sort((a, b) => quando(a).localeCompare(quando(b)));
}
