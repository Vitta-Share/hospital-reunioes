/**
 * @vitest-environment jsdom
 */

/**
 * A chave do visual novo por ambiente (issue #2382, PRD #2342, ADR 0118
 * decisão 10).
 *
 * O visual novo entra na `main` aos poucos e fica desligado em produção até a
 * conferência do Lucas no localhost. Uma variável de build só,
 * `NEXT_PUBLIC_VISUAL_NOVO`, decide: com `1`, o `<html>` ganha
 * `data-visual="hsm"` (onde os tokens novos passam a valer) e o hook
 * `useVisualNovo` devolve verdadeiro (onde a estrutura muda). Sem a variável,
 * ou com `0`, nada muda na tela de ninguém.
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { renderHook } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useVisualNovo } from "@/hooks/useVisualNovo";

import RootLayout from "./layout";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("o hook useVisualNovo", () => {
  it("sem a variável, devolve falso", () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", undefined);

    const { result } = renderHook(() => useVisualNovo());

    expect(result.current).toBe(false);
  });

  it("com 0, devolve falso", () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "0");

    const { result } = renderHook(() => useVisualNovo());

    expect(result.current).toBe(false);
  });

  it("com 1, devolve verdadeiro", () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");

    const { result } = renderHook(() => useVisualNovo());

    expect(result.current).toBe(true);
  });
});

function tagDoHtml(): string {
  const pagina = renderToStaticMarkup(RootLayout({ children: null }));
  const tag = pagina.match(/<html[^>]*>/);
  if (!tag) throw new Error("o layout raiz deveria abrir um <html>");
  return tag[0];
}

describe("o atributo data-visual do <html>", () => {
  it("sem a variável, o <html> não tem data-visual", () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", undefined);

    expect(tagDoHtml()).not.toContain("data-visual");
  });

  it("com 0, o <html> não tem data-visual", () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "0");

    expect(tagDoHtml()).not.toContain("data-visual");
  });

  it("com 1, o <html> vale data-visual=\"hsm\"", () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");

    expect(tagDoHtml()).toContain('data-visual="hsm"');
  });
});

/*
 * A chave por ambiente: ligada no computador de quem desenvolve, desligada em
 * produção. Os três arquivos moram fora do `src/`: o compose e o Dockerfile
 * ficam na pasta do app, o contrato de deploy na raiz do repositório.
 */
const lerDoRepo = (...partes: string[]) =>
  readFileSync(resolve(process.cwd(), ...partes), "utf8");

/** As linhas de um bloco YAML aninhado: do cabeçalho até a indentação voltar. */
function bloco(texto: string, cabecalho: RegExp): string {
  const linhas = texto.split(/\r?\n/);
  const inicio = linhas.findIndex((l) => cabecalho.test(l));
  if (inicio < 0) throw new Error(`bloco ${cabecalho} não encontrado`);
  const recuo = linhas[inicio].search(/\S/);
  const corpo: string[] = [];
  for (const linha of linhas.slice(inicio + 1)) {
    if (linha.trim() && linha.search(/\S/) <= recuo) break;
    corpo.push(linha);
  }
  return corpo.join("\n");
}

describe("a chave em cada ambiente", () => {
  it("o docker-compose.yml local sobe o front com a chave ligada", () => {
    const frontend = bloco(lerDoRepo("..", "docker-compose.yml"), /^ {2}frontend:/);

    // A variável é de build: o Next grava o valor no bundle, então o que
    // decide é o build arg; o environment repete para o `next dev`.
    expect(bloco(frontend, /^ {6}args:/)).toMatch(
      /NEXT_PUBLIC_VISUAL_NOVO: \$\{NEXT_PUBLIC_VISUAL_NOVO:-1\}/,
    );
    expect(bloco(frontend, /^ {4}environment:/)).toMatch(
      /- NEXT_PUBLIC_VISUAL_NOVO=\$\{NEXT_PUBLIC_VISUAL_NOVO:-1\}/,
    );
  });

  it("o Dockerfile do front aceita o ARG e o passa ao build", () => {
    const dockerfile = lerDoRepo("Dockerfile");
    const construcao = dockerfile.slice(0, dockerfile.indexOf("RUN pnpm build"));

    expect(construcao).toMatch(/^ARG NEXT_PUBLIC_VISUAL_NOVO\r?$/m);
    expect(construcao).toMatch(/^ENV NEXT_PUBLIC_VISUAL_NOVO=\$NEXT_PUBLIC_VISUAL_NOVO\r?$/m);
  });

  it("o project.json lista a variável do front com valor 0", () => {
    const contrato = JSON.parse(
      lerDoRepo("..", "..", "docs", "spec", "deploy", "project.json"),
    ) as {
      services: {
        id: string;
        build: { build_args_from_env_keys: string[] };
        env_keys: { build_time: { name: string; value?: string }[] };
      }[];
    };
    const front = contrato.services.find((s) => s.id === "frontend")!;
    const chave = front.env_keys.build_time.find(
      (v) => v.name === "NEXT_PUBLIC_VISUAL_NOVO",
    );

    expect(chave?.value).toBe("0");
    expect(front.build.build_args_from_env_keys).toContain("NEXT_PUBLIC_VISUAL_NOVO");
  });
});
