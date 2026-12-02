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

import { SELETOR_DO_TEXTO_CURTO } from "@/lib/caixa-alta";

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
    // O `@import` solto antes do primeiro bloco não faz parte do seletor.
    seletor: seletor.split(";").pop()!.trim().replace(/\s+/g, " "),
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

  // O `<text>` e o `<tspan>` do SVG (Fluxograma do Manual e do POP) trazem o
  // peso em atributo de apresentação, que perde para qualquer regra de CSS.
  it.each(["strong", "b", "th", "h1", "h4", "text", "tspan"])(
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

/**
 * O valor final de um token com a chave ligada: segue o `var()` primeiro pelo
 * bloco do atributo, depois pelo `:root` do `globals.css` e pelo do pacote.
 */
function comAChaveLigada(token: string, visitados = new Set<string>()): string {
  if (visitados.has(token)) throw new Error(`ciclo em ${token}`);
  visitados.add(token);
  const valor = SOB_A_CHAVE.get(token) ?? RAIZ.get(token) ?? DO_PACOTE.get(token);
  if (valor === undefined) throw new Error(`${token} não existe`);
  const ref = valor.match(/^var\((--[\w-]+)\)$/);
  if (ref) return comAChaveLigada(ref[1], visitados);
  return valor.startsWith("#") ? valor.toUpperCase() : valor;
}

describe("com a chave ligada, as cores são as do design system", () => {
  it.each([
    ["--color-marca", "#252158"],
    ["--color-primary", "#252158"],
    ["--color-primary-light", "#1E4694"],
  ])("a cor de marca %s vale %s", (token, cor) => {
    expect(comAChaveLigada(token)).toBe(cor);
  });

  it("sem mistura de paletas: toda cor de hoje é redefinida sob o atributo", () => {
    const deHoje = [...RAIZ.keys()].filter((n) => n.startsWith("--color-"));
    // Controle: o :root de hoje tem as cores, senão o teste passaria à toa.
    expect(deHoje).toContain("--color-marca");
    expect(deHoje.filter((n) => !SOB_A_CHAVE.has(n))).toEqual([]);
  });

  it("toda cor sob o atributo aponta para um token do pacote", () => {
    const cores = [...SOB_A_CHAVE.keys()].filter((n) => n.startsWith("--color-"));
    expect(cores.length).toBeGreaterThan(0);
    for (const nome of cores) {
      const valor = SOB_A_CHAVE.get(nome)!;
      // A sombra não tem token de cor no pacote: usa o tom da `--sombra-elevada`.
      if (nome.startsWith("--color-shadow")) {
        expect(valor, nome).toMatch(/^rgba\(21, 26, 41, 0\.\d+\)$/);
        continue;
      }
      const alvo = valor.match(/^var\((--[\w-]+)\)$/)?.[1];
      expect(alvo && DO_PACOTE.has(alvo), `${nome}: ${valor} não é token do pacote`).toBe(true);
    }
  });

  it("a cor da barra do navegador com a chave ligada bate com o CSS do pacote", () => {
    // A `<meta name="theme-color">` não lê variável CSS: o layout lê o JSON.
    const foraDoCss = JSON.parse(ler("tokens-do-pacote-fora-do-css.json")) as Record<string, string>;
    expect(Object.keys(foraDoCss)).toContain("--cor-superficie-marca");
    for (const [token, cor] of Object.entries(foraDoCss)) {
      expect(cor, token).toBe(comAChaveLigada(token));
    }
    expect(foraDoCss["--cor-superficie-marca"]).toBe(comAChaveLigada("--color-marca"));
  });

  it("com a chave desligada, as cores de marca continuam as de hoje", () => {
    expect(RAIZ.get("--color-marca")?.toUpperCase()).toBe("#282760");
    expect(RAIZ.get("--color-primary")?.toUpperCase()).toBe("#2B2E7E");
    expect(RAIZ.get("--color-primary-light")?.toUpperCase()).toBe("#3B6FB6");
  });
});

const TEMA = bloco(GLOBAIS, "@theme");

describe("com a chave ligada, o raio segue a altura", () => {
  // PLATAFORMA.md 2.2: 12 px a partir de 32 px de altura, 8 px abaixo disso
  // e 4 px abaixo de 24 px. As classes menores do Tailwind (xs e sm) vão nos
  // elementos baixos; do md para cima, botão, campo, cartão e modal.
  it.each([
    ["--radius-xs", "4px"],
    ["--radius-sm", "8px"],
    ["--radius-md", "12px"],
    ["--radius-lg", "12px"],
    ["--radius-xl", "12px"],
    ["--radius-2xl", "12px"],
    ["--radius-3xl", "12px"],
    ["--radius-pilula", "8px"],
    ["--radius-pilula-baixa", "4px"],
  ])("o %s vale %s", (token, raio) => {
    expect(SOB_A_CHAVE.has(token), `${token} não é redefinido sob o atributo`).toBe(true);
    expect(comAChaveLigada(token)).toBe(raio);
  });

  it("todo raio do tema de hoje é redefinido sob o atributo", () => {
    const deHoje = [...TEMA.keys()].filter((n) => n.startsWith("--radius-"));
    expect(deHoje).toContain("--radius-lg");
    expect(deHoje.filter((n) => !SOB_A_CHAVE.has(n))).toEqual([]);
  });

  it("com a chave desligada, o raio de hoje continua", () => {
    expect(TEMA.get("--radius-lg")).toBe("4px");
    expect(TEMA.get("--radius-3xl")).toBe("12px");
    expect(TEMA.get("--radius-pilula")).toBe("9999px");
    expect(TEMA.get("--radius-pilula-baixa")).toBe("9999px");
  });
});

describe("com a chave desligada, as telas ficam idênticas às de hoje", () => {
  // Detector: todo trecho do CSS que lê o pacote ou redefine peso, raio,
  // escala de texto ou entreletra mora sob o atributo. Fora dele, o pacote
  // pintaria a tela de produção, com a chave desligada.
  const doVisualNovo = (decl: [string, string]) =>
    /var\(--(cor|raio|entreletra|marinho|azul|cinza)-/.test(decl[1]) ||
    /^--(font-weight|radius|text)-/.test(decl[0]) ||
    decl[0] === "font-weight";

  it("nada do visual novo vale fora do data-visual=\"hsm\"", () => {
    // O `@theme` guarda o raio de hoje e o `@font-face` declara o peso do
    // arquivo da fonte: nenhum dos dois pinta elemento.
    const vazados = regras(GLOBAIS)
      .filter((r) => !["@theme", "@font-face"].includes(r.seletor) && !r.seletor.startsWith(HSM))
      .flatMap((r) =>
        [...r.declaracoes].filter(doVisualNovo).map(([n, v]) => `${r.seletor} { ${n}: ${v} }`),
      );
    expect(vazados).toEqual([]);
  });

  it("o detector enxerga o bloco do atributo (piso de sanidade)", () => {
    const sob = regras(GLOBAIS).filter((r) => r.seletor.startsWith(HSM));
    expect(sob.flatMap((r) => [...r.declaracoes]).filter(doVisualNovo).length).toBeGreaterThan(20);
  });
});

describe("com a chave ligada, a caixa alta tem entreletra de 0,05em", () => {
  // Emenda da ADR 0080 pela ADR 0118 (decisão 8). Os mesmos elementos da regra
  // de hoje; só o espaço entre as letras muda.
  const regra = regras(GLOBAIS).find(
    (r) => r.seletor.startsWith(`${HSM} `) && r.declaracoes.has("letter-spacing"),
  );

  it("o Texto curto ganha a entreletra do pacote", () => {
    expect(regra, "nenhuma regra de entreletra sob o atributo").toBeDefined();
    const valor = regra!.declaracoes.get("letter-spacing")!;
    const ref = valor.match(/^var\((--[\w-]+)\)$/)?.[1];
    expect(ref ? comAChaveLigada(ref) : valor).toBe("0.05em");
  });

  it("alcança os mesmos elementos da caixa alta de hoje", () => {
    const normalizar = (s: string) =>
      s.split(",").map((p) => p.trim().replace(/'/g, '"')).sort();
    const miolo = regra!.seletor.slice(HSM.length).trim().match(/^:is\((.*)\)$/)?.[1] ?? "";
    expect(normalizar(miolo)).toEqual(normalizar(SELETOR_DO_TEXTO_CURTO));
  });
});

describe("com a chave ligada, o texto segue a escala do pacote", () => {
  // PLATAFORMA.md 2.1: rótulo 12/16, botão 14/20, corpo 15/24, leitura 16/24,
  // título de seção 18/24, título de página 24/28, saudação 28/36 e número
  // de destaque 32/36.
  it.each([
    ["xs", "12px", "16px"],
    ["sm", "14px", "20px"],
    ["base", "15px", "24px"],
    ["lg", "16px", "24px"],
    ["xl", "18px", "24px"],
    ["2xl", "24px", "28px"],
    ["3xl", "28px", "36px"],
    ["4xl", "32px", "36px"],
  ])("o text-%s vale %s com linha de %s", (nome, tamanho, linha) => {
    expect(SOB_A_CHAVE.get(`--text-${nome}`)).toBe(tamanho);
    expect(SOB_A_CHAVE.get(`--text-${nome}--line-height`)).toBe(linha);
  });
});
