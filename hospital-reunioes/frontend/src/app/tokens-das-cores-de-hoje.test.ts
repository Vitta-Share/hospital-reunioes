/**
 * Os tokens das cores de hoje (issue #2387, PRD #2342, ADR 0118 decisão 10).
 *
 * Primeiro tempo da virada do visual: cada cor escrita à mão que se repete
 * nas telas (três usos ou mais em 01/12/2026) ganha um token no `globals.css`
 * com o mesmo valor de hoje. Os lotes seguintes trocam o hex escrito pelo
 * token, e só depois os tokens passam a valer o design system do hospital sob
 * o `data-visual="hsm"`. Por isso a tabela abaixo é literal: é a lista que os
 * lotes seguintes usam, e o valor de cada token é o hex que a tela mostra hoje.
 *
 * O teste lê o `globals.css` real, o mesmo que vai para produção.
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const CSS = readFileSync(resolve(process.cwd(), "src/app/globals.css"), "utf8");

/** O miolo do primeiro bloco `<seletor> { ... }` do arquivo, pelas chaves casadas. */
function miolo(css: string, seletor: string): string {
  const inicio = css.indexOf(`${seletor} {`);
  if (inicio === -1) return "";
  const abre = css.indexOf("{", inicio);
  let profundidade = 1;
  let i = abre + 1;
  for (; i < css.length && profundidade > 0; i++) {
    if (css[i] === "{") profundidade++;
    if (css[i] === "}") profundidade--;
  }
  return css.slice(abre + 1, i - 1);
}

/** As propriedades `--nome: valor;` de um bloco, sem os comentários. */
function propriedades(bloco: string): Map<string, string> {
  const semComentario = bloco.replace(/\/\*[\s\S]*?\*\//g, "");
  const mapa = new Map<string, string>();
  for (const [, nome, valor] of semComentario.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
    mapa.set(nome, valor.trim());
  }
  return mapa;
}

const RAIZ = propriedades(miolo(CSS, ":root"));
const TEMA = propriedades(miolo(CSS, "@theme"));

/**
 * As cores escritas à mão que se repetem nas telas, com o token de cada uma.
 * As cinco últimas já tinham token antes desta fatia.
 */
const TOKENS_DAS_CORES_DE_HOJE: ReadonlyArray<readonly [string, string]> = [
  ["#282760", "--color-marca"],
  ["#1F1E4D", "--color-marca-escura"],
  ["#EAEAF0", "--color-marca-suave"],
  ["#EEEEF6", "--color-realce-suave"],
  ["#FEF3C7", "--color-aviso-fundo"],
  ["#92400E", "--color-aviso-texto"],
  ["#DCFCE7", "--color-sucesso-fundo"],
  ["#166534", "--color-sucesso-texto"],
  ["#FEE2E2", "--color-erro-fundo"],
  ["#991B1B", "--color-erro-texto"],
  ["#F1F5F9", "--color-neutro-fundo"],
  ["#475569", "--color-neutro-texto"],
  ["#94A3B8", "--color-neutro-traco"],
  ["#B3352B", "--color-critico"],
  ["#C084FC", "--color-repactuada"],
  ["#FFC067", "--color-accent"],
  ["#FC9D9D", "--color-error"],
  ["#88D7A4", "--color-secondary"],
  ["#7CC2F2", "--color-info"],
  ["#FFFFFF", "--color-surface"],
];

/** Os tokens que já existiam, com o valor que as telas usam hoje. */
const TOKENS_QUE_JA_EXISTIAM: ReadonlyArray<readonly [string, string]> = [
  ["--color-primary", "#2B2E7E"],
  ["--color-primary-light", "#3B6FB6"],
  ["--color-primary-dark", "#1A1C4E"],
  ["--color-secondary", "#88D7A4"],
  ["--color-accent", "#FFC067"],
  ["--color-bg", "#FFFFFF"],
  ["--color-surface", "#FFFFFF"],
  ["--color-text", "#1E293B"],
  ["--color-text-secondary", "#64748B"],
  ["--color-border", "#E2E8F0"],
  ["--color-success", "#88D7A4"],
  ["--color-warning", "#FFC067"],
  ["--color-error", "#FC9D9D"],
  ["--color-info", "#7CC2F2"],
];

describe("os tokens das cores de hoje", () => {
  it.each(TOKENS_DAS_CORES_DE_HOJE)(
    "a cor %s escrita à mão tem o token %s com o mesmo valor",
    (cor, token) => {
      expect(RAIZ.get(token)?.toUpperCase()).toBe(cor);
    },
  );

  it.each(TOKENS_DAS_CORES_DE_HOJE)(
    "a cor %s vira classe do Tailwind pelo token %s",
    (_cor, token) => {
      expect(TEMA.get(token)).toBe(`var(${token})`);
    },
  );

  it.each(TOKENS_QUE_JA_EXISTIAM)(
    "nenhuma tela muda: o token %s continua valendo %s",
    (token, cor) => {
      expect(RAIZ.get(token)?.toUpperCase()).toBe(cor);
    },
  );
});
