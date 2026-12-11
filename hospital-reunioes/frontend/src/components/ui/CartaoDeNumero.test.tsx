/**
 * @vitest-environment jsdom
 */

/**
 * O cartão de número (issue #2402, PRD #2342, `PLATAFORMA.md` 4.16): todos
 * com a mesma altura, 104 px, com o rótulo reservando duas linhas. O rótulo
 * curto e o comprido dão o mesmo cartão, então o topo do módulo não pula.
 */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { apareceComoFoiEscrito } from "@/lib/caixa-alta";

import { CartaoDeNumero } from "./CartaoDeNumero";

afterEach(() => {
  cleanup();
});

function cartao(rotulo: string): HTMLElement {
  return screen.getByText(rotulo).closest("[data-cartao-de-numero]") as HTMLElement;
}

describe("o cartão de número", () => {
  it("tem 104 px de altura com o rótulo curto e com o comprido", () => {
    render(
      <>
        <CartaoDeNumero rotulo="Vencidos" valor="3" />
        <CartaoDeNumero rotulo="No prazo nos últimos noventa dias, contando as reabertas" valor="87%" />
      </>,
    );

    for (const rotulo of ["Vencidos", "No prazo nos últimos noventa dias, contando as reabertas"]) {
      const elemento = cartao(rotulo);
      expect(elemento.style.height).toBe("104px");
      expect(elemento.style.boxSizing).toBe("border-box");
    }
  });

  it("reserva duas linhas para o rótulo e corta o que passar delas", () => {
    render(<CartaoDeNumero rotulo="Vencidos" valor="3" />);

    const rotulo = screen.getByText("Vencidos");
    expect(rotulo.style.height).toBe("32px");
    expect(rotulo.style.overflow).toBe("hidden");
    expect(rotulo.style.webkitLineClamp).toBe("2");
  });

  // Revisão do PR #2443: no celular o cartão tem 144 px; com o recheio do
  // computador (20 + 16 + 40 + 20) sobram 48 px e o "100%" passa por baixo do
  // ícone. Abaixo de 768 px o recheio encolhe (padding 12, gap 8, ícone 32)
  // e sobram 80 px para o rótulo e o número. O jsdom não avalia media query,
  // então o teste confere as classes que a carregam e que o estilo em linha
  // não as sobrepõe.
  it("encolhe o recheio abaixo de 768 px para o número caber ao lado do ícone", () => {
    render(<CartaoDeNumero rotulo="Respondidas no prazo" valor="100%" icone={<svg />} />);

    const elemento = cartao("Respondidas no prazo");
    const classes = elemento.className.split(/\s+/);
    expect(classes).toEqual(expect.arrayContaining(["max-md:p-(--espaco-3)", "max-md:gap-(--espaco-2)"]));
    expect(elemento.style.padding).toBe("");
    expect(elemento.style.gap).toBe("");

    const icone = elemento.querySelector("[aria-hidden]") as HTMLElement;
    expect(icone.className.split(/\s+/)).toContain("max-md:size-(--espaco-7)");
    expect(icone.style.width).toBe("");
    expect(icone.style.height).toBe("");
  });

  it("mostra o número com algarismos de mesma largura", () => {
    render(<CartaoDeNumero rotulo="Vencem hoje" valor="12" />);

    const valor = screen.getByText("12");
    expect(valor.style.font).toBe("var(--texto-numero)");
    expect(valor.style.fontVariantNumeric).toBe("tabular-nums");
  });
});

/**
 * O cartão que leva a algum lugar, o destacado e o de tom crítico (issue
 * #2464): o cartão de navegação é clicável por inteiro, sem botão "Ver"
 * (`PLATAFORMA.md` 4.7); o destacado é o da visão aberta; o tom crítico pinta
 * o número de vermelho quando ele passa de zero ("Prazos vencidos").
 */
describe("o cartão de número que age", () => {
  it("sem href nem aoClicar, não é link nem botão", () => {
    render(<CartaoDeNumero rotulo="Vencidos" valor="3" />);

    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("com href, é um link por inteiro, com o rótulo e o número no nome", () => {
    render(<CartaoDeNumero rotulo="Atas paradas" valor="2" href="/reunioes?atas=paradas" />);

    const link = screen.getByRole("link", { name: /atas paradas\s*2/i });
    expect(link.getAttribute("href")).toBe("/reunioes?atas=paradas");
    expect(link.hasAttribute("data-cartao-de-numero")).toBe(true);
    expect(link.style.height).toBe("104px");
  });

  it("com aoClicar, é um botão por inteiro", () => {
    const aoClicar = vi.fn();
    render(<CartaoDeNumero rotulo="Vencem em até 48 horas" valor="05" aoClicar={aoClicar} />);

    fireEvent.click(screen.getByRole("button", { name: /vencem em até 48 horas/i }));

    expect(aoClicar).toHaveBeenCalledTimes(1);
  });

  // Revisão do PR #2466: o `button` está na regra base da Caixa alta (ADR
  // 0080), e o rótulo e o número herdariam a caixa alta e a entreletra dela.
  // Na mesma fileira o cartão-botão sairia diferente do cartão-link e do
  // parado. O jsdom não carrega o CSS: o teste confere as classes que devolvem
  // a caixa e a entreletra normais.
  it("com aoClicar, o rótulo e o número saem como foram escritos, iguais aos do link", () => {
    render(
      <>
        <CartaoDeNumero rotulo="Prazos vencidos" valor="03" aoClicar={() => {}} />
        <CartaoDeNumero rotulo="Atas paradas" valor="2" href="/reunioes" />
      </>,
    );

    for (const rotulo of ["Prazos vencidos", "Atas paradas"]) {
      const elemento = cartao(rotulo);
      expect(elemento.className.split(/\s+/)).toEqual(expect.arrayContaining(["normal-case", "tracking-normal"]));
      expect(apareceComoFoiEscrito(screen.getByText(rotulo))).toBe(true);
    }
    expect(apareceComoFoiEscrito(screen.getByText("03"))).toBe(true);
  });

  it("o destacado diz que é o aberto: aria-current no link, aria-pressed no botão", () => {
    render(
      <>
        <CartaoDeNumero rotulo="Com você agora" valor="4" href="/pops" destaque />
        <CartaoDeNumero rotulo="Em andamento" valor="9" href="/pops/andamento" />
        <CartaoDeNumero rotulo="Vencidos" valor="1" aoClicar={() => {}} destaque />
        <CartaoDeNumero rotulo="Hoje" valor="2" aoClicar={() => {}} />
      </>,
    );

    expect(screen.getByRole("link", { name: /com você agora/i }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("link", { name: /em andamento/i }).getAttribute("aria-current")).toBeNull();
    expect(screen.getByRole("button", { name: /vencidos/i }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: /hoje/i }).getAttribute("aria-pressed")).toBe("false");
    expect(cartao("Com você agora").getAttribute("data-destaque")).toBe("");
    expect(cartao("Em andamento").hasAttribute("data-destaque")).toBe(false);
  });

  it("no tom crítico, o número e o ícone ficam na cor crítica", () => {
    render(
      <>
        <CartaoDeNumero rotulo="Prazos vencidos" valor="03" tom="critico" icone={<svg />} />
        <CartaoDeNumero rotulo="No prazo" valor="87%" icone={<svg />} />
      </>,
    );

    expect(screen.getByText("03").style.color).toBe("var(--cor-critico-texto)");
    expect(screen.getByText("87%").style.color).toBe("var(--cor-texto-titulo)");
    const icone = cartao("Prazos vencidos").querySelector("[aria-hidden]") as HTMLElement;
    expect(icone.style.color).toBe("var(--cor-critico-texto)");
    expect(cartao("Prazos vencidos").getAttribute("data-tom")).toBe("critico");
  });
});

describe("a variação da semana (issue #2413)", () => {
  it("mostra a linha embaixo do número, com o tom que diz se melhorou ou piorou", () => {
    render(
      <>
        <CartaoDeNumero rotulo="Conformidade" valor="82%" variacao={{ texto: "+3 pontos na semana", tom: "melhora" }} />
        <CartaoDeNumero rotulo="Aguardam assinatura" valor="2" variacao={{ texto: "1 a mais", tom: "piora" }} />
        <CartaoDeNumero rotulo="Vencem em 3 dias" valor="3" variacao={{ texto: "mesmo número", tom: "neutro" }} />
      </>,
    );

    const linha = (rotulo: string) => cartao(rotulo).querySelector("[data-variacao]") as HTMLElement;
    expect(linha("Conformidade").textContent).toBe("+3 pontos na semana");
    expect(linha("Conformidade").getAttribute("data-variacao")).toBe("melhora");
    expect(linha("Aguardam assinatura").getAttribute("data-variacao")).toBe("piora");
    expect(linha("Vencem em 3 dias").getAttribute("data-variacao")).toBe("neutro");
  });

  it("com a variação, todos crescem juntos para a mesma altura fixa", () => {
    render(
      <>
        <CartaoDeNumero rotulo="Com" valor="1" variacao={{ texto: "igual", tom: "neutro" }} />
        <CartaoDeNumero rotulo="Outro com" valor="2" variacao={{ texto: "um texto bem mais comprido que o outro", tom: "piora" }} />
        <CartaoDeNumero rotulo="Sem" valor="3" />
      </>,
    );

    expect(cartao("Com").style.height).toBe(cartao("Outro com").style.height);
    expect(cartao("Com").style.height).not.toBe(cartao("Sem").style.height);
    expect(cartao("Sem").style.height).toBe("104px");
  });
});
