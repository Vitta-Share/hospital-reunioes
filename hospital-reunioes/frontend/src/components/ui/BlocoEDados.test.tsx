/**
 * @vitest-environment jsdom
 */

/**
 * As peças de conteúdo do kit das telas (issue #2464, PRD #2342): o bloco
 * (`cartao bloco`), a barra de progresso (`prog`), a linha do tempo
 * (`ul.tempo`) e os pares de dados (`dl.pares`) do site do diretor.
 */
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { BarraDeProgresso } from "./BarraDeProgresso";
import { Bloco } from "./Bloco";
import { LinhaDoTempo } from "./LinhaDoTempo";
import { ParesDeDados } from "./ParesDeDados";

afterEach(() => {
  cleanup();
});

describe("o bloco", () => {
  it("é uma região com o título como nome, as ações ao lado do título e o corpo embaixo", () => {
    render(
      <Bloco titulo="Minhas pendências" acoes={<button type="button">Ver todas</button>}>
        <p>Corpo do bloco</p>
      </Bloco>,
    );

    const bloco = screen.getByRole("region", { name: "Minhas pendências" });
    const titulo = within(bloco).getByRole("heading", { level: 2, name: "Minhas pendências" });
    const cabecalho = titulo.parentElement as HTMLElement;
    expect(within(cabecalho).getByRole("button", { name: "Ver todas" })).not.toBeNull();
    expect(within(bloco).getByText("Corpo do bloco").closest("[data-corpo-do-bloco]")).not.toBeNull();
  });

  it("tem o título em caixa alta e o cartão branco com borda, sem sombra", () => {
    render(<Bloco titulo="Notificações">corpo</Bloco>);

    const bloco = screen.getByRole("region", { name: "Notificações" });
    expect(bloco.style.background).toBe("var(--cor-superficie)");
    expect(bloco.style.borderRadius).toBe("var(--raio)");
    expect(bloco.style.boxShadow).toBe("");
    expect(screen.getByRole("heading", { name: "Notificações" }).style.textTransform).toBe("uppercase");
  });

  it("aceita o título em outro nível, para o bloco dentro de outro", () => {
    render(
      <Bloco titulo="Datas" nivel={3}>
        corpo
      </Bloco>,
    );

    expect(screen.getByRole("heading", { level: 3, name: "Datas" })).not.toBeNull();
  });
});

describe("a barra de progresso", () => {
  it("diz o valor ao leitor de tela e preenche na proporção", () => {
    render(<BarraDeProgresso rotulo="Itens feitos" valor={3} maximo={4} />);

    const barra = screen.getByRole("progressbar", { name: "Itens feitos" });
    expect(barra.getAttribute("aria-valuenow")).toBe("3");
    expect(barra.getAttribute("aria-valuemin")).toBe("0");
    expect(barra.getAttribute("aria-valuemax")).toBe("4");
    expect((barra.firstElementChild as HTMLElement).style.width).toBe("75%");
  });

  it("não passa de cheia nem fica negativa", () => {
    render(
      <>
        <BarraDeProgresso rotulo="Acima" valor={130} />
        <BarraDeProgresso rotulo="Abaixo" valor={-5} />
      </>,
    );

    expect((screen.getByRole("progressbar", { name: "Acima" }).firstElementChild as HTMLElement).style.width).toBe("100%");
    expect((screen.getByRole("progressbar", { name: "Abaixo" }).firstElementChild as HTMLElement).style.width).toBe("0%");
  });

  it("pinta na cor de ação, ou no tom crítico ou de sucesso", () => {
    render(
      <>
        <BarraDeProgresso rotulo="Padrão" valor={50} />
        <BarraDeProgresso rotulo="Perda" valor={50} tom="critico" />
        <BarraDeProgresso rotulo="Meta" valor={50} tom="sucesso" />
      </>,
    );

    const preenchimento = (nome: string) =>
      (screen.getByRole("progressbar", { name: nome }).firstElementChild as HTMLElement).style.background;
    expect(preenchimento("Padrão")).toBe("var(--cor-acao)");
    expect(preenchimento("Perda")).toBe("var(--cor-critico-solido)");
    expect(preenchimento("Meta")).toBe("var(--cor-sucesso-solido)");
  });
});

describe("a linha do tempo", () => {
  const MARCOS = [
    { titulo: "Notificação recebida", quando: "02/11, 08:14", estado: "feito" as const },
    { titulo: "Triagem", quando: "03/11, 10:00", estado: "agora" as const },
    { titulo: "Análise de causa", quando: "Até 12/11" },
  ];

  it("é uma lista com nome, um item por marco, com o título e o quando", () => {
    render(<LinhaDoTempo rotulo="Histórico do caso" marcos={MARCOS} />);

    const lista = screen.getByRole("list", { name: "Histórico do caso" });
    const itens = within(lista).getAllByRole("listitem");
    expect(itens).toHaveLength(3);
    expect(within(itens[0]).getByText("Notificação recebida")).not.toBeNull();
    expect(within(itens[0]).getByText("02/11, 08:14")).not.toBeNull();
  });

  it("marca o marco de agora com aria-current e só ele", () => {
    render(<LinhaDoTempo rotulo="Histórico do caso" marcos={MARCOS} />);

    const itens = screen.getAllByRole("listitem");
    expect(itens.map((item) => item.getAttribute("aria-current"))).toEqual([null, "step", null]);
    expect(itens.map((item) => item.getAttribute("data-estado"))).toEqual(["feito", "agora", "futuro"]);
  });
});

describe("os pares de dados", () => {
  it("é uma lista de definição, rótulo e valor em pares", () => {
    render(
      <ParesDeDados
        pares={[
          { rotulo: "Último acesso", valor: "hoje, 09:12" },
          { rotulo: "Cadastro", valor: "Interno" },
        ]}
      />,
    );

    const lista = document.querySelector("dl") as HTMLElement;
    expect(Array.from(lista.querySelectorAll("dt")).map((dt) => dt.textContent)).toEqual(["Último acesso", "Cadastro"]);
    expect(Array.from(lista.querySelectorAll("dd")).map((dd) => dd.textContent)).toEqual(["hoje, 09:12", "Interno"]);
  });

  it("fica em duas colunas a partir do tablet e em uma no celular", () => {
    render(<ParesDeDados pares={[{ rotulo: "Cargo", valor: "Enfermeira" }]} />);

    const classes = (document.querySelector("dl") as HTMLElement).className.split(/\s+/);
    expect(classes).toEqual(expect.arrayContaining(["grid-cols-[minmax(120px,max-content)_1fr]", "max-md:grid-cols-1"]));
  });
});
