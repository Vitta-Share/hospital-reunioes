/**
 * @vitest-environment jsdom
 */

/**
 * O cabeçalho da página de caso (issue #2408, PRD #2342, `PLATAFORMA.md` 5.3,
 * 3.4 e 4.16): a faixa azul-escura com a volta, o selo de situação, o título e
 * uma ação cheia, e abaixo dela a linha de etapas do caso. É o mesmo cabeçalho
 * na Ouvidoria, no NSP, no Comitê e na Reunião.
 *
 * A cor sai do nível e da etapa: o teste confere `data-nivel` e `data-etapa`,
 * nunca a classe de cor.
 */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { AcaoDaFaixa, CabecalhoDoCaso, etapasPelaPosicao } from "./CabecalhoDoCaso";

afterEach(() => {
  cleanup();
});

const VOLTAR = { href: "/ouvidoria", texto: "Painel da Ouvidoria" };

function cabecalho(): HTMLElement {
  return document.querySelector("[data-cabecalho-do-caso]") as HTMLElement;
}

function faixa(): HTMLElement {
  return document.querySelector("[data-faixa-do-caso]") as HTMLElement;
}

function etapas(): HTMLElement[] {
  return Array.from(document.querySelectorAll<HTMLElement>("[data-etapa]"));
}

describe("o cabeçalho do caso", () => {
  it("abre na faixa azul-escura com a volta, o selo e o título", () => {
    render(
      <CabecalhoDoCaso
        voltar={VOLTAR}
        titulo="Manifestação 2026-0007"
        selo={{ nivel: 5, rotulo: "Vencido há 1 dia" }}
      />,
    );

    expect(faixa().style.background).toBe("var(--degrade-marca)");
    expect(screen.getByRole("heading", { level: 1, name: "Manifestação 2026-0007" })).not.toBeNull();
    const volta = screen.getByRole("link", { name: /Painel da Ouvidoria/ });
    expect(volta.getAttribute("href")).toBe("/ouvidoria");
    expect(faixa().contains(volta)).toBe(true);
  });

  it("pinta o selo pelo nível que recebe, e o selo fica dentro da faixa", () => {
    render(<CabecalhoDoCaso voltar={VOLTAR} titulo="Caso" selo={{ nivel: 4, rotulo: "Vence hoje" }} />);

    const selo = screen.getByText("Vence hoje").closest("[data-nivel]") as HTMLElement;
    expect(selo.getAttribute("data-nivel")).toBe("4");
    expect(faixa().contains(selo)).toBe(true);
    expect(faixa().querySelectorAll("[data-nivel]")).toHaveLength(1);
  });

  it("sem prazo, o selo fica no nível 0, o cinza", () => {
    render(<CabecalhoDoCaso voltar={VOLTAR} titulo="Reunião" selo={{ nivel: 0, rotulo: "Programada" }} />);

    expect(document.querySelector("[data-nivel]")?.getAttribute("data-nivel")).toBe("0");
  });

  it("o título vai em caixa alta pelo estilo, e o título que é conteúdo fica como foi escrito", () => {
    const { unmount } = render(<CabecalhoDoCaso voltar={VOLTAR} titulo="Caso" selo={{ nivel: 2, rotulo: "No prazo" }} />);
    expect(screen.getByRole("heading", { level: 1 }).style.textTransform).toBe("uppercase");
    unmount();

    render(
      <CabecalhoDoCaso
        voltar={VOLTAR}
        titulo="Reunião de diretoria, 3 de dezembro"
        tituloEhConteudo
        selo={{ nivel: 0, rotulo: "Programada" }}
      />,
    );
    expect(screen.getByRole("heading", { level: 1 }).style.textTransform).toBe("none");
  });

  it("leva a linha de situação abaixo do título", () => {
    render(
      <CabecalhoDoCaso
        voltar={VOLTAR}
        titulo="Caso"
        selo={{ nivel: 2, rotulo: "No prazo" }}
        detalhe="Recepção, 26/08/2026."
      />,
    );

    expect(faixa().textContent).toContain("Recepção, 26/08/2026.");
  });

  it("a ação mora na faixa, uma cheia e as de apoio translúcidas", () => {
    render(
      <CabecalhoDoCaso
        voltar={VOLTAR}
        titulo="Caso"
        selo={{ nivel: 2, rotulo: "No prazo" }}
        acoes={
          <>
            <AcaoDaFaixa variante="principal">Validar e acionar</AcaoDaFaixa>
            <AcaoDaFaixa variante="apoio">Encerrar</AcaoDaFaixa>
          </>
        }
      />,
    );

    const principal = screen.getByRole("button", { name: "Validar e acionar" });
    const apoio = screen.getByRole("button", { name: "Encerrar" });
    expect(faixa().contains(principal)).toBe(true);
    expect(principal.getAttribute("data-acao-da-faixa")).toBe("principal");
    expect(apoio.getAttribute("data-acao-da-faixa")).toBe("apoio");
    expect(document.querySelectorAll('[data-acao-da-faixa="principal"]')).toHaveLength(1);
  });

  it("a ação com endereço vira link", () => {
    render(
      <AcaoDaFaixa variante="principal" href="/ata.pdf" target="_blank">
        Baixar PDF
      </AcaoDaFaixa>,
    );

    const link = screen.getByRole("link", { name: "Baixar PDF" });
    expect(link.getAttribute("href")).toBe("/ata.pdf");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
  });
});

describe("a linha de etapas do caso", () => {
  it("marca cada etapa como feita, atual ou pendente, e a atual como o passo do caso", () => {
    render(
      <CabecalhoDoCaso
        voltar={VOLTAR}
        titulo="Caso"
        selo={{ nivel: 2, rotulo: "No prazo" }}
        etapas={etapasPelaPosicao(["Recebida", "Com a área", "Respondida", "Encerrada"], 1)}
      />,
    );

    expect(etapas().map((li) => [li.textContent?.replace(", feita", ""), li.dataset.etapa])).toEqual([
      ["1Recebida", "feita"],
      ["2Com a área", "atual"],
      ["3Respondida", "pendente"],
      ["4Encerrada", "pendente"],
    ]);
    expect(etapas()[1].getAttribute("aria-current")).toBe("step");
    expect(etapas().filter((li) => li.hasAttribute("aria-current"))).toHaveLength(1);
  });

  it("fica abaixo da faixa, num cartão claro, e rola de lado dentro dele no celular", () => {
    render(
      <CabecalhoDoCaso
        voltar={VOLTAR}
        titulo="Caso"
        selo={{ nivel: 2, rotulo: "No prazo" }}
        etapas={etapasPelaPosicao(["Recebida", "Em triagem"], 0)}
      />,
    );

    const lista = screen.getByRole("list", { name: "Etapas do caso" });
    expect(faixa().contains(lista)).toBe(false);
    expect(cabecalho().contains(lista)).toBe(true);
    expect(lista.className).toContain("overflow-x-auto");
    expect(cabecalho().style.minWidth).toBe("0px");
  });

  it("sem etapas, não desenha a linha", () => {
    render(<CabecalhoDoCaso voltar={VOLTAR} titulo="Caso" selo={{ nivel: 2, rotulo: "No prazo" }} />);

    expect(screen.queryByRole("list", { name: "Etapas do caso" })).toBeNull();
  });
});

describe("as etapas pela posição", () => {
  it("antes da atual são feitas, depois são pendentes", () => {
    expect(etapasPelaPosicao(["A", "B", "C"], 1).map((e) => e.estado)).toEqual(["feita", "atual", "pendente"]);
  });

  it("com a posição no fim, todas estão feitas", () => {
    expect(etapasPelaPosicao(["A", "B"], 2).map((e) => e.estado)).toEqual(["feita", "feita"]);
  });
});
