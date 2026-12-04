// O Calendário de Reuniões no design system (issue #2413, PRD #2342, ADR 0118).
//
// Três leituras que a tela faz do dado da reunião, sem deduzir cor: o papel de
// quem vê (que pinta o evento da grade), a etapa da ata (que pinta o cabeçalho
// do grupo da Lista) e o selo (que pinta pelo Nível do prazo do servidor e fica
// cinza quando a reunião não tem prazo).

import type { EtapaDoGrupo } from "@/components/ui/CabecalhoDeGrupo";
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

/** Os estados em que a ata não espera mais ninguém. */
const ESTADOS_FECHADOS = new Set(["ASSINADA", "APROVADA", "CANCELADA", "NAO_INSTALADA"]);

/** Se a ata da reunião já fechou: assinada, aprovada, desmarcada ou sem quórum. */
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

export interface GrupoDaAgenda {
  chave: "por-fechar" | "proximas" | "aconteceram";
  titulo: string;
  etapa: EtapaDoGrupo;
  eventos: EventoCalendario[];
}

/**
 * Os grupos da Lista, pela etapa da ata: as atas por fechar (já passou, ou a
 * ata andou e ainda não fechou), as próximas (programadas de hoje em diante) e
 * as que já aconteceram (ata fechada). Grupo vazio não aparece.
 */
export function gruposDaAgenda(eventos: readonly EventoCalendario[], hoje: string): GrupoDaAgenda[] {
  const quando = (e: EventoCalendario) => `${e.data} ${e.hora_inicio ?? "99"}`;
  const emOrdem = [...eventos].sort((a, b) => quando(a).localeCompare(quando(b)));
  const porFechar: EventoCalendario[] = [];
  const proximas: EventoCalendario[] = [];
  const aconteceram: EventoCalendario[] = [];
  for (const evento of emOrdem) {
    if (ataFechada(evento)) aconteceram.push(evento);
    else if (evento.data < hoje || evento.status_ata !== "PROGRAMADA") porFechar.push(evento);
    else proximas.push(evento);
  }
  const grupos: GrupoDaAgenda[] = [
    { chave: "por-fechar", titulo: "Atas por fechar", etapa: "aguarda-comecar", eventos: porFechar },
    { chave: "proximas", titulo: "Próximas", etapa: "em-andamento", eventos: proximas },
    // A mais recente primeiro: quem olha o que passou procura o último.
    { chave: "aconteceram", titulo: "Já aconteceram", etapa: "encerrado", eventos: aconteceram.reverse() },
  ];
  return grupos.filter((grupo) => grupo.eventos.length > 0);
}
