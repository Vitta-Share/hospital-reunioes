/**
 * Os pontos de quebra do design system (ADR 0118, decisão 6; issue #2386).
 *
 * Celular até 489 px, tablet até 1039 px, computador a partir de 1040 px. O
 * `@theme` do `globals.css` é o lugar único: o Tailwind lê dali, e o código
 * que precisa do ponto em JavaScript (`matchMedia`, conta de largura) lê o
 * espelho `PONTOS_DE_QUEBRA`, que este teste trava contra o `@theme`.
 */

import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";

import { PONTOS_DE_QUEBRA, aPartirDe, abaixoDe } from "@/lib/pontosDeQuebra";

const RAIZ = resolve(process.cwd(), "src");
const CSS = readFileSync(join(RAIZ, "app/globals.css"), "utf8");

/** O miolo do primeiro `@theme { ... }` do arquivo, pelas chaves casadas. */
function blocoDoTheme(css: string): string {
  const inicio = css.indexOf("@theme");
  const abre = css.indexOf("{", inicio);
  let profundidade = 1;
  let i = abre + 1;
  for (; i < css.length && profundidade > 0; i++) {
    if (css[i] === "{") profundidade++;
    if (css[i] === "}") profundidade--;
  }
  return css.slice(abre + 1, i - 1);
}

/** Os `--breakpoint-*` do `@theme`, em pixels. */
function pontosDoTheme(): Record<string, number> {
  const pontos: Record<string, number> = {};
  for (const [, nome, px] of blocoDoTheme(CSS).matchAll(/--breakpoint-([\w-]+):\s*(\d+)px\s*;/g)) {
    pontos[nome] = Number(px);
  }
  return pontos;
}

describe("pontos de quebra do design system", () => {
  it("o @theme declara o celular até 489 px e o computador a partir de 1040 px, e o tablet segue em 768", () => {
    const pontos = pontosDoTheme();
    expect(pontos.sm).toBe(490);
    expect(pontos.md).toBe(768);
    expect(pontos.lg).toBe(1040);
  });

  it("o espelho do código tem os mesmos pontos do @theme, nem um a mais nem a menos", () => {
    expect({ ...PONTOS_DE_QUEBRA }).toEqual(pontosDoTheme());
  });
});
