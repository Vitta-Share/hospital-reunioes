/**
 * Os tokens do design system do hospital no front (issue #2384, PRD #2342,
 * ADR 0118, decisão 1).
 *
 * O `tokens.css` do pacote do diretor entra com os nomes dele, ao lado dos
 * tokens de hoje e sem substituí-los. Duas promessas, e o teste confere as
 * duas lendo os arquivos como o navegador os recebe:
 *
 * * os valores do pacote existem no CSS que o app carrega (o `globals.css`
 *   importa o arquivo), com os valores que o diretor fechou;
 * * nenhuma tela de hoje muda: o arquivo só declara variáveis no `:root`, sem
 *   seletor de elemento e sem nenhum nome que o `globals.css` já use. Variável
 *   que ninguém lê não pinta nada.
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

const ler = (arquivo: string) =>
  readFileSync(resolve(process.cwd(), "src/app", arquivo), "utf8");

const semComentarios = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "");

/** As regras do arquivo: o seletor e as declarações de cada bloco `{}`. */
function regras(css: string): { seletor: string; declaracoes: [string, string][] }[] {
  const blocos = semComentarios(css).matchAll(/([^{}]+)\{([^{}]*)\}/g);
  return Array.from(blocos, ([, seletor, corpo]) => ({
    seletor: seletor.trim(),
    declaracoes: corpo
      .split(";")
      .map((d) => d.trim())
      .filter(Boolean)
      .map((d) => {
        const i = d.indexOf(":");
        return [d.slice(0, i).trim(), d.slice(i + 1).trim()] as [string, string];
      }),
  }));
}

function variaveisDeclaradas(css: string): Set<string> {
  return new Set(
    Array.from(semComentarios(css).matchAll(/(--[\w-]+)\s*:/g), (m) => m[1]),
  );
}

const tokens = ler("tokens.css");
const globais = ler("globals.css");

describe("os tokens do design system no front", () => {
  it("o CSS global do app carrega o arquivo de tokens", () => {
    expect(semComentarios(globais)).toMatch(/@import\s+["']\.\/tokens\.css["']/);
  });

  it.each([
    ["--marinho-900", "#252158"],
    ["--azul-600", "#1E4694"],
    ["--cor-acao", "var(--azul-600)"],
    ["--cor-texto-titulo", "var(--marinho-900)"],
    ["--cor-critico-solido", "var(--vermelho-500)"],
    ["--raio", "12px"],
    ["--altura-selo", "32px"],
    ["--altura-botao", "40px"],
    ["--texto-corpo", "15px/24px var(--fonte)"],
  ])("o token %s vale %s, como no pacote do diretor", (nome, valor) => {
    const declaracoes = new Map(regras(tokens).flatMap((r) => r.declaracoes));
    expect(declaracoes.get(nome)).toBe(valor);
  });

  it("o arquivo só declara variáveis no :root, sem pintar elemento nenhum", () => {
    const todas = regras(tokens);
    expect(todas.map((r) => r.seletor)).toEqual([":root"]);
    const naoVariaveis = todas[0].declaracoes.filter(([nome]) => !nome.startsWith("--"));
    expect(naoVariaveis).toEqual([]);
  });

  it("nenhum token do pacote troca o valor de um token de hoje", () => {
    const deHoje = variaveisDeclaradas(globais);
    const repetidos = [...variaveisDeclaradas(tokens)].filter((nome) => deHoje.has(nome));
    // Controle: o conjunto de hoje não está vazio, senão o teste passaria à toa.
    expect(deHoje.has("--color-primary")).toBe(true);
    expect(repetidos).toEqual([]);
  });
});
