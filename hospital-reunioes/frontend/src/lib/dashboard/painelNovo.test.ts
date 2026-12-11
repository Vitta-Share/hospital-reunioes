/**
 * O Dashboard no visual novo (issue #2413): a variação da semana de cada
 * cartão, a frase da faixa, as barras por setor, o período e o ranking.
 */
import { describe, expect, it } from "vitest";

import {
  barrasPorSetor,
  fraseDoPainel,
  prazosDoPeriodo,
  rankingPeloNoPrazo,
  variacoesDosCartoes,
  type CardsDoPainel,
  type SetorDoPainel,
} from "./painelNovo";

function cards(campos: Partial<CardsDoPainel> = {}): CardsDoPainel {
  return {
    atas_paradas: 2,
    aguardam_assinatura: 2,
    atrasadas: 7,
    vencem_em_3_dias: 3,
    conformidade: 82,
    ativas: 20,
    ...campos,
  };
}

function setor(nome: string, campos: Partial<SetorDoPainel> = {}): SetorDoPainel {
  return { setor: nome, pendente: 0, em_progresso: 0, concluido: 0, atrasado: 0, repactuada: 0, ...campos };
}

const POR_SETOR = [
  setor("Qualidade", { pendente: 2 }),
  setor("Farmácia", { atrasado: 3 }),
  setor("Diretoria Assistencial", { pendente: 1, em_progresso: 1, atrasado: 1 }),
  setor("Enfermagem", { atrasado: 2, concluido: 9 }),
  setor("Sem nada aberto", { concluido: 4 }),
];

describe("a variação da semana", () => {
  it("diz os pontos da conformidade e a diferença das contagens, verde quando melhora e vermelha quando piora", () => {
    const anterior = cards({ conformidade: 79, vencem_em_3_dias: 3, aguardam_assinatura: 1 });

    expect(variacoesDosCartoes(cards(), anterior)).toEqual({
      conformidade: { texto: "+3 pontos na semana", tom: "melhora" },
      vencem: { texto: "mesmo número da semana passada", tom: "neutro" },
      paradas: { texto: "esperam validação ou nomes", tom: "piora" },
      assinatura: { texto: "1 a mais que na semana passada", tom: "piora" },
    });
    expect(variacoesDosCartoes(cards({ conformidade: 78, vencem_em_3_dias: 1 }), cards()).conformidade).toEqual({
      texto: "-4 pontos na semana",
      tom: "piora",
    });
    expect(variacoesDosCartoes(cards({ vencem_em_3_dias: 1 }), cards()).vencem).toEqual({
      texto: "2 a menos que na semana passada",
      tom: "melhora",
    });
  });

  it("sem a fotografia da semana passada, os quatro continuam com a linha, sem comparar", () => {
    const sem = variacoesDosCartoes(cards({ atas_paradas: 0 }), null);

    expect(sem.conformidade.texto).toBe("sem a semana passada para comparar");
    expect(sem.paradas).toEqual({ texto: "esperam validação ou nomes", tom: "neutro" });
  });
});

describe("a frase da faixa", () => {
  it("diz a conformidade, a variação e o setor que concentra os atrasos", () => {
    expect(fraseDoPainel(cards(), cards({ conformidade: 79 }), POR_SETOR)).toBe(
      "Conformidade de 82% nas Pendências das suas Reuniões, 3 pontos acima da semana passada. " +
        "Farmácia concentra 3 dos 6 atrasos.",
    );
    expect(fraseDoPainel(cards(), null, [setor("UTI", { pendente: 1 })])).toBe(
      "Conformidade de 82% nas Pendências das suas Reuniões.",
    );
  });
});

describe("as barras por setor", () => {
  it("separam no prazo e atrasadas, as mais atrasadas primeiro, sem o setor sem nada aberto", () => {
    expect(barrasPorSetor(POR_SETOR)).toEqual([
      { setor: "Farmácia", noPrazo: 0, atrasadas: 3 },
      { setor: "Enfermagem", noPrazo: 0, atrasadas: 2 },
      { setor: "Diretoria Assistencial", noPrazo: 2, atrasadas: 1 },
      { setor: "Qualidade", noPrazo: 2, atrasadas: 0 },
    ]);
  });
});

describe("o período", () => {
  it("vira prazo_de e prazo_ate, e Todo o período não filtra", () => {
    expect(prazosDoPeriodo("todo", "2026-11-29")).toEqual({ prazoDe: "", prazoAte: "" });
    expect(prazosDoPeriodo("30", "2026-11-29")).toEqual({ prazoDe: "2026-10-30", prazoAte: "2026-12-29" });
    expect(prazosDoPeriodo("ano", "2026-11-29")).toEqual({ prazoDe: "2026-01-01", prazoAte: "2026-12-31" });
  });
});

describe("o ranking", () => {
  it("vai pela porcentagem no prazo, e quem não entregou fica no fim", () => {
    const linhas = [
      { responsavel_id: "a", nome: "Rodrigo", setor: "Farmácia", entregas: 18, no_prazo: 78 },
      { responsavel_id: "b", nome: "Sem entrega", setor: "UTI", entregas: 0, no_prazo: null },
      { responsavel_id: "c", nome: "Fernanda", setor: "CCIH", entregas: 21, no_prazo: 100 },
    ];

    expect(rankingPeloNoPrazo(linhas).map((l) => l.responsavel_id)).toEqual(["c", "a", "b"]);
  });
});
