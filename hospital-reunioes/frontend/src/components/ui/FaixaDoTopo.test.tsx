/**
 * @vitest-environment jsdom
 */

/**
 * A faixa do topo (issue #2402, PRD #2342, `PLATAFORMA.md` 3.4 e 5.7): azul,
 * sem foto, com o título, a frase de situação e a frase do propósito em
 * dourado. A frase é a do módulo (`NUCLEO.md` 7.1), uma por tela; quem usa a
 * faixa passa o módulo, não a frase.
 */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { FaixaDoTopo } from "./FaixaDoTopo";

afterEach(() => {
  cleanup();
});

const FRASES = ["Cuidar bem.", "Agir certo.", "Crescer juntos."];

function faixa(): HTMLElement {
  return document.querySelector("[data-faixa-do-topo]") as HTMLElement;
}

/** Os elementos da faixa cujo texto é uma das três frases do propósito. */
function frasesNaFaixa(): HTMLElement[] {
  return Array.from(faixa().querySelectorAll<HTMLElement>("*")).filter((el) =>
    FRASES.includes(el.textContent ?? ""),
  ).filter((el) => !FRASES.includes(el.parentElement?.textContent ?? ""));
}

describe("a faixa do topo", () => {
  it("abre em azul-escuro, sem foto, com o título e a frase de situação", () => {
    render(
      <FaixaDoTopo
        modulo="ouvidoria"
        titulo="Ouvidoria"
        situacao="4 pendências; a mais antiga venceu há 2 dias."
      />,
    );

    expect(faixa().style.background).toBe("var(--degrade-marca)");
    expect(faixa().querySelector("img")).toBeNull();
    expect(screen.getByRole("heading", { level: 1, name: "Ouvidoria" })).not.toBeNull();
    expect(screen.getByText("4 pendências; a mais antiga venceu há 2 dias.")).not.toBeNull();
  });

  it.each([
    ["ouvidoria", "Cuidar bem."],
    ["seguranca-do-paciente", "Cuidar bem."],
    ["comite-de-conduta", "Agir certo."],
    ["contas-medicas", "Agir certo."],
    ["reunioes", "Crescer juntos."],
    ["inicio", "Crescer juntos."],
  ] as const)("no módulo %s mostra só a frase %s, em dourado", (modulo, frase) => {
    render(<FaixaDoTopo modulo={modulo} titulo="Título" situacao="Tudo em dia." />);

    const frases = frasesNaFaixa();
    expect(frases).toHaveLength(1);
    expect(frases[0].textContent).toBe(frase);
    expect(frases[0].style.color).toBe("var(--cor-dourado-vivo)");
  });

  it("reserva duas linhas para a frase de situação", () => {
    render(<FaixaDoTopo modulo="ouvidoria" titulo="Ouvidoria" situacao="Tudo em dia." />);

    expect(screen.getByText("Tudo em dia.").style.minHeight).toBe("48px");
  });
});

const QUATRO = [
  { rotulo: "Vencidos", valor: "3" },
  { rotulo: "Vencem hoje", valor: "1" },
  { rotulo: "Próximos 7 dias", valor: "8" },
  { rotulo: "No prazo em 90 dias", valor: "87%" },
];

function fileira(): HTMLElement {
  return document.querySelector("[data-cartoes-do-modulo]") as HTMLElement;
}

describe("os cartões de número da faixa", () => {
  it("ficam na passagem do azul para o claro, quatro por linha no computador e dois no tablet", () => {
    render(<FaixaDoTopo modulo="ouvidoria" titulo="Ouvidoria" situacao="Tudo em dia." cartoes={QUATRO} />);

    expect(fileira().querySelectorAll("[data-cartao-de-numero]")).toHaveLength(4);
    expect(fileira().classList).toContain("md:grid-cols-2");
    expect(fileira().classList).toContain("lg:grid-cols-4");
    expect(fileira().style.marginTop).toBe("-40px");
    expect(faixa().style.paddingBottom).toBe("var(--espaco-10)");
  });

  it("sem cartões, a faixa fecha com 24 px embaixo", () => {
    render(<FaixaDoTopo modulo="ouvidoria" titulo="Ouvidoria" situacao="Tudo em dia." />);

    expect(fileira()).toBeNull();
    expect(faixa().style.paddingBottom).toBe("var(--espaco-6)");
  });

  it("no celular viram uma faixa que rola de lado dentro dela, sem a tela rolar", () => {
    render(<FaixaDoTopo modulo="ouvidoria" titulo="Ouvidoria" situacao="Tudo em dia." cartoes={QUATRO} />);

    const linha = fileira();
    // A fileira rola sozinha e não passa da largura do pai: sem margem
    // negativa dos lados, a página não ganha rolagem lateral.
    for (const classe of ["max-md:flex", "max-md:overflow-x-auto", "max-md:overscroll-x-contain"]) {
      expect(linha.classList).toContain(classe);
    }
    expect(linha.style.marginLeft).toBe("");
    expect(linha.style.marginRight).toBe("");
    expect(linha.style.maxWidth).toBe("100%");
    // Cada cartão guarda 40% da largura: o terceiro aparece pela metade.
    for (const item of Array.from(linha.children)) {
      expect(item.classList).toContain("max-md:flex-[0_0_40%]");
      expect(item.classList).toContain("max-md:min-w-36");
    }
  });
});

/**
 * O kit das telas (issue #2464): a linha do módulo acima do título (`sobre`,
 * o `.cab-modulo .sobre` do site do diretor) e até duas ações, a principal
 * clara e a de apoio "vidro". Os cartões levam o link, o destaque e o tom.
 */
describe("a faixa do topo do kit", () => {
  it("mostra a linha do módulo acima do título, só quando a tela passa", () => {
    render(
      <FaixaDoTopo
        modulo="seguranca-do-paciente"
        titulo="Notificações"
        sobre="Segurança do Paciente"
        situacao="Tudo em dia."
      />,
    );

    const sobre = screen.getByText("Segurança do Paciente");
    const titulo = screen.getByRole("heading", { level: 1, name: "Notificações" });
    expect(sobre.compareDocumentPosition(titulo) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(sobre.style.color).toBe("var(--cor-texto-sobre-marca-secundario)");
    cleanup();

    render(<FaixaDoTopo modulo="ouvidoria" titulo="Notificações" situacao="Tudo em dia." />);
    expect(faixa().querySelector("[data-sobre]")).toBeNull();
  });

  it("leva a ação principal e a de apoio, nessa ordem, no mesmo lugar", () => {
    render(
      <FaixaDoTopo
        modulo="reunioes"
        titulo="Reuniões"
        situacao="Tudo em dia."
        acao={<button type="button">Agendar Reunião</button>}
        acaoDeApoio={<button type="button">Ver no Calendário</button>}
      />,
    );

    const acoes = faixa().querySelector("[data-acoes-da-faixa]") as HTMLElement;
    expect(Array.from(acoes.querySelectorAll("button")).map((b) => b.textContent)).toEqual([
      "Agendar Reunião",
      "Ver no Calendário",
    ]);
  });

  it("passa o link, o destaque e o tom a cada cartão", () => {
    render(
      <FaixaDoTopo
        modulo="ouvidoria"
        titulo="Ouvidoria"
        situacao="Tudo em dia."
        cartoes={[
          { rotulo: "Vencidos", valor: "3", href: "/ouvidoria?vencidos", tom: "critico", destaque: true },
          { rotulo: "Vencem hoje", valor: "1", aoClicar: () => {} },
        ]}
      />,
    );

    const vencidos = screen.getByRole("link", { name: /vencidos/i });
    expect(vencidos.getAttribute("href")).toBe("/ouvidoria?vencidos");
    expect(vencidos.getAttribute("aria-current")).toBe("page");
    expect(vencidos.getAttribute("data-tom")).toBe("critico");
    expect(screen.getByRole("button", { name: /vencem hoje/i })).not.toBeNull();
  });
});

/**
 * O Início (issue #2405): o título é a saudação, em maiúsculas e minúsculas,
 * e a caixa de apoio (a próxima Reunião) fica à direita do texto.
 */
describe("a faixa do topo do Início", () => {
  it("em saudação, o título fica sem caixa alta e a caixa de apoio vem depois do texto", () => {
    render(
      <FaixaDoTopo
        modulo="inicio"
        titulo="Bom dia, Aurora!"
        saudacao
        situacao="Nada atrasado."
        apoio={<section aria-label="Próxima Reunião">Reunião de Diretoria</section>}
      />,
    );

    const titulo = screen.getByRole("heading", { level: 1, name: "Bom dia, Aurora!" });
    expect(titulo.style.textTransform).toBe("none");
    expect(titulo.style.font).toBe("var(--texto-saudacao)");
    const apoio = screen.getByRole("region", { name: "Próxima Reunião" });
    expect(faixa().contains(apoio)).toBe(true);
    expect(titulo.compareDocumentPosition(apoio) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("sem saudação, o título segue em caixa alta e não há caixa de apoio", () => {
    render(<FaixaDoTopo modulo="ouvidoria" titulo="Ouvidoria" situacao="Tudo em dia." />);

    expect(screen.getByRole("heading", { level: 1, name: "Ouvidoria" }).style.textTransform).toBe("uppercase");
    expect(faixa().querySelector("[data-apoio-da-faixa]")).toBeNull();
  });
});
