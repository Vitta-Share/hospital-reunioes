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
import { afterEach, describe, expect, it } from "vitest";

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

afterEach(() => {
  cleanup();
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

  it("mostra a escala de texto inteira do pacote", () => {
    render(<VitrineDosComponentes />);
    const escala = secao(/escala de texto/i);

    const textos = tokensDoPacote("--texto-");
    expect(textos).toContain("--texto-corpo");
    for (const texto of textos) {
      expect(within(escala).getByText(texto, { exact: true })).not.toBeNull();
    }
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
});
