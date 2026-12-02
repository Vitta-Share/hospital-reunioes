import { describe, expect, it } from "vitest";

import { linhaDoCasoDoNucleo } from "./etapas";

describe("a linha de etapas do caso do Núcleo (issue #2408)", () => {
  it("anda de Recebida a Classificada", () => {
    expect(linhaDoCasoDoNucleo("recebida").atual).toBe(0);
    expect(linhaDoCasoDoNucleo("em_triagem").atual).toBe(1);
    expect(linhaDoCasoDoNucleo("classificada").atual).toBe(2);
    expect(linhaDoCasoDoNucleo("classificada").rotulos).toEqual([
      "Recebida",
      "Em triagem",
      "Classificada",
      "Encaminhada",
    ]);
  });

  it("o encaminhado passou por todas as etapas", () => {
    expect(linhaDoCasoDoNucleo("encaminhada")).toEqual({
      rotulos: ["Recebida", "Em triagem", "Classificada", "Encaminhada"],
      atual: 4,
    });
  });

  it("o fora de escopo termina pelo caminho dele", () => {
    const linha = linhaDoCasoDoNucleo("fora_de_escopo");
    expect(linha.rotulos.at(-1)).toBe("Fora de escopo");
    expect(linha.atual).toBe(4);
  });

  it("o caso na análise agregada está na última etapa, ainda não feita", () => {
    const linha = linhaDoCasoDoNucleo("em_analise_agregada");
    expect(linha.rotulos.at(-1)).toBe("Análise agregada");
    expect(linha.atual).toBe(3);
  });

  it("estado desconhecido cai na primeira etapa", () => {
    expect(linhaDoCasoDoNucleo("outro").atual).toBe(0);
  });
});
