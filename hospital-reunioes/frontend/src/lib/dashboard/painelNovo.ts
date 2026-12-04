// O Dashboard de Reuniões no visual novo (issue #2413, PRD #2342, ADR 0118).
//
// As leituras que a tela faz do painel que o servidor já contou: a variação
// de cada cartão contra a fotografia da semana anterior, a frase da faixa, as
// barras de Pendências abertas por setor, o período em datas de prazo e a
// ordem do ranking. Nada é recalculado do histórico (ADR 0098).

import type { TomDaVariacao, VariacaoDoCartao } from "@/components/ui/CartaoDeNumero";

export interface CardsDoPainel {
  atas_paradas: number;
  aguardam_assinatura: number;
  atrasadas: number;
  vencem_em_3_dias: number;
  conformidade: number;
  ativas: number;
}

export interface SetorDoPainel {
  setor: string;
  pendente: number;
  em_progresso: number;
  concluido: number;
  atrasado: number;
  repactuada: number;
}

export interface VariacoesDosCartoes {
  conformidade: VariacaoDoCartao;
  vencem: VariacaoDoCartao;
  paradas: VariacaoDoCartao;
  assinatura: VariacaoDoCartao;
}

const SEM_A_SEMANA_PASSADA: VariacaoDoCartao = { texto: "sem a semana passada para comparar", tom: "neutro" };

/** A diferença de uma contagem em que menos é melhor: as que vencem logo, as que esperam assinatura. */
function variacaoDeContagem(agora: number, antes: number): VariacaoDoCartao {
  const diferenca = agora - antes;
  if (diferenca === 0) return { texto: "mesmo número da semana passada", tom: "neutro" };
  const tom: TomDaVariacao = diferenca > 0 ? "piora" : "melhora";
  return { texto: `${Math.abs(diferenca)} a ${diferenca > 0 ? "mais" : "menos"} que na semana passada`, tom };
}

/**
 * A linha de variação de cada cartão. A conformidade e as contagens comparam
 * com a fotografia da semana anterior; as Atas paradas dizem o que esperam.
 * Sem a fotografia (ou com filtro, quando o servidor não manda), a linha diz
 * que não há com o que comparar: os quatro cartões ficam com a mesma altura.
 */
export function variacoesDosCartoes(cards: CardsDoPainel, anterior: CardsDoPainel | null): VariacoesDosCartoes {
  const paradas: VariacaoDoCartao = {
    texto: "esperam validação ou nomes",
    tom: cards.atas_paradas > 0 ? "piora" : "neutro",
  };
  if (!anterior) {
    return { conformidade: SEM_A_SEMANA_PASSADA, vencem: SEM_A_SEMANA_PASSADA, paradas, assinatura: SEM_A_SEMANA_PASSADA };
  }
  const pontos = cards.conformidade - anterior.conformidade;
  const conformidade: VariacaoDoCartao =
    pontos === 0
      ? { texto: "mesmo número da semana passada", tom: "neutro" }
      : {
          texto: `${pontos > 0 ? "+" : "-"}${Math.abs(pontos)} ${Math.abs(pontos) === 1 ? "ponto" : "pontos"} na semana`,
          tom: pontos > 0 ? "melhora" : "piora",
        };
  return {
    conformidade,
    vencem: variacaoDeContagem(cards.vencem_em_3_dias, anterior.vencem_em_3_dias),
    paradas,
    assinatura: variacaoDeContagem(cards.aguardam_assinatura, anterior.aguardam_assinatura),
  };
}

export interface BarraDoSetor {
  setor: string;
  /** Pendente, em progresso e repactuada: abertas que não venceram. */
  noPrazo: number;
  atrasadas: number;
}

/** As barras por setor, as mais atrasadas primeiro; setor sem Pendência aberta fica de fora. */
export function barrasPorSetor(porSetor: readonly SetorDoPainel[]): BarraDoSetor[] {
  return porSetor
    .map((linha) => ({
      setor: linha.setor,
      noPrazo: linha.pendente + linha.em_progresso + linha.repactuada,
      atrasadas: linha.atrasado,
    }))
    .filter((barra) => barra.noPrazo + barra.atrasadas > 0)
    .sort(
      (a, b) =>
        b.atrasadas - a.atrasadas || b.noPrazo + b.atrasadas - (a.noPrazo + a.atrasadas) || a.setor.localeCompare(b.setor),
    );
}

/**
 * A frase da faixa: "Conformidade de 82% nas Pendências das suas Reuniões, 3
 * pontos acima da semana passada. Farmácia concentra 3 dos 7 atrasos."
 */
export function fraseDoPainel(
  cards: CardsDoPainel,
  anterior: CardsDoPainel | null,
  porSetor: readonly SetorDoPainel[],
): string {
  let frase = `Conformidade de ${cards.conformidade}% nas Pendências das suas Reuniões`;
  if (anterior) {
    const pontos = cards.conformidade - anterior.conformidade;
    const unidade = Math.abs(pontos) === 1 ? "ponto" : "pontos";
    frase +=
      pontos === 0
        ? ", a mesma da semana passada"
        : `, ${Math.abs(pontos)} ${unidade} ${pontos > 0 ? "acima" : "abaixo"} da semana passada`;
  }
  frase += ".";
  const barras = barrasPorSetor(porSetor);
  const total = barras.reduce((soma, barra) => soma + barra.atrasadas, 0);
  const primeiro = barras[0];
  if (total > 0 && primeiro && primeiro.atrasadas > 0) {
    frase +=
      primeiro.atrasadas === total
        ? total === 1
          ? ` O único atraso é de ${primeiro.setor}.`
          : ` Os ${total} atrasos são de ${primeiro.setor}.`
        : ` ${primeiro.setor} concentra ${primeiro.atrasadas} dos ${total} atrasos.`;
  }
  return frase;
}

export type PeriodoDoPainel = "todo" | "30" | "90" | "ano";

export const OPCOES_DO_PERIODO: readonly { valor: PeriodoDoPainel; texto: string }[] = [
  { valor: "todo", texto: "Todo o período" },
  { valor: "30", texto: "30 dias" },
  { valor: "90", texto: "90 dias" },
  { valor: "ano", texto: "Este ano" },
];

function somarDias(hoje: string, dias: number): string {
  const [ano, mes, dia] = hoje.split("-").map(Number);
  return new Date(Date.UTC(ano, mes - 1, dia + dias)).toISOString().slice(0, 10);
}

/**
 * O período em prazo: N dias para trás e N para a frente de hoje, ou o ano de
 * hoje. "Todo o período" não filtra, e é o que deixa a variação da semana (o
 * servidor só compara com a fotografia sem filtro).
 */
export function prazosDoPeriodo(periodo: PeriodoDoPainel, hoje: string): { prazoDe: string; prazoAte: string } {
  if (periodo === "todo") return { prazoDe: "", prazoAte: "" };
  if (periodo === "ano") {
    const ano = hoje.slice(0, 4);
    return { prazoDe: `${ano}-01-01`, prazoAte: `${ano}-12-31` };
  }
  const dias = Number(periodo);
  return { prazoDe: somarDias(hoje, -dias), prazoAte: somarDias(hoje, dias) };
}

export interface LinhaDoRankingNovo {
  responsavel_id: string;
  nome: string | null;
  setor: string;
  entregas?: number;
  no_prazo?: number | null;
}

/** O ranking pela porcentagem no prazo, a maior primeiro; quem não entregou fica no fim. */
export function rankingPeloNoPrazo<L extends LinhaDoRankingNovo>(linhas: readonly L[]): L[] {
  return [...linhas].sort((a, b) => {
    const pa = a.no_prazo ?? -1;
    const pb = b.no_prazo ?? -1;
    return pb - pa || (b.entregas ?? 0) - (a.entregas ?? 0) || (a.nome ?? "").localeCompare(b.nome ?? "");
  });
}

/** Abaixo disso a barra do ranking fica vermelha. */
export const NO_PRAZO_MINIMO = 80;
