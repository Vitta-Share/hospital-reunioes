import { describe, expect, it } from "vitest";

import type { CasoDaLista } from "./comite";
import {
  ROTULO_DA_SITUACAO_DA_RECOMENDACAO,
  TELAS_PADRAO,
  abasDoComite,
  casosDoFiltro,
  fraseDasRecomendacoes,
  fraseDosCasos,
  rotuloDaCategoria,
  situacaoDaRecomendacao,
  valoresDosCartoes,
} from "./modulo";

const RESUMO = {
  esperando_voce: 3,
  esperando_vencidos: 1,
  casos_abertos: 12,
  na_rota_especial: 0,
  recomendacoes_sem_decisao: null,
};

function caso(extra: Partial<CasoDaLista>): CasoDaLista {
  return {
    id: "x",
    protocolo: "CC-1",
    etapa: "apuracao",
    rito: "rapido",
    categoria: "A",
    situacao: "em_andamento",
    prazo_em: "2026-12-20",
    prazo_vencido: false,
    faltam_dias: 9,
    nivel_do_prazo: 2,
    rotulo_do_selo: "No prazo",
    ...extra,
  } as CasoDaLista;
}

describe("o módulo do Comitê no visual novo", () => {
  it("os cartões em dois algarismos; Recomendações sem acesso para quem não é da Direção", () => {
    expect(valoresDosCartoes(RESUMO)).toEqual({
      esperando: "03",
      esperandoVencido: true,
      abertos: "12",
      especial: "00",
      recomendacoes: "Sem acesso",
    });
    expect(valoresDosCartoes({ ...RESUMO, recomendacoes_sem_decisao: 2 }).recomendacoes).toBe("02");
    expect(valoresDosCartoes(null).esperando).toBe("-");
  });

  it("as abas seguem as telas que a pessoa abre, e a atual sempre aparece", () => {
    const ids = abasDoComite(TELAS_PADRAO, "minha-vez", RESUMO).map((a) => a.id);
    expect(ids).toEqual(["minha-vez", "casos", "guia"]);
    const naRecusada = abasDoComite({ ...TELAS_PADRAO, guia: false }, "guia", RESUMO).map((a) => a.id);
    expect(naRecusada).toContain("guia");
  });

  it("o filtro sem situação mostra todos; o padrão da tela são os abertos, do prazo que vence antes", () => {
    const lista = [
      caso({ id: "b", prazo_em: "2026-12-30" }),
      caso({ id: "a", prazo_em: "2026-12-10" }),
      caso({ id: "z", situacao: "encerrado", encerrado_em: "2026-03-01T00:00:00Z" }),
    ];
    expect(casosDoFiltro(lista, [], "").map((c) => c.id)).toHaveLength(3);
    expect(casosDoFiltro(lista, ["abertos"], "").map((c) => c.id)).toEqual(["a", "b"]);
    expect(casosDoFiltro(lista, ["arquivados"], "").map((c) => c.id)).toEqual(["z"]);
    expect(casosDoFiltro(lista, ["abertos"], "completo")).toEqual([]);
    expect(fraseDosCasos(lista, 2026)).toContain("2 casos abertos");
  });

  it("categoria sem o prefixo de letra, e a situação da Recomendação", () => {
    expect(rotuloDaCategoria(null)).toBe("Sem categoria");
    expect(rotuloDaCategoria("C")).toBe("Integridade nos negócios");
    expect(situacaoDaRecomendacao({ decisao: null, comunicada: false })).toBe("aguardando");
    expect(situacaoDaRecomendacao({ decisao: "Aplicada", comunicada: false })).toBe("falta-comunicar");
    expect(situacaoDaRecomendacao({ decisao: "Aplicada", comunicada: true })).toBe("comunicada");
    expect(situacaoDaRecomendacao({ decisao: "Aplicada com ajuste", comunicada: false })).toBe("falta-comunicar");
  });

  it("decisão que não aplica a medida não espera comunicação (o backend recusa com 409)", () => {
    expect(situacaoDaRecomendacao({ decisao: "Não aplicada", comunicada: false })).toBe("nao-aplicada");
    expect(ROTULO_DA_SITUACAO_DA_RECOMENDACAO["nao-aplicada"]).toBe("Medida não aplicada");
    expect(
      fraseDasRecomendacoes([
        { id: "1", protocolo: "P1", categoria: null, enviado_a_direcao_em: null, decisao: "Não aplicada", comunicada: false },
      ]),
    ).toBe("0 Recomendações esperam a decisão da Direção e 0 esperam a comunicação da medida.");
  });
});
