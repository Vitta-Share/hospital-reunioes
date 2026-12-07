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

/** Onde começa e onde acaba o miolo do primeiro `@theme { ... }`, pelas chaves casadas. */
function limitesDoTheme(css: string): { inicio: number; fim: number } {
  const abre = css.indexOf("{", css.indexOf("@theme"));
  let profundidade = 1;
  let i = abre + 1;
  for (; i < css.length && profundidade > 0; i++) {
    if (css[i] === "{") profundidade++;
    if (css[i] === "}") profundidade--;
  }
  return { inicio: abre + 1, fim: i - 1 };
}

/** O miolo do primeiro `@theme { ... }` do arquivo. */
function blocoDoTheme(css: string): string {
  const { inicio, fim } = limitesDoTheme(css);
  return css.slice(inicio, fim);
}

/**
 * O CSS sem o miolo do `@theme`, com as quebras de linha mantidas para o
 * achado apontar a linha certa do arquivo.
 */
function foraDoTheme(css: string): string {
  const { inicio, fim } = limitesDoTheme(css);
  return css.slice(0, inicio) + css.slice(inicio, fim).replace(/[^\n]/g, "") + css.slice(fim);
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
  it("o @theme declara o celular até 489 px e o computador a partir de 1040 px, o tablet em 768, o xl em 1280 e o 2xl em 1600", () => {
    const pontos = pontosDoTheme();
    expect(pontos.sm).toBe(490);
    expect(pontos.md).toBe(768);
    expect(pontos.lg).toBe(1040);
    expect(pontos.xl).toBe(1280);
    // O painel da conversa da Guia (issue #1957): a página guarda o lugar dele a partir daqui.
    expect(pontos["2xl"]).toBe(1600);
  });

  it("o espelho do código tem os mesmos pontos do @theme, nem um a mais nem a menos", () => {
    expect({ ...PONTOS_DE_QUEBRA }).toEqual(pontosDoTheme());
  });

  it("a consulta de mídia do código sai do mesmo ponto que a classe do Tailwind", () => {
    expect(aPartirDe("lg")).toBe("(min-width: 1040px)");
    expect(aPartirDe("xl")).toBe("(min-width: 1280px)");
    expect(abaixoDe("md")).toBe("(max-width: 767px)");
  });
});

/**
 * O que conta como largura de quebra escrita à mão: a variante arbitrária do
 * Tailwind (`min-[1000px]:`), a consulta de mídia com a largura no texto e a
 * tabela de pontos com o número ao lado do nome.
 */
const LARGURA_A_MAO = [
  /\b(?:min|max)-\[\d+(?:\.\d+)?(?:px|rem|em)\]:/,
  /\((?:min|max)-width:\s*\d+(?:\.\d+)?(?:px|rem|em)\)/,
  /\(width\s*[<>]=?\s*\d+(?:\.\d+)?(?:px|rem|em)\)/,
  /\b(?:sm|md|lg|xl|"2xl")\s*:\s*\d{3,4}\b/,
];

/**
 * O espelho do lugar único, o único arquivo isento. O `globals.css` entra na
 * varredura sem o miolo do `@theme`: o resto dele não escreve a largura.
 */
const ESPELHO = "lib/pontosDeQuebra.ts";
const LUGAR_UNICO = "app/globals.css";

/** Todo arquivo de código do `src/`, fora os testes, que dublam a consulta. */
function arquivosDoCodigo(pasta: string): string[] {
  return readdirSync(pasta).flatMap((nome) => {
    const caminho = join(pasta, nome);
    if (statSync(caminho).isDirectory()) return arquivosDoCodigo(caminho);
    if (!/\.(tsx?|css)$/.test(nome) || /\.test\.tsx?$/.test(nome)) return [];
    return [caminho];
  });
}

/** As linhas com largura de quebra escrita à mão, como `arquivo:linha: texto`. */
function largurasEscritasAMao(arquivos: { caminho: string; texto: string }[]): string[] {
  return arquivos.flatMap(({ caminho, texto }) =>
    texto
      .split("\n")
      .map((linha, i) => ({ linha, i }))
      .filter(({ linha }) => LARGURA_A_MAO.some((padrao) => padrao.test(linha)))
      .map(({ linha, i }) => `${caminho}:${i + 1}: ${linha.trim()}`),
  );
}

describe("nenhuma largura de quebra escrita à mão", () => {
  it("a varredura acha a variante arbitrária, a consulta escrita e a tabela de pontos", () => {
    const achados = largurasEscritasAMao([
      { caminho: "a.tsx", texto: 'className="grid min-[1000px]:grid-cols-2"' },
      { caminho: "b.ts", texto: 'const C = "(max-width: 767px)";' },
      { caminho: "c.ts", texto: "const T = { md: 768, lg: 1024 };" },
      { caminho: "d.tsx", texto: 'className="grid lg:grid-cols-2 max-h-[60vh]"' },
    ]);
    expect(achados.map((a) => a.split(":")[0])).toEqual(["a.tsx", "b.ts", "c.ts"]);
  });

  it("no globals.css, só o miolo do @theme fica de fora: a consulta escrita fora dele é achada", () => {
    const css = [
      "@theme {",
      "  --breakpoint-md: 768px;",
      "  --x: (max-width: 767px);",
      "}",
      "@media (prefers-reduced-motion: reduce) { a { b: c; } }",
      "@media (max-width: 767px) { a { b: c; } }",
    ].join("\n");
    expect(largurasEscritasAMao([{ caminho: "app/globals.css", texto: foraDoTheme(css) }])).toEqual([
      "app/globals.css:6: @media (max-width: 767px) { a { b: c; } }",
    ]);
  });

  it("fora do @theme e do espelho dele, nenhum arquivo do src escreve a largura de quebra", () => {
    const arquivos = arquivosDoCodigo(RAIZ)
      .map((caminho) => relative(RAIZ, caminho).replaceAll("\\", "/"))
      .filter((caminho) => caminho !== ESPELHO)
      .map((caminho) => {
        const texto = readFileSync(join(RAIZ, caminho), "utf8");
        return { caminho, texto: caminho === LUGAR_UNICO ? foraDoTheme(texto) : texto };
      });
    expect(arquivos.map((a) => a.caminho)).toContain(LUGAR_UNICO);
    expect(largurasEscritasAMao(arquivos)).toEqual([]);
  });
});
