/**
 * Nenhuma cor escrita à mão no resto do app (issue #2397, PRD #2342, ADR 0118).
 *
 * Lote 3 da troca em massa: todo o `frontend/src` fora dos diretórios dos
 * lotes 1 (Ouvidoria e Conduta, #2395) e 2 (Contas médicas e NSP, #2396) deixa
 * de escrever cor em `#hex` e passa a usar os tokens do `globals.css`, com o
 * mesmo valor de hoje. Assim, quando os tokens virarem, a cor nova entra no app
 * inteiro de uma vez.
 *
 * O teste lê o código de verdade pelo compilador do TypeScript e olha o mesmo
 * que a trava do lint vai olhar (#2399): string, template literal e texto de
 * JSX. Comentário fica de fora, porque `#2342` num comentário é issue, não cor.
 * Os arquivos `.css` são onde os tokens moram e também ficam de fora.
 */

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const SRC = resolve(process.cwd(), "src");

/** Os diretórios dos lotes 1 e 2, que têm issue própria. */
const DOS_OUTROS_LOTES = [
  "app/ouvidoria",
  "app/ouvidoria-setor",
  "app/conduta",
  "app/comite-de-conduta",
  "components/ouvidoria",
  "components/conduta",
  "lib/ouvidoria",
  "lib/conduta",
  "app/contas-medicas",
  "components/contas-medicas",
  "lib/contas-medicas",
  "app/seguranca-do-paciente",
  "app/notificar",
  "components/seguranca-do-paciente",
  "lib/seguranca-do-paciente",
];

/**
 * O SVG do fluxograma de POP vira arquivo baixado e imagem no PDF, longe do
 * CSS do app: a cor dele precisa estar escrita no próprio SVG.
 */
const FLUXOGRAMA_DE_POP = "lib/pops/fluxograma/svg.ts";

/** Cor em `#hex` de 3, 4, 6 ou 8 dígitos, sem letra ou dígito colado depois. */
const COR = /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![0-9a-zA-Z_-])/g;

function ehTeste(caminho: string): boolean {
  return /\.test\.tsx?$/.test(caminho) || caminho.split("/").includes("__tests__");
}

function foraDoLote3(caminho: string): boolean {
  return (
    caminho === FLUXOGRAMA_DE_POP ||
    DOS_OUTROS_LOTES.some((d) => caminho === d || caminho.startsWith(`${d}/`))
  );
}

function arquivosDoLote3(dir = SRC): string[] {
  const achados: string[] = [];
  for (const nome of readdirSync(dir)) {
    const cheio = join(dir, nome);
    if (statSync(cheio).isDirectory()) {
      achados.push(...arquivosDoLote3(cheio));
      continue;
    }
    if (!/\.tsx?$/.test(nome)) continue;
    const caminho = relative(SRC, cheio).split(sep).join("/");
    if (ehTeste(caminho) || foraDoLote3(caminho)) continue;
    achados.push(caminho);
  }
  return achados;
}

/** Os textos que vão para a tela ou para o estilo: string, template e JSX. */
function textosDoCodigo(caminho: string, codigo: string): Array<[number, string]> {
  const fonte = ts.createSourceFile(
    caminho,
    codigo,
    ts.ScriptTarget.Latest,
    true,
    caminho.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const textos: Array<[number, string]> = [];
  const visitar = (no: ts.Node) => {
    if (
      ts.isStringLiteral(no) ||
      ts.isNoSubstitutionTemplateLiteral(no) ||
      ts.isTemplateHead(no) ||
      ts.isTemplateMiddle(no) ||
      ts.isTemplateTail(no) ||
      ts.isJsxText(no)
    ) {
      textos.push([no.getStart(fonte), no.getText(fonte)]);
    }
    ts.forEachChild(no, visitar);
  };
  visitar(fonte);
  return textos.map(([pos, texto]) => [fonte.getLineAndCharacterOfPosition(pos).line + 1, texto]);
}

/** `arquivo:linha cor` de cada hex escrito à mão no código do lote 3. */
function coresEscritasAMao(arquivos = arquivosDoLote3()): string[] {
  const achados: string[] = [];
  for (const caminho of arquivos) {
    const codigo = readFileSync(join(SRC, caminho), "utf8");
    for (const [linha, texto] of textosDoCodigo(caminho, codigo)) {
      for (const [cor] of texto.matchAll(COR)) achados.push(`${caminho}:${linha} ${cor}`);
    }
  }
  return achados;
}

describe("nenhuma cor escrita à mão no resto do app", () => {
  it("o lote 3 olha arquivo de verdade, fora dos lotes 1 e 2 e dos testes", () => {
    const arquivos = arquivosDoLote3();
    expect(arquivos).toContain("constants/pendencias.ts");
    expect(arquivos).toContain("app/layout.tsx");
    expect(arquivos).not.toContain(FLUXOGRAMA_DE_POP);
    expect(arquivos.some((c) => c.startsWith("components/ouvidoria/"))).toBe(false);
    expect(arquivos.some((c) => c.startsWith("app/notificar/"))).toBe(false);
    expect(arquivos.some(ehTeste)).toBe(false);
  });

  it("acha cor em string, em template literal e em texto de JSX, e não em comentário", () => {
    const achados = textosDoCodigo(
      "x.tsx",
      [
        '// issue #2342, cor #282760 no comentário',
        'const a = "#282760";',
        "const b = `bg-[#EAEAF0] ${a} text-[#fff]`;",
        "const c = <p>#991B1B</p>;",
        'const d = "veja a issue #2342-a";',
      ].join("\n"),
    ).flatMap(([linha, texto]) => [...texto.matchAll(COR)].map(([cor]) => `${linha} ${cor}`));
    expect(achados).toEqual(["2 #282760", "3 #EAEAF0", "3 #fff", "4 #991B1B"]);
  });

  it("nenhum hex escrito à mão no frontend/src fora dos lotes 1 e 2", () => {
    expect(coresEscritasAMao()).toEqual([]);
  });
});

const CSS = readFileSync(join(SRC, "app/globals.css"), "utf8");

/** O valor de `--nome` no primeiro bloco `:root` do `globals.css`, sem comentário. */
function valorNaRaiz(token: string): string | undefined {
  const raiz = CSS.slice(CSS.indexOf(":root {"), CSS.indexOf("}", CSS.indexOf(":root {")));
  const semComentario = raiz.replace(/\/\*[\s\S]*?\*\//g, "");
  const achado = semComentario.match(new RegExp(`${token}\\s*:\\s*([^;]+);`));
  return achado?.[1].trim().toUpperCase();
}

/** O valor de `--nome` no `@theme`, o que vira classe do Tailwind. */
function valorNoTema(token: string): string | undefined {
  const inicio = CSS.indexOf("@theme {");
  const tema = CSS.slice(inicio, CSS.indexOf("}", inicio));
  return tema.match(new RegExp(`${token}\\s*:\\s*([^;]+);`))?.[1].trim();
}

/**
 * As cores de uso único do lote 3, cada uma com token próprio e o mesmo valor
 * de hoje: os tons de texto e de degradê de cada situação da Pendência, o roxo
 * da Repactuada nos gráficos do Painel e o fundo da decisão no fluxograma do
 * Manual.
 */
const TOKENS_DO_LOTE_3: ReadonlyArray<readonly [string, string]> = [
  ["#D99B4B", "--color-pendente-texto"],
  ["#FFAB40", "--color-pendente-degrade"],
  ["#4A90E2", "--color-em-progresso-texto"],
  ["#64B5F6", "--color-em-progresso-degrade"],
  ["#388E3C", "--color-concluido-texto"],
  ["#66BB6A", "--color-concluido-degrade"],
  ["#D32F2F", "--color-atrasado-texto"],
  ["#FF8A80", "--color-atrasado-degrade"],
  ["#A855F7", "--color-repactuada-degrade"],
  ["#C4B5FD", "--color-repactuada-grafico"],
  ["#FFF7EA", "--color-decisao-fundo"],
];

describe("os tokens das cores de uso único do lote 3", () => {
  it.each(TOKENS_DO_LOTE_3)("a cor %s tem o token %s com o mesmo valor", (cor, token) => {
    expect(valorNaRaiz(token)).toBe(cor);
  });

  it.each(TOKENS_DO_LOTE_3)("a cor %s vira classe do Tailwind pelo token %s", (_cor, token) => {
    expect(valorNoTema(token)).toBe(`var(${token})`);
  });
});

describe("a cor da barra do navegador sai do token", () => {
  // O `themeColor` vai para a `<meta name="theme-color">` e o manifesto é um
  // JSON estático: nenhum dos dois lê variável CSS. O valor mora num JSON de
  // tokens, que o `layout.tsx` importa e que tem que bater com o `globals.css`.
  const foraDoCss = JSON.parse(readFileSync(join(SRC, "app/tokens-fora-do-css.json"), "utf8"));
  const manifesto = JSON.parse(
    readFileSync(resolve(process.cwd(), "public/manifest.webmanifest"), "utf8"),
  );

  it("cada token fora do CSS tem o mesmo valor do globals.css", () => {
    const tokens = Object.keys(foraDoCss);
    expect(tokens).toContain("--color-marca");
    for (const token of tokens) expect(foraDoCss[token]).toBe(valorNaRaiz(token));
  });

  it("o layout e o manifesto usam o token da marca", async () => {
    const { viewport } = await import("./layout");
    expect(viewport.themeColor).toBe(foraDoCss["--color-marca"]);
    expect(manifesto.theme_color).toBe(foraDoCss["--color-marca"]);
  });
});
