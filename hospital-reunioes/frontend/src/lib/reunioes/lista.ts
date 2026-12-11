// A lista de Reuniões do visual novo (issue #2413, PRD #2342, ADR 0118).
//
// O que a tela lê do dado de cada Reunião, sem deduzir cor: o verbo da linha
// (pelo estado da Ata, pelo papel de quem vê e pelo `falta_minha_assinatura`
// do servidor), o grupo, a caixa de data, a legenda, os números e a frase da
// faixa, e os filtros.

import type { EtapaDoGrupo } from "@/components/ui/CabecalhoDeGrupo";
import type { CaixaDeData } from "@/components/ui/ListaDeLinhas";

import { ataFechada, type EventoCalendario } from "./calendario";

/** Quem vê a lista: o `id` (nulo enquanto o perfil carrega), se é a Secretária e o dia de hoje. */
export interface QuemVe {
  id: string | null;
  secretaria: boolean;
  /** `AAAA-MM-DD`. */
  hoje: string;
}

export type ChaveDoVerbo = "assinar" | "casar" | "validar" | "comecar" | "editar" | "abrir";

export interface VerboDaReuniao {
  chave: ChaveDoVerbo;
  rotulo: string;
  href: string;
}

/** Os verbos que pedem uma ação de quem vê (todo verbo que não é Abrir): a linha vai para "Precisam de você". */
const PEDEM_ACAO: ReadonlySet<ChaveDoVerbo> = new Set(["assinar", "casar", "validar", "comecar", "editar"]);

function conduz(evento: Pick<EventoCalendario, "facilitador_id">, id: string | null): boolean {
  return id !== null && evento.facilitador_id === id;
}

/**
 * O verbo da linha: Assinar a Ata quando o servidor diz que falta a
 * assinatura de quem vê; Casar os nomes, Validar a Ata e, na programada de
 * hoje, Começar a Ata para quem conduz; senão, Abrir. A Secretária edita a
 * programada e abre as outras.
 */
export function verboDaReuniao(evento: EventoCalendario, quem: QuemVe): VerboDaReuniao {
  const id = evento.id_reuniao;
  const abrir: VerboDaReuniao = { chave: "abrir", rotulo: "Abrir", href: `/reunioes/${id}` };
  if (quem.secretaria) {
    return evento.status_ata === "PROGRAMADA"
      ? { chave: "editar", rotulo: "Editar", href: `/secretaria/nova?edit=${id}` }
      : abrir;
  }
  if (evento.falta_minha_assinatura === true) return { chave: "assinar", rotulo: "Assinar a Ata", href: `/reunioes/${id}` };
  if (conduz(evento, quem.id)) {
    if (evento.status_ata === "AGUARDANDO_RESOLUCAO") return { chave: "casar", rotulo: "Casar os nomes", href: `/reunioes/${id}` };
    if (evento.status_ata === "AGUARDANDO_VALIDACAO") return { chave: "validar", rotulo: "Validar a Ata", href: `/reunioes/${id}` };
    if (evento.status_ata === "PROGRAMADA" && evento.data === quem.hoje) {
      return { chave: "comecar", rotulo: "Começar a Ata", href: `/reunioes/${id}/ata-guiada` };
    }
  }
  return abrir;
}

/** Se a linha pede uma ação de quem vê. */
export function precisaDeVoce(evento: EventoCalendario, quem: QuemVe): boolean {
  return PEDEM_ACAO.has(verboDaReuniao(evento, quem).chave);
}

export interface GrupoDasReunioes {
  chave: "precisam" | "proximas" | "aconteceram";
  titulo: string;
  etapa: EtapaDoGrupo;
  /** A mensagem do grupo vazio. */
  vazio: string;
  eventos: EventoCalendario[];
}

function quando(evento: EventoCalendario): string {
  return `${evento.data} ${evento.hora_inicio ?? "99"}`;
}

/**
 * Os três grupos da referência, sempre os três: "Precisam de você" (o verbo
 * pede ação), "Próximas" (de hoje em diante, Ata aberta) e "Já aconteceram"
 * (o resto). Os dois primeiros em data crescente; o último, a mais recente
 * primeiro.
 */
export function gruposDasReunioes(eventos: readonly EventoCalendario[], quem: QuemVe): GrupoDasReunioes[] {
  const emOrdem = [...eventos].sort((a, b) => quando(a).localeCompare(quando(b)));
  const precisam: EventoCalendario[] = [];
  const proximas: EventoCalendario[] = [];
  const aconteceram: EventoCalendario[] = [];
  for (const evento of emOrdem) {
    if (precisaDeVoce(evento, quem)) precisam.push(evento);
    else if (evento.data >= quem.hoje && !ataFechada(evento)) proximas.push(evento);
    else aconteceram.push(evento);
  }
  return [
    {
      chave: "precisam",
      titulo: "Precisam de você",
      etapa: "aguarda-comecar",
      vazio: "Nenhuma Reunião espera por você.",
      eventos: precisam,
    },
    {
      chave: "proximas",
      titulo: "Próximas",
      etapa: "em-andamento",
      vazio: "Nenhuma Reunião marcada para os próximos dias.",
      eventos: proximas,
    },
    {
      chave: "aconteceram",
      titulo: "Já aconteceram",
      etapa: "encerrado",
      vazio: "Nenhuma Reunião aconteceu nos últimos 90 dias.",
      eventos: aconteceram.reverse(),
    },
  ];
}

const MESES_ABREVIADOS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

/** A caixa de data da linha: o dia sem zero à esquerda e o mês abreviado. */
export function caixaDeData(data: string, hoje: string): CaixaDeData {
  const [, mes, dia] = data.split("-");
  return { dia: String(Number(dia)), mes: MESES_ABREVIADOS[Number(mes) - 1] ?? "", hoje: data === hoje };
}

function hora(evento: EventoCalendario): string {
  return evento.hora_inicio ? evento.hora_inicio.substring(0, 5) : "";
}

/** "Você conduz", ou "Conduz: Nome" pelo participante ou pelo nome que o servidor manda. */
export function quemConduz(evento: EventoCalendario, idDeQuemVe: string | null): string {
  if (conduz(evento, idDeQuemVe)) return "Você conduz";
  const nome = evento.participantes.find((p) => p.id === evento.facilitador_id)?.nome ?? evento.facilitador_nome;
  return nome ? `Conduz: ${nome}` : "";
}

/** A legenda da linha: "15:00 · Conduz: Nome · 4 Participantes". */
export function contextoDaLinha(evento: EventoCalendario, idDeQuemVe: string | null): string {
  const pessoas = evento.participantes.length;
  return [hora(evento), quemConduz(evento, idDeQuemVe), `${pessoas} ${pessoas === 1 ? "Participante" : "Participantes"}`]
    .filter(Boolean)
    .join(" · ");
}

/** As Atas paradas: esperam quem conduz casar os nomes, validar, ou a IA. */
const PARADAS = new Set(["PROCESSANDO", "AGUARDANDO_RESOLUCAO", "AGUARDANDO_VALIDACAO"]);

function somarDias(data: string, dias: number): string {
  // Antes de a tela saber o dia de hoje, nenhuma data cai na semana.
  if (!data) return "";
  const [ano, mes, dia] = data.split("-").map(Number);
  const d = new Date(Date.UTC(ano, mes - 1, dia + dias));
  return d.toISOString().slice(0, 10);
}

export interface NumerosDasReunioes {
  precisam: number;
  hoje: number;
  /** De hoje até 6 dias à frente. */
  proximos7: number;
  paradas: number;
}

export function numerosDasReunioes(eventos: readonly EventoCalendario[], quem: QuemVe): NumerosDasReunioes {
  const fimDaSemana = somarDias(quem.hoje, 7);
  return {
    precisam: eventos.filter((e) => precisaDeVoce(e, quem)).length,
    hoje: eventos.filter((e) => e.data === quem.hoje).length,
    proximos7: eventos.filter((e) => e.data >= quem.hoje && e.data < fimDaSemana).length,
    paradas: eventos.filter((e) => PARADAS.has(e.status_ata)).length,
  };
}

const POR_EXTENSO = ["Nenhuma", "Uma", "Duas", "Três", "Quatro", "Cinco", "Seis", "Sete", "Oito", "Nove", "Dez"];

function extenso(n: number, minuscula = false): string {
  const palavra = POR_EXTENSO[n] ?? String(n);
  return minuscula ? palavra.toLowerCase() : palavra;
}

/**
 * A frase da faixa: "Cinco Reuniões esperam uma ação sua. Hoje tem uma, às
 * 14:00." Sem pendência: "Nenhuma Reunião espera por você agora."
 */
export function fraseDasReunioes(eventos: readonly EventoCalendario[], quem: QuemVe): string {
  const { precisam } = numerosDasReunioes(eventos, quem);
  const primeira =
    precisam === 0
      ? "Nenhuma Reunião espera por você agora."
      : precisam === 1
        ? "Uma Reunião espera uma ação sua."
        : `${extenso(precisam)} Reuniões esperam uma ação sua.`;
  const deHoje = eventos
    .filter((e) => e.data === quem.hoje)
    .sort((a, b) => quando(a).localeCompare(quando(b)));
  if (deHoje.length === 0) return primeira;
  const horaDaPrimeira = hora(deHoje[0]);
  const as = horaDaPrimeira ? (deHoje.length === 1 ? `, às ${horaDaPrimeira}` : `, a primeira às ${horaDaPrimeira}`) : "";
  return `${primeira} Hoje tem ${extenso(deHoje.length, true)}${as}.`;
}

export const OPCOES_DO_ESTADO = [
  { valor: "programadas", texto: "Programadas" },
  { valor: "em-andamento", texto: "Ata em andamento" },
  { valor: "fechadas", texto: "Assinadas e aprovadas" },
  { valor: "desmarcadas-ou-erro", texto: "Desmarcadas ou com erro" },
] as const;

function estadoDoFiltro(status: string): string {
  if (status === "PROGRAMADA") return "programadas";
  if (status === "CANCELADA" || status.startsWith("ERRO")) return "desmarcadas-ou-erro";
  if (ataFechada({ status_ata: status })) return "fechadas";
  return "em-andamento";
}

/** O filtro Estado, de várias escolhas: nenhuma escolha deixa todas. */
export function noEstado(evento: EventoCalendario, valores: readonly string[]): boolean {
  return valores.length === 0 || valores.includes(estadoDoFiltro(evento.status_ata));
}

export type PapelDoFiltro = "todos" | "conduzo" | "participo";

export const OPCOES_DO_PAPEL: readonly { valor: PapelDoFiltro; texto: string }[] = [
  { valor: "todos", texto: "Todos os papéis" },
  { valor: "conduzo", texto: "Conduzo" },
  { valor: "participo", texto: "Participo" },
];

export function noPapel(evento: EventoCalendario, papel: PapelDoFiltro, idDeQuemVe: string | null): boolean {
  if (papel === "conduzo") return conduz(evento, idDeQuemVe);
  if (papel === "participo") return !conduz(evento, idDeQuemVe);
  return true;
}

function semAcento(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

/** A busca por título, objetivo e Participante (a pauta só existe no Núcleo). */
export function naBusca(evento: EventoCalendario, texto: string): boolean {
  const procurado = semAcento(texto.trim());
  if (!procurado) return true;
  const campos = [
    evento.titulo,
    evento.tipo,
    evento.objetivo,
    evento.facilitador_nome,
    ...evento.participantes.map((p) => p.nome),
  ];
  return campos.some((campo) => campo && semAcento(campo).includes(procurado));
}
