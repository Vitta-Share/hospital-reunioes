/**
 * Lote 2 da troca das cores escritas à mão (issue #2396, PRD #2342, ADR 0118
 * decisão 10): Contas Médicas e o Núcleo de Segurança do Paciente (com o
 * canal público de notificação) não têm mais hex escrito à mão fora dos
 * testes. A cor vem do token do `globals.css`, com o mesmo valor de hoje
 * (o valor dos tokens das cores repetidas é travado em
 * `app/tokens-das-cores-de-hoje.test.ts`; o dos tokens novos do lote, aqui).
 *
 * O teste varre os arquivos reais dos diretórios do lote.
 */

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = resolve(process.cwd(), "src");

const DIRETORIOS_DO_LOTE = [
  "app/contas-medicas",
  "components/contas-medicas",
  "lib/contas-medicas",
  "app/seguranca-do-paciente",
  "app/notificar",
  "components/seguranca-do-paciente",
  "lib/seguranca-do-paciente",
];

/**
 * Cor hex: seis ou oito dígitos hexadecimais, ou três/quatro com ao menos uma
 * letra. Três ou quatro só de algarismos é número de issue (`#2396`), não cor.
 */
const COR_HEX = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|(?=[0-9]*[a-f])[0-9a-f]{3,4})(?![0-9a-z_-])/gi;

const CSS = readFileSync(join(SRC, "app/globals.css"), "utf8");

/**
 * As cores do lote com menos de três usos no app, que o #2387 deixou sem
 * token: ganham token aqui, com o hex que a tela mostra hoje.
 */
const TOKENS_NOVOS_DO_LOTE: ReadonlyArray<readonly [string, string]> = [
  ["#FDE68A", "--color-aviso-borda"],
  ["#DBEAFE", "--color-andamento-fundo"],
  ["#1E40AF", "--color-andamento-texto"],
  ["#BFDBFE", "--color-andamento-borda"],
  ["#EFF6FF", "--color-andamento-suave"],
  ["#EDE9FE", "--color-novidade-fundo"],
  ["#5B21B6", "--color-novidade-texto"],
  ["#C7D2FE", "--color-recomendacao-borda"],
  ["#EEF2FF", "--color-recomendacao-fundo"],
];

function arquivosDeCodigo(diretorio: string): string[] {
  const achados: string[] = [];
  for (const nome of readdirSync(diretorio)) {
    const caminho = join(diretorio, nome);
    if (statSync(caminho).isDirectory()) {
      achados.push(...arquivosDeCodigo(caminho));
    } else if (/\.(tsx?|css)$/.test(nome) && !/\.test\.tsx?$/.test(nome)) {
      achados.push(caminho);
    }
  }
  return achados;
}

/** `arquivo:linha: cor` de cada hex escrito à mão no texto. */
function coresEscritasAMao(caminho: string, texto: string): string[] {
  return texto.split("\n").flatMap((linha, i) =>
    [...linha.matchAll(COR_HEX)].map(([cor]) => `${caminho}:${i + 1}: ${cor}`),
  );
}

describe("cores escritas à mão em Contas Médicas e no NSP", () => {
  it("o detector acha a cor e ignora o número de issue", () => {
    const texto = [
      'const a = "bg-[#FEF3C7] text-[#92400E]";',
      "// issue #2396 e #969",
      'fill="#fff" stroke="#1e40afcc"',
      "bg-marca text-aviso-texto",
    ].join("\n");
    expect(coresEscritasAMao("x.tsx", texto)).toEqual([
      "x.tsx:1: #FEF3C7",
      "x.tsx:1: #92400E",
      "x.tsx:3: #fff",
      "x.tsx:3: #1e40afcc",
    ]);
  });

  it.each(TOKENS_NOVOS_DO_LOTE)(
    "as telas ficam idênticas: a cor %s tem o token %s com o mesmo valor, como classe do Tailwind",
    (cor, token) => {
      expect(CSS).toMatch(new RegExp(`^\\s*${token}:\\s*${cor};`, "im"));
      expect(CSS).toMatch(new RegExp(`^\\s*${token}:\\s*var\\(${token}\\);`, "m"));
    },
  );

  it.each(DIRETORIOS_DO_LOTE)("nenhum hex escrito à mão em %s, fora dos testes", (diretorio) => {
    const raiz = join(SRC, diretorio);
    const achados = arquivosDeCodigo(raiz).flatMap((caminho) =>
      coresEscritasAMao(relative(SRC, caminho).replaceAll("\\", "/"), readFileSync(caminho, "utf8")),
    );
    expect(achados).toEqual([]);
  });
});
