/**
 * @vitest-environment jsdom
 */

/**
 * O cabeçalho da página de caso (issue #2408, PRD #2342), igual ao site de
 * referência: a volta fora do cartão, e um cartão branco com a sobrelinha, o
 * título, as etiquetas, o selo ou as ações, o detalhe e as etapas ligadas por
 * um traço. Sem faixa azul. É o mesmo cabeçalho na Ouvidoria, no NSP, no
 * Comitê e na Reunião.
 *
 * A cor sai do nível e da etapa: o teste confere `data-nivel` e `data-etapa`,
 * nunca a classe de cor.
 */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import * as modulo from "./CabecalhoDoCaso";
import { CabecalhoDoCaso, etapasPelaPosicao } from "./CabecalhoDoCaso";
import { Etiqueta } from "./Etiqueta";

afterEach(() => {
  cleanup();
});

const VOLTAR = { href: "/ouvidoria", texto: "Voltar à fila" };

function cartao(): HTMLElement {
  return document.querySelector("[data-cartao-do-caso]") as HTMLElement;
}

function etapas(): HTMLElement[] {
  return Array.from(document.querySelectorAll<HTMLElement>("[data-etapa]"));
}

describe("o cabeçalho do caso", () => {
  it("a volta fica fora do cartão, e o cartão é branco, sem faixa azul", () => {
    render(<CabecalhoDoCaso voltar={VOLTAR} titulo="Caso" />);

    const volta = screen.getByRole("link", { name: /Voltar à fila/ });
    expect(volta.getAttribute("href")).toBe("/ouvidoria");
    expect(cartao().contains(volta)).toBe(false);
    expect(cartao().style.background).toBe("var(--cor-superficie)");
    expect(document.querySelector("[data-faixa-do-caso]")).toBeNull();
    expect(document.body.innerHTML).not.toContain("--degrade-marca");
  });

  it("a sobrelinha, o título, as etiquetas e o detalhe ficam dentro do cartão", () => {
    render(
      <CabecalhoDoCaso
        voltar={VOLTAR}
        sobrelinha="OUV-2026-0481"
        titulo="Atendimento grosseiro no balcão da farmácia"
        tituloEhConteudo
        etiquetas={<Etiqueta>Reclamação</Etiqueta>}
        detalhe="Relato enviado em 19/10/2026"
      />,
    );

    const titulo = screen.getByRole("heading", { level: 1, name: "Atendimento grosseiro no balcão da farmácia" });
    expect(cartao().contains(titulo)).toBe(true);
    expect(cartao().contains(screen.getByText("OUV-2026-0481"))).toBe(true);
    expect(cartao().contains(screen.getByText("Reclamação"))).toBe(true);
    expect(cartao().contains(screen.getByText("Relato enviado em 19/10/2026"))).toBe(true);
  });

  it("com sobrelinha as etiquetas vêm depois do título; sem ela, antes", () => {
    const { unmount } = render(
      <CabecalhoDoCaso voltar={VOLTAR} sobrelinha="OUV-1" titulo="Título" etiquetas={<Etiqueta>Grave</Etiqueta>} />,
    );
    const titulo = screen.getByRole("heading", { level: 1 });
    expect(titulo.compareDocumentPosition(screen.getByText("Grave")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    unmount();

    render(<CabecalhoDoCaso voltar={VOLTAR} titulo="CND-2026-0412" etiquetas={<Etiqueta>Rito completo</Etiqueta>} />);
    const titulo2 = screen.getByRole("heading", { level: 1 });
    expect(
      titulo2.compareDocumentPosition(screen.getByText("Rito completo")) & Node.DOCUMENT_POSITION_PRECEDING,
    ).toBeTruthy();
  });

  it("pinta o selo pelo nível que recebe, dentro do cartão", () => {
    render(<CabecalhoDoCaso voltar={VOLTAR} titulo="Caso" selo={{ nivel: 5, rotulo: "Vencido há 4 dias" }} />);

    const selo = screen.getByText("Vencido há 4 dias").closest("[data-nivel]") as HTMLElement;
    expect(selo.getAttribute("data-nivel")).toBe("5");
    expect(cartao().contains(selo)).toBe(true);
  });

  it("as ações tomam o lugar do selo, dentro do cartão", () => {
    render(
      <CabecalhoDoCaso
        voltar={VOLTAR}
        titulo="Caso"
        selo={{ nivel: 2, rotulo: "No prazo" }}
        acoes={<button type="button">Triar este caso</button>}
      />,
    );

    expect(cartao().contains(screen.getByRole("button", { name: "Triar este caso" }))).toBe(true);
    expect(screen.queryByText("No prazo")).toBeNull();
    expect(document.querySelector("[data-acoes-do-caso]")).not.toBeNull();
  });

  it("o título vai em caixa alta pelo estilo, e o título que é conteúdo fica como foi escrito", () => {
    const { unmount } = render(<CabecalhoDoCaso voltar={VOLTAR} titulo="CND-2026-0412" />);
    expect(screen.getByRole("heading", { level: 1 }).style.textTransform).toBe("uppercase");
    unmount();

    render(<CabecalhoDoCaso voltar={VOLTAR} titulo="Reunião da Diretoria" tituloEhConteudo />);
    expect(screen.getByRole("heading", { level: 1 }).style.textTransform).toBe("none");
  });

  it("as etapas ficam dentro do cartão, com data-etapa, e a atual tem aria-current", () => {
    render(
      <CabecalhoDoCaso
        voltar={VOLTAR}
        titulo="Caso"
        etapas={etapasPelaPosicao(["Recebida", "Validada", "Com a área", "Resposta recebida", "Encerrada"], 2)}
      />,
    );

    const lista = screen.getByRole("list", { name: "Etapas do caso" });
    expect(cartao().contains(lista)).toBe(true);
    expect(etapas().map((e) => e.getAttribute("data-etapa"))).toEqual(["feita", "feita", "atual", "pendente", "pendente"]);
    const atual = etapas()[2];
    expect(atual.getAttribute("aria-current")).toBe("step");
    expect(etapas().filter((e) => e.hasAttribute("aria-current"))).toHaveLength(1);
    expect(atual.textContent).toContain("Com a área");
  });

  it("a etapa feita leva o visto; a atual e a pendente, o número", () => {
    render(<CabecalhoDoCaso voltar={VOLTAR} titulo="Caso" etapas={etapasPelaPosicao(["A", "B", "C"], 1)} />);

    const marcas = etapas().map((e) => e.querySelector("[data-marca-da-etapa]")?.textContent);
    expect(marcas).toEqual(["✓", "2", "3"]);
  });

  it("as etapas são ligadas por um traço, menos a última", () => {
    render(<CabecalhoDoCaso voltar={VOLTAR} titulo="Caso" etapas={etapasPelaPosicao(["A", "B", "C"], 1)} />);

    const tracos = etapas().map((e) => e.querySelector("[data-traco-da-etapa]")?.getAttribute("data-traco-da-etapa"));
    expect(tracos).toEqual(["feito", "pendente", undefined]);
  });

  it("no celular as etapas rolam de lado dentro do cartão, sem empurrar a tela", () => {
    render(<CabecalhoDoCaso voltar={VOLTAR} titulo="Caso" etapas={etapasPelaPosicao(["A", "B", "C"], 0)} />);

    const lista = screen.getByRole("list", { name: "Etapas do caso" });
    expect(lista.className).toContain("max-md:overflow-x-auto");
    expect(lista.className).toContain("max-md:flex-nowrap");
    expect(cartao().style.minWidth).toBe("0px");
  });

  it("o caso encerrado tem todas as etapas feitas e nenhuma atual", () => {
    render(<CabecalhoDoCaso voltar={VOLTAR} titulo="Caso" etapas={etapasPelaPosicao(["A", "B"], 2)} />);

    expect(etapas().every((e) => e.getAttribute("data-etapa") === "feita")).toBe(true);
    expect(document.querySelector("[aria-current='step']")).toBeNull();
  });

  it("não há mais AcaoDaFaixa", () => {
    expect("AcaoDaFaixa" in modulo).toBe(false);
  });
});

describe("etapasPelaPosicao", () => {
  it("antes da atual, feitas; depois, pendentes", () => {
    expect(etapasPelaPosicao(["A", "B", "C"], 1).map((e) => e.estado)).toEqual(["feita", "atual", "pendente"]);
  });
});
