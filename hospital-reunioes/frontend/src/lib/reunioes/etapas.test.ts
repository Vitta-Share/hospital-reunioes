import { describe, expect, it } from "vitest";

import { linhaDaReuniao, rotuloDoSeloDaReuniao } from "./etapas";

describe("a linha de etapas da Reunião (issue #2408)", () => {
  it("a programada está na primeira etapa", () => {
    expect(linhaDaReuniao("PROGRAMADA").atual).toBe(0);
  });

  it("a Ata em validação está na etapa da validação", () => {
    const linha = linhaDaReuniao("AGUARDANDO_VALIDACAO");
    expect(linha.rotulos[linha.atual]).toBe("Validação");
  });

  it("a Ata assinada passou por todas as etapas", () => {
    const linha = linhaDaReuniao("ASSINADA");
    expect(linha.atual).toBe(linha.rotulos.length);
    expect(linha.rotulos.at(-1)).toBe("Assinada");
  });

  it("a Ata aprovada sem assinatura segue o ramo dela", () => {
    const linha = linhaDaReuniao("APROVADA");
    expect(linha.rotulos).not.toContain("Assinatura");
    expect(linha.atual).toBe(linha.rotulos.length);
  });

  it("a Ata com erro para no processamento", () => {
    expect(linhaDaReuniao("ERRO").atual).toBe(1);
    expect(rotuloDoSeloDaReuniao("ERRO")).toBe("Com erro");
  });

  it("estado desconhecido cai na primeira etapa e no rótulo genérico", () => {
    expect(linhaDaReuniao("OUTRO").atual).toBe(0);
    expect(rotuloDoSeloDaReuniao("OUTRO")).toBe("Reunião");
  });
});
