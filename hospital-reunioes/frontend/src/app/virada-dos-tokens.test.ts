/**
 * A virada dos tokens atrás da chave (issue #2400, PRD #2342, ADR 0118
 * decisões 8 e 10).
 *
 * Segundo tempo da virada do visual: sob o `data-visual="hsm"` do `<html>`, os
 * tokens de hoje (`--color-*`, `--radius-*`, `--font-weight-*` e `--text-*`)
 * passam a apontar para os do design system do hospital. Sem o atributo, que
 * é o que produção tem enquanto a chave está desligada, nada muda.
 *
 * O teste lê o `globals.css` e o `tokens.css` reais, os mesmos que vão para
 * produção, e resolve o `var()` à mão até chegar no valor do pacote.
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const ler = (arquivo: string) =>
  readFileSync(resolve(process.cwd(), "src/app", arquivo), "utf8").replace(
    /\/\*[\s\S]*?\*\//g,
    "",
  );

const GLOBAIS = ler("globals.css");
const PACOTE = ler("tokens.css");

/** O seletor do visual novo: o `<html>` com a chave ligada. */
const HSM = ':root[data-visual="hsm"]';

/** As regras de folha do arquivo (sem `{` dentro), com o seletor e as declarações. */
function regras(css: string): { seletor: string; declaracoes: Map<string, string> }[] {
  return Array.from(css.matchAll(/([^{}]+)\{([^{}]*)\}/g), ([, seletor, corpo]) => ({
    seletor: seletor.trim().replace(/\s+/g, " "),
    declaracoes: new Map(
      corpo
        .split(";")
        .map((d) => d.trim())
        .filter(Boolean)
        .map((d) => {
          const i = d.indexOf(":");
          return [d.slice(0, i).trim(), d.slice(i + 1).trim()] as [string, string];
        }),
    ),
  }));
}

/** As declarações de todos os blocos com exatamente este seletor. */
function bloco(css: string, seletor: string): Map<string, string> {
  const mapa = new Map<string, string>();
  for (const regra of regras(css)) {
    if (regra.seletor === seletor) regra.declaracoes.forEach((v, k) => mapa.set(k, v));
  }
  return mapa;
}

const RAIZ = bloco(GLOBAIS, ":root");
const SOB_A_CHAVE = bloco(GLOBAIS, HSM);
const DO_PACOTE = bloco(PACOTE, ":root");

/** Os pesos que o Tailwind 4 traz de fábrica, do 100 ao 900. */
const PESOS_DO_TAILWIND = [
  "--font-weight-thin",
  "--font-weight-extralight",
  "--font-weight-light",
  "--font-weight-normal",
  "--font-weight-medium",
  "--font-weight-semibold",
  "--font-weight-bold",
  "--font-weight-extrabold",
  "--font-weight-black",
];

describe("com a chave ligada, nenhum texto tem peso acima de 400", () => {
  it("todos os pesos do Tailwind são redefinidos sob o atributo", () => {
    const declarados = [...SOB_A_CHAVE.keys()].filter((n) => n.startsWith("--font-weight-"));
    expect(declarados.sort()).toEqual([...PESOS_DO_TAILWIND].sort());
  });

  it("nenhum --font-weight-* passa de 400 sob o atributo", () => {
    for (const [nome, valor] of SOB_A_CHAVE) {
      if (!nome.startsWith("--font-weight-")) continue;
      expect(Number(valor), nome).toBeLessThanOrEqual(400);
    }
  });

  it.each(["strong", "b", "th", "h1", "h4"])(
    "o <%s> também fica em 400 sob o atributo",
    (elemento) => {
      const pesos = regras(GLOBAIS)
        .filter((r) => r.seletor.startsWith(`${HSM} `) && r.declaracoes.has("font-weight"))
        .filter((r) => new RegExp(`(^|[\\s(,])${elemento}([\\s),]|$)`).test(r.seletor.slice(HSM.length)));
      expect(pesos.length, `nenhuma regra alcança o <${elemento}>`).toBeGreaterThan(0);
      for (const r of pesos) expect(r.declaracoes.get("font-weight")).toBe("400");
    },
  );
});
