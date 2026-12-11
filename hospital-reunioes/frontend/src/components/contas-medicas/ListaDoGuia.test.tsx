/**
 * @vitest-environment jsdom
 */

/**
 * A lista do Guia no design system (issue #2411, `PLATAFORMA.md` 4.7 e 5.1):
 * com a chave ligada, cada item abre com o selo de situação, cinza porque o
 * item não tem prazo, e cada dia abre com o cabeçalho de grupo neutro, porque
 * o dia não é etapa.
 */
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { GrupoGuia, LinhaGuia } from "@/lib/contas-medicas/guia";

import { ListaDoGuia } from "./ListaDoGuia";

function linha(campos: Partial<LinhaGuia>): LinhaGuia {
  return {
    id: "l-1",
    acao: "INCLUIR",
    data: "2026-10-01",
    data_fim: null,
    setor: "UTI",
    codigo: "91000001",
    descricao: "SERINGA 10 ML",
    quantidade_lancada: 0,
    quantidade_devida: 1,
    preco_lancado: null,
    preco_tabela: 3,
    valor_diferenca: 3,
    regra_codigo: null,
    motivo: null,
    evidencia_pagina: null,
    evidencia_trecho: null,
    nivel_evidencia: null,
    confianca: null,
    estado: "ABERTA",
    motivo_nao_procede: null,
    texto_nao_procede: null,
    nao_conferido: false,
    ...campos,
  };
}

const GRUPOS: GrupoGuia[] = [
  {
    data: "2026-10-01",
    setor: "UTI",
    linhas: [linha({ id: "a" }), linha({ id: "b", estado: "FEITO", descricao: "LUVA" })],
  },
];

function lista() {
  const aoEscolher = vi.fn();
  render(
    <ListaDoGuia
      grupos={GRUPOS}
      idDaVez="a"
      concluida={false}
      ocupado={false}
      soOQueFalta={false}
      onAlternarSoOQueFalta={() => {}}
      onEscolher={aoEscolher}
      onFaltouIsto={() => {}}
      onMarcarODia={() => {}}
    />,
  );
  return aoEscolher;
}

beforeEach(() => vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1"));

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

describe("a lista do Guia no visual novo (issue #2411)", () => {
  it("cada item abre com o selo cinza do estado, um por linha", () => {
    const aoEscolher = lista();

    const itens = within(screen.getByRole("region", { name: "Itens da conta" })).getAllByRole("listitem");
    expect(itens.map((item) => item.getAttribute("data-nivel"))).toEqual(["0", "0"]);
    expect(itens.map((item) => item.querySelectorAll("[data-nivel]").length)).toEqual([1, 1]);
    expect(itens.map((item) => item.querySelector("[data-nivel]")?.textContent)).toEqual(["Aberta", "Feito"]);

    fireEvent.click(within(itens[1]).getByRole("button"));
    expect(aoEscolher).toHaveBeenCalledWith("b");
  });

  it("o dia abre com o cabeçalho de grupo neutro e a contagem", () => {
    lista();

    const cabecalho = document.querySelector("[data-etapa]") as HTMLElement;
    expect(cabecalho.dataset.etapa).toBe("neutro");
    expect(cabecalho.textContent).toContain("01/10 · UTI");
    expect(cabecalho.querySelector("[data-contador]")?.textContent).toBe("2");
  });

  it("com a chave desligada, o item fica como hoje, sem selo", () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "0");
    lista();

    expect(document.querySelector("[data-nivel]")).toBeNull();
    expect(document.querySelector("[data-etapa]")).toBeNull();
  });
});
