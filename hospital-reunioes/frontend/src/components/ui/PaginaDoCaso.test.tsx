/**
 * @vitest-environment jsdom
 */

/**
 * As peças da página de caso (issue #2408, PRD #2342), além do cabeçalho: o
 * leiaute de duas colunas, o quadro "O que fazer agora", o cartão de apoio da
 * lateral e a ficha de caixas cinza.
 */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Ficha } from "./Ficha";
import { LeiauteDoCaso } from "./LeiauteDoCaso";
import { CartaoDeApoio, OQueFazerAgora } from "./OQueFazerAgora";

afterEach(() => {
  cleanup();
});

describe("o leiaute do caso", () => {
  it("a coluna principal vem antes da lateral, que tem 340 px e fica presa ao rolar", () => {
    render(<LeiauteDoCaso principal={<p>Conteúdo</p>} lateral={<p>Ações</p>} />);

    const principal = document.querySelector("[data-coluna-principal]") as HTMLElement;
    const lateral = document.querySelector("[data-coluna-lateral]") as HTMLElement;
    expect(principal.textContent).toBe("Conteúdo");
    expect(lateral.textContent).toBe("Ações");
    expect(principal.compareDocumentPosition(lateral) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const grade = document.querySelector("[data-leiaute-do-caso]") as HTMLElement;
    expect(grade.className).toContain("min-[1100px]:grid-cols-[minmax(0,1fr)_340px]");
    expect(lateral.className).toContain("min-[1100px]:sticky");
  });

  it("sem lateral, a coluna principal fica sozinha", () => {
    render(<LeiauteDoCaso principal={<p>Só o conteúdo</p>} />);

    expect(document.querySelector("[data-coluna-lateral]")).toBeNull();
  });
});

describe("o quadro O que fazer agora", () => {
  it("traz o rótulo, o título, o texto e os botões em coluna, um só cheio", () => {
    const cobrar = vi.fn();
    render(
      <OQueFazerAgora
        titulo="A área estourou o prazo há 4 dias"
        texto="Cobre a área."
        acoes={[
          { rotulo: "Cobrar Rodrigo", aoClicar: cobrar },
          { rotulo: "Redirecionar", aoClicar: () => {} },
          { rotulo: "Encerrar sem resposta", aoClicar: () => {} },
        ]}
      />,
    );

    const quadro = screen.getByRole("region", { name: "O que fazer agora" });
    expect(quadro.hasAttribute("data-o-que-fazer-agora")).toBe(true);
    expect(screen.getByText("A área estourou o prazo há 4 dias")).not.toBeNull();
    expect(screen.getByText("Cobre a área.")).not.toBeNull();
    const variantes = Array.from(quadro.querySelectorAll("[data-variante]")).map((b) => b.getAttribute("data-variante"));
    expect(variantes).toEqual(["cheio", "contorno", "contorno"]);
    fireEvent.click(screen.getByRole("button", { name: "Cobrar Rodrigo" }));
    expect(cobrar).toHaveBeenCalledTimes(1);
  });

  it("a ação destrutiva vem com texto vermelho, e a ação com endereço é link", () => {
    render(
      <OQueFazerAgora
        titulo="Hoje, às 14:00"
        acoes={[
          { rotulo: "Começar a Ata Guiada", href: "/reunioes/1/ata-guiada" },
          { rotulo: "Desmarcar", aoClicar: () => {}, destrutiva: true },
        ]}
      />,
    );

    expect(screen.getByRole("link", { name: "Começar a Ata Guiada" }).getAttribute("href")).toBe("/reunioes/1/ata-guiada");
    expect(screen.getByRole("button", { name: "Desmarcar" }).getAttribute("data-variante")).toBe("destrutivo");
  });

  it("sem ação cheia, os botões ficam todos de contorno", () => {
    render(<OQueFazerAgora titulo="Encerrado" acoes={[{ rotulo: "Arquivar", aoClicar: () => {}, contorno: true }]} />);

    expect(screen.getByRole("button", { name: "Arquivar" }).getAttribute("data-variante")).toBe("contorno");
  });

  it("aceita conteúdo próprio abaixo dos botões", () => {
    render(
      <OQueFazerAgora titulo="Votar" acoes={[]}>
        <p>Como fazer</p>
      </OQueFazerAgora>,
    );

    expect(screen.getByText("Como fazer")).not.toBeNull();
  });
});

describe("o cartão de apoio", () => {
  it("tem o rótulo pequeno, o texto e os botões", () => {
    render(
      <CartaoDeApoio rotulo="Segurança do paciente" texto="O Núcleo recebe só o necessário.">
        <button type="button">Enviar ao NSP</button>
      </CartaoDeApoio>,
    );

    expect(screen.getByRole("region", { name: "Segurança do paciente" })).not.toBeNull();
    expect(screen.getByText("O Núcleo recebe só o necessário.")).not.toBeNull();
    expect(screen.getByRole("button", { name: "Enviar ao NSP" })).not.toBeNull();
  });
});

describe("a ficha", () => {
  it("caixas com rótulo e valor, três por linha no computador e uma no celular", () => {
    render(
      <Ficha
        itens={[
          { rotulo: "Tipo", valor: "Reclamação" },
          { rotulo: "Gravidade", valor: "Grave" },
        ]}
      />,
    );

    const ficha = document.querySelector("[data-ficha]") as HTMLElement;
    expect(ficha.tagName).toBe("DL");
    expect(ficha.className).toContain("md:grid-cols-3");
    expect(ficha.className).toContain("grid-cols-1");
    expect(Array.from(ficha.querySelectorAll("dt")).map((d) => d.textContent)).toEqual(["Tipo", "Gravidade"]);
    expect(Array.from(ficha.querySelectorAll("dd")).map((d) => d.textContent)).toEqual(["Reclamação", "Grave"]);
  });
});
