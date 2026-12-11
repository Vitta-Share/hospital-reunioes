import { describe, expect, it } from "vitest";

import { linhaDaReuniao, rotuloDoSeloDaReuniao } from "./etapas";

describe("a linha de etapas da Reunião (issue #2408)", () => {
  it("pela Transcrição: as seis etapas do site de referência", () => {
    expect(linhaDaReuniao("PROGRAMADA").rotulos).toEqual([
      "Programada",
      "Processando",
      "Resolução de nomes",
      "Validação",
      "Assinaturas",
      "Assinada",
    ]);
    expect(linhaDaReuniao("PROGRAMADA").atual).toBe(0);
  });

  it("a Ata em validação está na etapa da validação", () => {
    const linha = linhaDaReuniao("AGUARDANDO_VALIDACAO");
    expect(linha.rotulos[linha.atual]).toBe("Validação");
  });

  it("os nomes a resolver ficam na etapa deles, e a assinatura na dela", () => {
    const resolucao = linhaDaReuniao("AGUARDANDO_RESOLUCAO");
    expect(resolucao.rotulos[resolucao.atual]).toBe("Resolução de nomes");
    const assinatura = linhaDaReuniao("AGUARDANDO_ASSINATURA");
    expect(assinatura.rotulos[assinatura.atual]).toBe("Assinaturas");
  });

  it("a Ata assinada passou por todas as etapas", () => {
    const linha = linhaDaReuniao("ASSINADA");
    expect(linha.atual).toBe(linha.rotulos.length);
    expect(linha.rotulos.at(-1)).toBe("Assinada");
  });

  it("a Ata Guiada segue o caminho dela: Programada, Ata Guiada, Validação, Aprovada", () => {
    expect(linhaDaReuniao("PROGRAMADA", true).rotulos).toEqual(["Programada", "Ata Guiada", "Validação", "Aprovada"]);
    const validacao = linhaDaReuniao("AGUARDANDO_VALIDACAO", true);
    expect(validacao.rotulos[validacao.atual]).toBe("Validação");
    const aprovada = linhaDaReuniao("APROVADA", true);
    expect(aprovada.atual).toBe(aprovada.rotulos.length);
  });

  it("a Ata aprovada sem assinatura segue o ramo dela", () => {
    const linha = linhaDaReuniao("APROVADA");
    expect(linha.rotulos).not.toContain("Assinaturas");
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
