import { describe, expect, it } from "vitest";

import { ETAPAS_DA_MANIFESTACAO, posicaoDaManifestacao } from "./etapas";
import type { StatusManifestacao } from "./prazo";

describe("a posição da manifestação na linha de etapas (issue #2408)", () => {
  it("anda com o estado do caso", () => {
    expect(posicaoDaManifestacao("novo")).toBe(0);
    expect(posicaoDaManifestacao("em_classificacao")).toBe(1);
    expect(posicaoDaManifestacao("aguardando_area")).toBe(2);
    expect(posicaoDaManifestacao("respondido")).toBe(3);
  });

  it("o caso que espera o manifestante fica na etapa da área", () => {
    expect(posicaoDaManifestacao("aguardando_manifestante")).toBe(posicaoDaManifestacao("aguardando_area"));
  });

  it("o encerrado passou por todas as etapas", () => {
    expect(posicaoDaManifestacao("encerrado")).toBe(ETAPAS_DA_MANIFESTACAO.length);
  });

  it("estado desconhecido cai na primeira etapa", () => {
    expect(posicaoDaManifestacao("arquivado" as StatusManifestacao)).toBe(0);
  });
});
