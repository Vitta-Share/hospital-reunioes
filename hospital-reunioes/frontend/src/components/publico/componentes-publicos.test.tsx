/**
 * @vitest-environment jsdom
 */

/**
 * As peças das telas públicas em passos (issue #2463, PRD #2342, protótipo
 * `telas/publicas.js`): o cartão de passo, a tela final com o protocolo, as
 * opções grandes e as portas.
 */

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Botao } from "@/components/ui/Botao";

import { CartaoDePasso } from "./CartaoDePasso";
import { OpcoesGrandes } from "./OpcoesGrandes";
import { PortasPublicas } from "./PortasPublicas";
import { TelaFinalPublica } from "./TelaFinalPublica";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("o cartão de passo", () => {
  function passo() {
    return render(
      <CartaoDePasso
        passo={{ n: 2, total: 5, rotulo: "Sobre o quê" }}
        titulo="O que você quer registrar?"
        texto="Diga do que se trata."
        voltar={<Botao variante="contorno">Voltar</Botao>}
        principal={<Botao>Continuar</Botao>}
      >
        <p>Os campos</p>
      </CartaoDePasso>,
    ).container;
  }

  it("mostra o progresso em segmentos, um por passo, com os feitos marcados", () => {
    const container = passo();

    const segmentos = [...container.querySelectorAll("[data-progresso] > span")];
    expect(segmentos).toHaveLength(5);
    expect(segmentos.map((s) => s.hasAttribute("data-feito"))).toEqual([true, true, false, false, false]);
  });

  it("diz o passo, o rótulo e a pergunta, com o texto e os campos", () => {
    const container = passo();

    expect(container.querySelector("[data-linha-do-passo]")?.textContent).toBe("Passo 2 de 5 · Sobre o quê");
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("O que você quer registrar?");
    expect(screen.getByText("Diga do que se trata.")).toBeTruthy();
    expect(screen.getByText("Os campos")).toBeTruthy();
  });

  it("o pé tem Voltar à esquerda e a ação principal à direita, e empilha no celular", () => {
    const container = passo();

    const pe = container.querySelector("[data-pe-do-passo]")!;
    expect([...pe.children].map((c) => c.textContent)).toEqual(["Voltar", "Continuar"]);
    expect(pe.className).toContain("justify-between");
    expect(pe.className).toContain("max-sm:flex-col-reverse");
    expect(pe.className).toContain("border-t");
  });

  it("sem passo (abertura e final), não mostra progresso nem a linha do passo", () => {
    const { container } = render(
      <CartaoDePasso titulo="Fale com a Ouvidoria" principal={<Botao>Começar</Botao>}>
        <p>Itens</p>
      </CartaoDePasso>,
    );

    expect(container.querySelector("[data-progresso]")).toBeNull();
    expect(container.querySelector("[data-linha-do-passo]")).toBeNull();
    const pe = container.querySelector("[data-pe-do-passo]")!;
    expect(pe.lastElementChild?.textContent).toBe("Começar");
  });
});

describe("a tela final pública", () => {
  it("mostra o certo, o protocolo, o código com Copiar e as duas ações", () => {
    const escrever = vi.fn(() => Promise.resolve());
    vi.stubGlobal("navigator", { clipboard: { writeText: escrever } });
    const { container } = render(
      <TelaFinalPublica
        titulo="Recebemos a sua manifestação"
        texto="Guarde o protocolo."
        protocolo="2026-0042"
        codigo="K7P-42Q"
        secundaria={<Botao variante="contorno">Fazer outra manifestação</Botao>}
        principal={<Botao>Acompanhar o caso</Botao>}
      />,
    );

    expect(container.querySelector("[data-icone-de-certo]")).not.toBeNull();
    const blocos = [...container.querySelectorAll("[data-bloco-do-codigo]")];
    expect(blocos.map((b) => b.querySelector("b")?.textContent)).toEqual(["2026-0042", "K7P-42Q"]);
    expect(blocos[0].textContent).toContain("Protocolo");
    expect(blocos[1].textContent).toContain("Código de acompanhamento");

    fireEvent.click(screen.getAllByRole("button", { name: /Copiar/ })[0]);
    expect(escrever).toHaveBeenCalledWith("2026-0042");

    const pe = container.querySelector("[data-pe-do-passo]")!;
    expect([...pe.children].map((c) => c.textContent)).toEqual(["Fazer outra manifestação", "Acompanhar o caso"]);
  });

  it("sem código, mostra só o protocolo", () => {
    const { container } = render(<TelaFinalPublica titulo="Pronto" protocolo="NSP-2026-0001" />);

    expect(container.querySelectorAll("[data-bloco-do-codigo]")).toHaveLength(1);
  });
});

describe("as opções grandes", () => {
  it("são botões com título e explicação, e marcam a escolhida", () => {
    const escolher = vi.fn();
    render(
      <OpcoesGrandes
        rotulo="Como você registrou"
        opcoes={[
          { valor: "anonimo", titulo: "Fiz anônimo", explicacao: "Tenho o código" },
          { valor: "ident", titulo: "Me identifiquei", explicacao: "Uso o e-mail ou telefone" },
        ]}
        escolhida="anonimo"
        aoEscolher={escolher}
      />,
    );

    const grupo = screen.getByRole("group", { name: "Como você registrou" });
    const botoes = [...grupo.querySelectorAll("button")];
    expect(botoes.map((b) => b.getAttribute("aria-pressed"))).toEqual(["true", "false"]);
    fireEvent.click(botoes[1]);
    expect(escolher).toHaveBeenCalledWith("ident");
  });
});

describe("as portas públicas", () => {
  it("levam cada atalho à sua rota, em grade que vira uma coluna no celular", () => {
    const { container } = render(
      <PortasPublicas
        rotulo="Outros caminhos"
        portas={[
          { href: "/manifestacao", titulo: "Falar com a Ouvidoria" },
          { href: "/acompanhar", titulo: "Acompanhar um protocolo" },
        ]}
      />,
    );

    const nav = screen.getByRole("navigation", { name: "Outros caminhos" });
    expect([...nav.querySelectorAll("a")].map((a) => [a.textContent, a.getAttribute("href")])).toEqual([
      ["Falar com a Ouvidoria", "/manifestacao"],
      ["Acompanhar um protocolo", "/acompanhar"],
    ]);
    expect(container.querySelector("[data-portas]")?.className).toContain("grid-cols-1");
  });
});
