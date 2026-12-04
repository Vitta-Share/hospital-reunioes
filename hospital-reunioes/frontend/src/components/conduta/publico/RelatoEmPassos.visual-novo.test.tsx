/**
 * @vitest-environment jsdom
 */

/**
 * O Canal de Conduta igual à referência (issue #2463, PRD #2342, `T.conduta`
 * e `portas` do protótipo): a abertura "Relate uma conduta que fere o Código"
 * com "Começar", os cinco passos no cartão de passo, a tela final com o
 * protocolo, o código e a nota de 1 a 5, e as quatro portas abaixo do cartão.
 * Sem a chave, fica como hoje (`RelatoEmPassos.test.tsx`).
 */

import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MolduraDoCanal } from "./MolduraDoCanal";
import { AcompanharRelato } from "./AcompanharRelato";
import { RelatoEmPassos } from "./RelatoEmPassos";

const PROTOCOLO = { protocolo: "CC-K7M4-Q2XT", codigo: "ABCD234567", voltar_a_partir_de: "2026-11-27" };

function json(status: number, corpo: unknown): Response {
  return new Response(JSON.stringify(corpo), { status, headers: { "Content-Type": "application/json" } });
}

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      if (url.includes("/conduta/abertura")) return json(200, { aberto: true });
      if (url.endsWith("/textos")) return json(200, { textos: {} });
      if (url.endsWith("/relatos")) return json(201, PROTOCOLO);
      if (url.endsWith("/relatos/aviso")) return json(200, { aviso: null });
      if (url.endsWith("/relatos/confianca")) return new Response(null, { status: 204 });
      return json(404, { detail: "Not Found" });
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const clicar = (nome: string | RegExp) => fireEvent.click(screen.getByRole("button", { name: nome }));
const titulo = () => screen.getByRole("heading", { level: 2 }).textContent;
const linhaDoPasso = (c: HTMLElement) => c.querySelector("[data-linha-do-passo]")?.textContent;
const pe = (c: HTMLElement) => [...c.querySelector("[data-pe-do-passo]")!.children].map((e) => e.textContent);
const escolher = (grupo: string | RegExp, opcao: string | RegExp) =>
  fireEvent.click(within(screen.getByRole("group", { name: grupo })).getByRole("button", { name: opcao }));

describe("o Canal de Conduta no visual novo", () => {
  it("a faixa diz Canal de Conduta, a frase da referência e Agir certo., com as quatro portas abaixo", async () => {
    const { container } = render(
      <MolduraDoCanal>
        <RelatoEmPassos />
      </MolduraDoCanal>,
    );

    const faixa = container.querySelector("[data-faixa-de-marca]")!;
    expect(faixa.textContent).toContain("Sigiloso, com proteção contra retaliação. Vai direto ao Comitê de Conduta.");
    expect(faixa.textContent).toContain("Agir certo.");
    const portas = await screen.findByRole("navigation", { name: "Outros caminhos" });
    expect([...portas.querySelectorAll("a")].map((a) => a.getAttribute("href"))).toEqual([
      "/conduta/departamento-pessoal",
      "/manifestacao",
      "/conduta/protecao",
      "/api/conduta/codigo-de-conduta",
    ]);
    await waitFor(() =>
      expect(container.querySelector("[data-rodape-publico]")?.textContent).toBe(
        "Hospital São Matheus, Bangu, Rio de Janeiro",
      ),
    );
  });

  it("abre pelo cartão Relate uma conduta que fere o Código, com Já relatei: acompanhar e Começar", () => {
    const { container } = render(<RelatoEmPassos />);

    expect(titulo()).toBe("Relate uma conduta que fere o Código");
    expect(container.querySelectorAll("[data-campos-do-passo] li")).toHaveLength(3);
    expect(pe(container)).toEqual(["Já relatei: acompanhar", "Começar"]);
    expect(container.querySelector("[data-pe-do-passo] a")?.getAttribute("href")).toBe("/conduta/acompanhar");
  });

  it("segue pelos cinco passos no cartão de passo, sem pintar à mão", async () => {
    const { container } = render(<RelatoEmPassos />);

    clicar("Começar");
    expect(linhaDoPasso(container)).toBe("Passo 1 de 5 · Antes de começar");
    expect(titulo()).toBe("Como o seu relato é tratado");
    expect(screen.getByText("Sigilo")).toBeTruthy();
    expect(screen.getByText("Privacidade")).toBeTruthy();
    expect(pe(container)).toEqual(["Voltar", "Continuar"]);
    fireEvent.click(screen.getByRole("checkbox"));
    clicar("Continuar");

    expect(linhaDoPasso(container)).toBe("Passo 2 de 5 · Como relatar");
    expect(titulo()).toBe("Como você quer relatar?");
    escolher("Identificação", /Anônimo/);
    clicar("Continuar");

    expect(linhaDoPasso(container)).toBe("Passo 3 de 5 · Sobre o quê");
    expect(titulo()).toBe("Sobre o que é o relato?");
    escolher(/envolve a Direção/, "Não");
    clicar("Continuar");

    expect(linhaDoPasso(container)).toBe("Passo 4 de 5 · O que aconteceu");
    expect(titulo()).toBe("Conte o que aconteceu");
    fireEvent.change(screen.getByLabelText("O que aconteceu?"), { target: { value: "Gritou com a equipe." } });
    clicar("Continuar");

    expect(linhaDoPasso(container)).toBe("Passo 5 de 5 · Revisão");
    expect(titulo()).toBe("Confira antes de enviar");
    expect(pe(container)).toEqual(["Voltar", "Registrar o relato"]);
    expect(container.innerHTML).not.toMatch(/rounded-xl|bg-primary|text-slate-/);
  });

  it("no fim, mostra o protocolo e o código com Copiar, a nota de 1 a 5 e as duas ações", async () => {
    const { container } = render(<RelatoEmPassos />);

    clicar("Começar");
    fireEvent.click(screen.getByRole("checkbox"));
    clicar("Continuar");
    escolher("Identificação", /Anônimo/);
    clicar("Continuar");
    escolher(/envolve a Direção/, "Não");
    clicar("Continuar");
    fireEvent.change(screen.getByLabelText("O que aconteceu?"), { target: { value: "Gritou com a equipe." } });
    clicar("Continuar");
    clicar("Registrar o relato");

    await screen.findByText("CC-K7M4-Q2XT");
    expect(titulo()).toBe("Relato registrado");
    expect([...container.querySelectorAll("[data-bloco-do-codigo] b")].map((b) => b.textContent)).toEqual([
      "CC-K7M4-Q2XT",
      "ABCD234567",
    ]);
    const nota = screen.getByRole("group", { name: /Como foi relatar por aqui/ });
    expect(within(nota).getAllByRole("button")).toHaveLength(5);
    expect(pe(container)).toEqual(["Fazer outro relato", "Acompanhar o relato"]);
    expect(screen.getByRole("link", { name: "Acompanhar o relato" }).getAttribute("href")).toBe("/conduta/acompanhar");
  });
});

describe("acompanhar o relato no visual novo", () => {
  it("segue o padrão do Acompanhar: Protocolo e Código, Fazer um relato à esquerda e Consultar à direita", () => {
    const { container } = render(<AcompanharRelato />);

    expect(titulo()).toBe("Acompanhe o seu relato");
    expect(screen.getByLabelText("Protocolo")).toBeTruthy();
    expect(screen.getByLabelText("Código")).toBeTruthy();
    expect(pe(container)).toEqual(["Fazer um relato", "Consultar"]);
    expect(container.querySelector("[data-pe-do-passo] a")?.getAttribute("href")).toBe("/conduta");
    expect(container.innerHTML).not.toMatch(/rounded-xl|bg-primary|text-slate-/);
  });

  // Revisão do PR #2484: no computador compartilhado, o Sair tem que levar
  // junto os anexos de quem saiu, senão quem consulta depois vê o nome dos
  // arquivos e, ao complementar, sobe a prova da outra pessoa no próprio relato.
  const CASO = { protocolo: "CC-K7M4-Q2XT", situacao: "Em análise", mensagens: [] };

  function comOAcompanhamento() {
    const chamada = vi.fn(async (url: string) => {
      if (url.endsWith("/acompanhamento")) return json(200, CASO);
      if (url.endsWith("/acompanhamento/complemento")) return json(200, CASO);
      if (url.endsWith("/relatos/anexos")) return new Response(null, { status: 201 });
      return json(404, { detail: "Not Found" });
    });
    vi.stubGlobal("fetch", chamada);
    return chamada;
  }

  async function consultar(protocolo: string, codigo: string) {
    fireEvent.change(screen.getByLabelText("Protocolo"), { target: { value: protocolo } });
    fireEvent.change(screen.getByLabelText("Código"), { target: { value: codigo } });
    clicar("Consultar");
    await screen.findByText("Mensagens");
  }

  const anexar = (nome: string) =>
    fireEvent.change(document.getElementById("anexos")!, {
      target: { files: [new File(["x"], nome, { type: "image/png" })] },
    });

  it("o Sair leva os anexos de quem saiu: quem consulta depois não vê nem envia a prova dela", async () => {
    const chamada = comOAcompanhamento();
    render(<AcompanharRelato />);

    await consultar("CC-K7M4-Q2XT", "ABCD234567");
    anexar("prova-da-primeira.png");
    expect(screen.getByText("prova-da-primeira.png")).toBeTruthy();
    clicar("Sair");

    await consultar("CC-OUTR-AAAA", "OUTRO12345");
    expect(screen.queryByText("prova-da-primeira.png")).toBeNull();
    fireEvent.change(screen.getByLabelText("Responder ou complementar"), { target: { value: "Mais um detalhe." } });
    clicar("Enviar");
    await waitFor(() =>
      expect(chamada.mock.calls.some(([url]) => String(url).endsWith("/acompanhamento/complemento"))).toBe(true),
    );
    expect(chamada.mock.calls.some(([url]) => String(url).endsWith("/relatos/anexos"))).toBe(false);
  });

  it("o Sair leva também o aviso de anexo guardado de quem saiu", async () => {
    comOAcompanhamento();
    render(<AcompanharRelato />);

    await consultar("CC-K7M4-Q2XT", "ABCD234567");
    anexar("prova.png");
    fireEvent.change(screen.getByLabelText("Responder ou complementar"), { target: { value: "Segue a prova." } });
    clicar("Enviar");
    await screen.findByText("1 anexo guardado.");
    clicar("Sair");

    await consultar("CC-OUTR-AAAA", "OUTRO12345");
    expect(screen.queryByText("1 anexo guardado.")).toBeNull();
  });
});

describe("anexar prova pelo teclado no visual novo", () => {
  it("Anexar prova é um botão de verdade, que recebe foco e abre a escolha de arquivo", () => {
    // O mesmo `Anexos` serve o passo 4 e o complemento do acompanhamento.
    const { container } = render(<RelatoEmPassos />);
    clicar("Começar");
    fireEvent.click(screen.getByRole("checkbox"));
    clicar("Continuar");
    escolher("Identificação", /Anônimo/);
    clicar("Continuar");
    escolher(/envolve a Direção/, "Não");
    clicar("Continuar");

    const anexar = screen.getByRole("button", { name: /Anexar prova/ });
    expect(anexar.tagName).toBe("BUTTON");
    anexar.focus();
    expect(document.activeElement).toBe(anexar);
    const entrada = container.querySelector<HTMLInputElement>("input[type=file]")!;
    const abrir = vi.spyOn(entrada, "click").mockImplementation(() => {});
    fireEvent.click(anexar);
    expect(abrir).toHaveBeenCalledTimes(1);
  });
});
