import { describe, expect, it } from "vitest";

import type { ManifestacaoIndice } from "./fila";
import {
  abasDoModulo,
  canalDoCaso,
  FILTROS_INICIAIS,
  filtrarAFila,
  gruposDaFilaNova,
  inicioDos90Dias,
  numerosDaOuvidoria,
  prazoDoFiltro,
  situacaoDaFila,
} from "./modulo";

function caso(n: number, extra: Partial<ManifestacaoIndice> = {}): ManifestacaoIndice {
  return {
    id: `id-${n}`,
    numero: n,
    protocolo: `OUV-2026-${String(n).padStart(4, "0")}`,
    data_abertura: "2026-11-20",
    prazo_resposta: "2026-12-10",
    status: "aguardando_area",
    tipo_manifestacao: "reclamacao",
    sigilo_reforcado: false,
    categoria: "",
    setor: "Farmácia",
    assunto: "Demora no balcão",
    conversa_id: "",
    gravidade: "medio",
    prazo_area_em: "2026-12-10T18:00:00Z",
    prazo_estourado: false,
    rotulo_prazo: "",
    minutos_uteis_restantes: 5000,
    tem_novidade: false,
    nivel_do_prazo: 1,
    rotulo_do_selo: "No prazo, até 10/12",
    ...extra,
  };
}

describe("abas do módulo", () => {
  it("o ouvidor vê as sete abas, cada uma com a sua rota", () => {
    const abas = abasDoModulo("ouvidor");
    expect(abas.map((a) => [a.rotulo, a.href])).toEqual([
      ["Fila", "/ouvidoria"],
      ["Painel", "/ouvidoria/painel"],
      ["Avaliações", "/ouvidoria/avaliacoes"],
      ["Triagem de e-mail", "/ouvidoria/triagem-email"],
      ["Pontos de escuta", "/ouvidoria/pontos"],
      ["Responsáveis", "/ouvidoria/responsaveis"],
      ["Prazos", "/ouvidoria/prazos"],
    ]);
  });

  it("quem não tem o Perfil da Ouvidoria só vê a Fila", () => {
    expect(abasDoModulo(null).map((a) => a.id)).toEqual(["fila"]);
  });

  it("o contador do Painel fica vermelho quando há prazo estourado", () => {
    const painel = abasDoModulo("ouvidor", { fila: 9, painel: 2 }).find((a) => a.id === "painel");
    expect(painel).toMatchObject({ contador: 2, vencido: true });
    const semAtraso = abasDoModulo("ouvidor", { painel: 0 }).find((a) => a.id === "painel");
    expect(semAtraso?.vencido).toBeUndefined();
  });
});

describe("números do topo", () => {
  it("conta validação, prazo estourado pelo nível 5 e o que vence em 2 dias úteis", () => {
    const numeros = numerosDaOuvidoria([
      caso(1, { status: "novo", minutos_uteis_restantes: 200, nivel_do_prazo: 3 }),
      caso(2, { status: "em_classificacao" }),
      caso(3, { nivel_do_prazo: 5, minutos_uteis_restantes: -100 }),
      caso(4, { minutos_uteis_restantes: 2 * 540 }),
      caso(5, { minutos_uteis_restantes: 2 * 540 + 1 }),
      caso(6, { status: "respondido", minutos_uteis_restantes: 10 }),
    ]);
    expect(numeros).toEqual({ aguardandoValidacao: 2, estourados: 1, vencemEmDoisDias: 2 });
  });

  it("os 90 dias começam em hoje menos 89", () => {
    expect(inicioDos90Dias("2026-12-04")).toBe("2026-09-06");
  });

  it("a frase de situação da fila", () => {
    expect(
      situacaoDaFila([
        caso(1, { status: "novo" }),
        caso(2, { nivel_do_prazo: 5 }),
        caso(3, { status: "respondido" }),
        caso(4, { status: "encerrado" }),
      ])
    ).toBe("3 casos em andamento. 1 com o prazo estourado e 1 espera a sua validação.");
  });
});

describe("filtros da fila", () => {
  const fila = [
    caso(1, { nivel_do_prazo: 5, setor: "Farmácia", gravidade: "critico" }),
    caso(2, { minutos_uteis_restantes: 300, setor: "Enfermagem", tem_novidade: true }),
    caso(3, { status: "encerrado", tipo_manifestacao: "elogio", gravidade: null }),
    caso(4, { assunto: "Comida fria na enfermaria", setor: "Nutrição" }),
  ];

  it("o prazo de cada caso na régua do filtro", () => {
    expect(fila.map(prazoDoFiltro)).toEqual(["estourado", "vence", "fora", "noprazo"]);
  });

  it("cada filtro recorta a fila", () => {
    const ids = (filtros: Partial<typeof FILTROS_INICIAIS>) =>
      filtrarAFila(fila, { ...FILTROS_INICIAIS, ...filtros }).map((m) => m.numero);
    expect(ids({})).toEqual([1, 2, 3, 4]);
    expect(ids({ exibir: "novidade" })).toEqual([2]);
    expect(ids({ prazos: ["estourado", "vence"] })).toEqual([1, 2]);
    expect(ids({ gravidades: ["critico"] })).toEqual([1]);
    expect(ids({ gravidades: ["sem"] })).toEqual([3]);
    expect(ids({ tipos: ["elogio"] })).toEqual([3]);
    expect(ids({ setores: ["Enfermagem", "Nutrição"] })).toEqual([2, 4]);
    expect(ids({ busca: "comida" })).toEqual([4]);
    expect(ids({ busca: "ouv-2026-0002" })).toEqual([2]);
    expect(ids({ busca: "nutricao" })).toEqual([4]);
  });

  it("a busca acha pelo nome de quem responde e pelo canal", () => {
    const achados = filtrarAFila(fila, { ...FILTROS_INICIAIS, busca: "rodrigo" }, (m) =>
      m.setor === "Farmácia" ? ["Rodrigo Sales"] : []
    );
    expect(achados.map((m) => m.numero)).toEqual([1, 3]);
  });
});

describe("grupos da fila", () => {
  it("na ordem da referência, com o arquivado no grupo dele e sem grupo vazio", () => {
    const grupos = gruposDaFilaNova([
      caso(1, { status: "encerrado" }),
      caso(2, { status: "novo" }),
      caso(3, { status: "respondido" }),
      caso(4, { status: "aguardando_manifestante" }),
      caso(5, { status: "encerrado", arquivado: true }),
      caso(6, { status: "em_classificacao" }),
    ]);
    expect(grupos.map((g) => [g.titulo, g.etapa, g.itens.map((m) => m.numero)])).toEqual([
      ["Aguardando o seu encerramento", "pronto-para-concluir", [3]],
      ["Aguardando validação", "aguarda-comecar", [2, 6]],
      ["Esperando o manifestante", "em-andamento", [4]],
      ["Encerrados", "encerrado", [1]],
      ["Arquivados", "encerrado", [5]],
    ]);
  });
});

describe("canal da linha", () => {
  it("diz o canal e o cartaz do QR, menos no caso anônimo", () => {
    expect(canalDoCaso({ canal: "telefone" })).toBe("Telefone");
    expect(canalDoCaso({ canal: "qr", canal_ponto: "quarto 214" })).toBe("QR: quarto 214");
    expect(canalDoCaso({ canal: "qr", canal_ponto: "quarto 214", anonimo: true })).toBe("QR");
    expect(canalDoCaso({ canal: null })).toBeNull();
  });
});
