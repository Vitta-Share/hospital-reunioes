import { describe, expect, it } from "vitest";

import { esperaATriagem, linhaDoCasoDoNucleo } from "./etapas";

describe("a linha de etapas do caso do Núcleo (issue #2408)", () => {
  it("as etapas do site de referência", () => {
    expect(linhaDoCasoDoNucleo("recebida").rotulos).toEqual([
      "Recebida",
      "Triagem",
      "Investigação",
      "Plano de ação",
      "Encerrada",
    ]);
  });

  it("o caso recebido e o em triagem estão na Triagem", () => {
    expect(linhaDoCasoDoNucleo("recebida").atual).toBe(1);
    expect(linhaDoCasoDoNucleo("em_triagem").atual).toBe(1);
  });

  it("o classificado está na Investigação", () => {
    expect(linhaDoCasoDoNucleo("classificada").atual).toBe(2);
  });

  it("o encaminhado e o fora de escopo passaram por todas as etapas", () => {
    expect(linhaDoCasoDoNucleo("encaminhada").atual).toBe(5);
    expect(linhaDoCasoDoNucleo("fora_de_escopo").atual).toBe(5);
  });

  it("estado desconhecido cai na Triagem", () => {
    expect(linhaDoCasoDoNucleo("outro").atual).toBe(1);
  });

  it("só o recebido e o em triagem esperam a triagem", () => {
    expect(esperaATriagem("recebida")).toBe(true);
    expect(esperaATriagem("em_triagem")).toBe(true);
    expect(esperaATriagem("classificada")).toBe(false);
  });
});
