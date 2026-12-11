/**
 * @vitest-environment jsdom
 */

/**
 * O que a vitrine dos componentes mostra (issue #2384, PRD #2342, ADR 0118).
 *
 * A paleta por papel, a escala de texto e as alturas, sempre sob
 * `data-visual="hsm"`. A fonte de verdade é o `tokens.css` do pacote do
 * diretor: o teste lê o arquivo e confere que cada cor de papel, cada tamanho
 * de texto e cada altura que ele declara aparece na sua seção. Token novo no
 * pacote sem lugar na vitrine fica vermelho aqui.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import VitrineDosComponentes from "./page";

const tokensCss = readFileSync(resolve(process.cwd(), "src/app/tokens.css"), "utf8")
  .replace(/\/\*[\s\S]*?\*\//g, "");

/** Os tokens declarados no `tokens.css` cujo nome começa pelo prefixo. */
function tokensDoPacote(prefixo: string): string[] {
  const nomes = Array.from(tokensCss.matchAll(/(--[\w-]+)\s*:/g), (m) => m[1]);
  return nomes.filter((nome) => nome.startsWith(prefixo));
}

function secao(nome: RegExp): HTMLElement {
  return screen.getByRole("region", { name: nome });
}

/** A amostra desenhada ao lado do nome do token, no mesmo item da lista. */
function amostraDo(secaoDaVitrine: HTMLElement, token: string): HTMLElement {
  const item = within(secaoDaVitrine).getByText(token, { exact: true }).closest("li") as HTMLElement;
  return item.querySelector('[aria-hidden="true"]') as HTMLElement;
}

// A vitrine só existe com a chave do visual novo ligada (ADR 0118); a guarda
// da chave desligada fica no guarda.test.tsx.
beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

describe("a vitrine dos componentes", () => {
  it("fica inteira sob o visual do hospital", () => {
    render(<VitrineDosComponentes />);

    const titulo = screen.getByRole("heading", { level: 1 });
    expect(titulo.closest('[data-visual="hsm"]')).not.toBeNull();
  });

  it("mostra a paleta agrupada por papel, com todas as cores de papel do pacote", () => {
    render(<VitrineDosComponentes />);
    const paleta = secao(/paleta por papel/i);

    for (const papel of [/^fundo$/i, /^texto$/i, /^borda$/i, /^ação$/i, /^estados$/i, /^gravidade$/i]) {
      expect(within(paleta).getByRole("heading", { name: papel })).not.toBeNull();
    }
    const cores = tokensDoPacote("--cor-");
    expect(cores.length).toBeGreaterThan(100);
    for (const cor of cores) {
      expect(within(paleta).getByText(cor, { exact: true })).not.toBeNull();
    }
  });

  it("deixa a ação no grupo Ação, não em outro papel", () => {
    render(<VitrineDosComponentes />);
    const grupo = screen.getByRole("group", { name: /^ação$/i });

    expect(within(grupo).getByText("--cor-acao", { exact: true })).not.toBeNull();
    expect(within(grupo).queryByText("--cor-superficie", { exact: true })).toBeNull();
  });

  it("dá nome a cada grupo da paleta, inclusive o de várias palavras", () => {
    render(<VitrineDosComponentes />);

    for (const papel of [/^prazo em dia$/i, /^superfície de marca$/i, /^sobre o azul-escuro$/i]) {
      expect(screen.getByRole("group", { name: papel })).not.toBeNull();
    }
  });

  it("pinta a amostra de cada cor com o próprio token", () => {
    render(<VitrineDosComponentes />);
    const paleta = secao(/paleta por papel/i);

    for (const cor of ["--cor-acao", "--cor-acao-hover", "--cor-superficie", "--cor-gravidade-5-fundo"]) {
      expect(amostraDo(paleta, cor).style.background).toBe(`var(${cor})`);
    }
  });

  it("escreve cada exemplo de texto com o próprio token", () => {
    render(<VitrineDosComponentes />);
    const escala = secao(/escala de texto/i);

    for (const texto of tokensDoPacote("--texto-")) {
      const item = within(escala).getByText(texto, { exact: true }).closest("li") as HTMLElement;
      const exemplo = item.querySelector("span") as HTMLElement;
      expect(exemplo.getAttribute("style")).toContain(`font: var(${texto})`);
    }
  });

  it("desenha cada altura com o próprio token", () => {
    render(<VitrineDosComponentes />);
    const alturas = secao(/alturas/i);

    for (const altura of ["--altura-selo", "--altura-botao", "--altura-campo"]) {
      expect(amostraDo(alturas, altura).style.height).toBe(`var(${altura})`);
    }
  });

  it("mostra a escala de texto inteira do pacote", () => {
    render(<VitrineDosComponentes />);
    const escala = secao(/escala de texto/i);

    const textos = tokensDoPacote("--texto-");
    expect(textos).toContain("--texto-corpo");
    for (const texto of textos) {
      expect(within(escala).getByText(texto, { exact: true })).not.toBeNull();
    }
  });

  it("mostra o selo nos seis níveis do prazo, a etiqueta e as cinco letras de gravidade", () => {
    render(<VitrineDosComponentes />);
    const selos = secao(/selo, etiqueta e gravidade/i);

    const niveis = Array.from(selos.querySelectorAll("[data-nivel]"), (el) => el.getAttribute("data-nivel"));
    expect(niveis).toEqual(["5", "4", "3", "2", "1", "0", "3"]);
    expect(within(selos).getByText("Aguardando assinatura do gestor").closest("[title]")).not.toBeNull();
    expect(selos.querySelectorAll("[data-tom]").length).toBeGreaterThan(0);
    for (const letra of ["A", "B", "C", "D", "E"]) {
      expect(within(selos).getByRole("img", { name: `Gravidade ${letra}` })).not.toBeNull();
    }
  });

  it("mostra o botão nas quatro variantes, cada uma nos seis estados (issue #2391)", () => {
    render(<VitrineDosComponentes />);
    const botao = secao(/^botão$/i);

    for (const variante of [/^cheio$/i, /^contorno$/i, /^texto$/i, /^destrutivo$/i]) {
      const grupo = within(botao).getByRole("group", { name: variante });
      expect(within(grupo).getAllByRole("button")).toHaveLength(6);
      for (const estado of ["Padrão", "Ponteiro em cima", "Foco", "Pressionado", "Desabilitado", "Carregando"]) {
        expect(within(grupo).getByText(estado, { exact: true })).not.toBeNull();
      }
      const botoes = within(grupo).getAllByRole("button");
      expect(botoes.filter((b) => b.getAttribute("aria-disabled") === "true")).toHaveLength(1);
      expect(botoes.filter((b) => b.getAttribute("aria-busy") === "true")).toHaveLength(1);
    }
  });

  it("mostra as três alturas do botão (issue #2391)", () => {
    render(<VitrineDosComponentes />);
    const grupo = within(secao(/^botão$/i)).getByRole("group", { name: /^tamanhos$/i });

    const alturas = within(grupo)
      .getAllByRole("button")
      .map((b) => b.className.split(/\s+/).find((c) => c.startsWith("h-[")));
    expect(alturas).toEqual([
      "h-[var(--altura-botao-linha)]",
      "h-[var(--altura-botao)]",
      "h-[var(--altura-botao-celular)]",
    ]);
  });

  it("mostra o campo nos cinco estados, com o ponteiro em cima e o foco (issue #2391)", () => {
    render(<VitrineDosComponentes />);
    const campo = secao(/^campo$/i);

    const campos = within(campo).getAllByRole("textbox") as HTMLInputElement[];
    expect(campos).toHaveLength(7);
    expect(campos.filter((c) => c.getAttribute("aria-invalid") === "true")).toHaveLength(1);
    expect(campos.filter((c) => c.getAttribute("aria-disabled") === "true")).toHaveLength(1);
    expect(campos.filter((c) => c.readOnly && !c.hasAttribute("aria-disabled"))).toHaveLength(1);
    expect(campo.querySelectorAll('svg[data-visto="true"]')).toHaveLength(1);
    expect(campos.filter((c) => c.className.split(/\s+/).includes("outline-2"))).toHaveLength(1);
  });

  it("mostra todas as alturas do pacote", () => {
    render(<VitrineDosComponentes />);
    const alturas = secao(/alturas/i);

    const doPacote = tokensDoPacote("--altura-").filter(
      (nome) => !nome.startsWith("--altura-linha-texto") && !nome.startsWith("--altura-linha-titulo"),
    );
    expect(doPacote).toContain("--altura-selo");
    for (const altura of doPacote) {
      expect(within(alturas).getByText(altura, { exact: true })).not.toBeNull();
    }
  });

  it("tem a seção da tabela, com a coluna de elementos centralizada junto do cabeçalho", () => {
    render(<VitrineDosComponentes />);
    const secaoDaTabela = secao(/^tabela$/i);

    const tabela = within(secaoDaTabela).getByRole("table");
    const cabecalhos = within(tabela).getAllByRole("columnheader");
    expect(cabecalhos.length).toBeGreaterThanOrEqual(3);
    expect(cabecalhos.some((th) => th.style.textAlign === "center")).toBe(true);
  });

  it("mostra o aviso nos cinco estados, as abas em linha e encaixadas e o avatar com o grupo", () => {
    render(<VitrineDosComponentes />);
    const vitrine = secao(/aviso, abas e avatar/i);

    const estados = Array.from(vitrine.querySelectorAll("[data-estado]"), (el) => el.getAttribute("data-estado"));
    expect(estados).toEqual(["critico", "alerta", "atencao", "sucesso", "informacao"]);
    expect(within(vitrine).getAllByRole("tablist")).toHaveLength(2);
    expect(within(vitrine).getByRole("tab", { name: /do setor/i })).not.toBeNull();
    expect(within(vitrine).getByRole("tab", { name: /semana/i })).not.toBeNull();
    expect(within(vitrine).getByRole("img", { name: "Mais 2 pessoas" })).not.toBeNull();
  });

  it("tem a seção do kit das telas, com o exemplo de cada componente (issue #2464)", () => {
    render(<VitrineDosComponentes />);
    const kit = secao(/^kit das telas$/i);

    for (const nome of ["FiltroEmPilula", "Busca", "MenuDeMaisOpcoes", "FolhaLateral", "Abas de link"]) {
      expect(within(kit).getByRole("group", { name: nome })).not.toBeNull();
    }
  });
});
