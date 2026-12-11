import { describe, expect, it } from "vitest";

import { LOCAIS, OUTRO, escolhaDoLocal, localEscolhido } from "./local";

describe("o local da reunião (issue #2458)", () => {
  it("a lista fixa tem os três espaços e o Outro", () => {
    expect([...LOCAIS, OUTRO]).toEqual(["Auditório", "Sala de reuniões da Diretoria", "Online", "Outro"]);
  });

  it("um espaço da lista vai com o próprio nome", () => {
    expect(localEscolhido("Auditório", "texto esquecido")).toBe("Auditório");
  });

  it("em Outro vai o que a pessoa escreveu, sem espaço sobrando", () => {
    expect(localEscolhido(OUTRO, "  Sala 3 do anexo ")).toBe("Sala 3 do anexo");
  });

  it("sem escolha, ou Outro sem texto, não há local", () => {
    expect(localEscolhido("", "")).toBe("");
    expect(localEscolhido(OUTRO, "   ")).toBe("");
  });

  it("na edição, o local salvo volta para a opção certa", () => {
    expect(escolhaDoLocal("Online")).toEqual({ opcao: "Online", outro: "" });
    expect(escolhaDoLocal("Sala 3 do anexo")).toEqual({ opcao: OUTRO, outro: "Sala 3 do anexo" });
    expect(escolhaDoLocal(null)).toEqual({ opcao: "", outro: "" });
  });
});
