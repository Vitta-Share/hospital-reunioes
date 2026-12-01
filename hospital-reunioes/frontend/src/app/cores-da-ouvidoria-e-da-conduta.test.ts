/**
 * Lote 1 da troca das cores escritas à mão por token (issue #2395, PRD #2342,
 * ADR 0118 decisão 10): a Ouvidoria e o Canal de Conduta.
 *
 * Primeiro tempo da virada do visual: toda cor escrita à mão nestes
 * diretórios vira token com o mesmo valor de hoje, para que a cor nova, quando
 * entrar, chegue a estas telas junto com o resto. O teste varre os arquivos de
 * verdade (fora os testes) e lê o `globals.css` real.
 */

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = resolve(process.cwd(), "src");

/** Os diretórios da Ouvidoria e da Conduta que este lote limpa. */
const DIRETORIOS = [
  "app/ouvidoria",
  "app/ouvidoria-setor",
  "app/conduta",
  "app/comite-de-conduta",
  "components/ouvidoria",
  "components/conduta",
  "lib/ouvidoria",
  "lib/conduta",
];

function arquivos(dir: string): string[] {
  return readdirSync(dir).flatMap((nome) => {
    const caminho = join(dir, nome);
    return statSync(caminho).isDirectory() ? arquivos(caminho) : [caminho];
  });
}

/**
 * Tira os comentários, trocando cada caractere por espaço para manter a
 * posição: comentário cita issue (`#1527`), e número de issue não é cor. O
 * `//` depois de dois-pontos fica, porque é endereço (`https://`).
 */
export function semComentarios(codigo: string): string {
  return codigo
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "))
    .replace(/(^|[^:])\/\/[^\n]*/g, (m, antes: string) => antes + " ".repeat(m.length - antes.length));
}

/** Os hex de cor (3, 4, 6 ou 8 dígitos) escritos num trecho de código. */
export function hexEscritos(codigo: string): string[] {
  return [...semComentarios(codigo).matchAll(/#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b/g)].map(
    (m) => m[0],
  );
}

const CSS = readFileSync(join(SRC, "app/globals.css"), "utf8");

/** As propriedades `--nome: valor;` do primeiro bloco `<seletor> { ... }`. */
function propriedades(seletor: string): Map<string, string> {
  const inicio = CSS.indexOf(`${seletor} {`);
  const fim = CSS.indexOf("}", inicio);
  const bloco = CSS.slice(inicio, fim).replace(/\/\*[\s\S]*?\*\//g, "");
  const mapa = new Map<string, string>();
  for (const [, nome, valor] of bloco.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) mapa.set(nome, valor.trim());
  return mapa;
}

/**
 * As cores de uso único destes módulos, com o token próprio de cada uma: as
 * três da gravidade do caso que não se repetiam no app (a Crítica já tinha o
 * `--color-critico`).
 */
const TOKENS_DE_USO_UNICO: ReadonlyArray<readonly [string, string]> = [
  ["#C78A1A", "--color-gravidade-alta"],
  ["#1E4394", "--color-gravidade-media"],
  ["#9BA1AB", "--color-gravidade-baixa"],
];

describe("o detector de hex escrito", () => {
  it("acha a cor numa classe do Tailwind e ignora o número de issue no comentário", () => {
    const codigo = [
      "// cor da Demanda #1527",
      "/* issue #710 */",
      'const a = "bg-[#282760] text-white";',
      'const b = "https://exemplo.org/x";',
    ].join("\n");
    expect(hexEscritos(codigo)).toEqual(["#282760"]);
  });
});

describe("as cores da Ouvidoria e da Conduta", () => {
  it("nenhum arquivo desses diretórios, fora os testes, tem hex escrito à mão", () => {
    const achados = DIRETORIOS.flatMap((dir) =>
      arquivos(join(SRC, dir))
        // O código e o estilo; o `.json` daqui é contrato com o backend e cita issue em texto.
        .filter((caminho) => /\.(tsx?|css)$/.test(caminho) && !/\.test\.tsx?$/.test(caminho))
        .flatMap((caminho) =>
          hexEscritos(readFileSync(caminho, "utf8")).map(
            (hex) => `${relative(SRC, caminho).replace(/\\/g, "/")}: ${hex}`,
          ),
        ),
    );
    expect(achados).toEqual([]);
  });

  it.each(TOKENS_DE_USO_UNICO)("a cor de uso único %s tem o token %s com o mesmo valor", (cor, token) => {
    expect(propriedades(":root").get(token)?.toUpperCase()).toBe(cor);
    expect(propriedades("@theme").get(token)).toBe(`var(${token})`);
  });
});
