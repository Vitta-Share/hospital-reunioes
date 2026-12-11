/**
 * @vitest-environment jsdom
 */

/**
 * A tabela das telas do Admin (issue #2415, PRD #2342, ADR 0118).
 *
 * Com a chave do visual novo ligada, a tela vira a tabela do design system:
 * um selo de situação por linha, à esquerda, todos da mesma largura, pintado
 * pelo Nível do prazo do servidor (cinza quando o módulo não tem prazo); a
 * linha tem o botão de contorno; no celular os filtros ficam atrás de um
 * botão "Filtros" e a linha vira cartão. Com a chave desligada, a tabela de
 * hoje.
 */

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { NivelDoPrazo } from "@/components/ui/SeloDeSituacao";

import { TabelaDoAdmin } from "./TabelaDoAdmin";

interface Setor {
  id: string;
  nome: string;
  ativo: boolean;
  nivel_do_prazo?: NivelDoPrazo | null;
}

const SETORES: Setor[] = [
  { id: "s1", nome: "Imagem", ativo: true },
  { id: "s2", nome: "Faturamento", ativo: false },
  { id: "s3", nome: "Recepção", ativo: true, nivel_do_prazo: 5 },
];

/** A tela com a largura dada: o `matchMedia` que o jsdom não tem, dublado. */
function naLargura(largura: number) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((consulta: string) => {
      const maximo = /max-width:\s*(\d+)px/.exec(consulta);
      const minimo = /min-width:\s*(\d+)px/.exec(consulta);
      const matches =
        (maximo ? largura <= Number(maximo[1]) : true) && (minimo ? largura >= Number(minimo[1]) : true);
      return { matches, media: consulta, addEventListener: vi.fn(), removeEventListener: vi.fn() };
    }),
  );
}

function desenhar(aoEditar = vi.fn()) {
  return render(
    <TabelaDoAdmin<Setor>
      legenda="Setores"
      data={SETORES}
      getRowKey={(s) => s.id}
      columns={[{ key: "nome", header: "Nome", render: (s) => s.nome }]}
      situacao={(s) => ({ rotulo: s.ativo ? "Ativo" : "Arquivado", nivel_do_prazo: s.nivel_do_prazo })}
      toolbar={<input aria-label="Buscar setor" />}
      rowActions={(s) => (
        <button type="button" onClick={() => aoEditar(s.id)}>
          Editar
        </button>
      )}
    />,
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("com a chave do visual novo ligada", () => {
  it("o selo pinta pelo nível do prazo do servidor e fica cinza quando não tem prazo", () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    naLargura(1440);
    const { container } = desenhar();

    const selos = [...container.querySelectorAll("[data-nivel]")];
    expect(selos.map((s) => [s.textContent, s.getAttribute("data-nivel")])).toEqual([
      ["Ativo", "0"],
      ["Arquivado", "0"],
      ["Ativo", "5"],
    ]);
  });

  it("um selo por linha, na primeira coluna, todos da mesma largura", () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    naLargura(1440);
    const { container } = desenhar();

    const linhas = [...container.querySelectorAll("tbody tr")];
    expect(linhas).toHaveLength(3);
    for (const linha of linhas) {
      expect(linha.querySelectorAll("[data-nivel]")).toHaveLength(1);
      expect(linha.querySelector("td")?.querySelector("[data-nivel]")).not.toBeNull();
    }
    const larguras = new Set(
      [...container.querySelectorAll<HTMLElement>("[data-nivel]")].map((s) => s.style.width),
    );
    expect(larguras.size).toBe(1);
    expect([...larguras][0]).toMatch(/^\d+px$/);
  });

  it("no celular os filtros ficam atrás do botão Filtros e a linha vira cartão", () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    naLargura(390);
    const aoEditar = vi.fn();
    const { container } = desenhar(aoEditar);

    expect(container.querySelector("table")).toBeNull();
    expect(screen.queryByLabelText("Buscar setor")).toBeNull();
    const filtros = screen.getByRole("button", { name: "Filtros" });
    expect(filtros.getAttribute("aria-expanded")).toBe("false");

    fireEvent.click(filtros);
    expect(screen.getByLabelText("Buscar setor")).toBeTruthy();
    expect(filtros.getAttribute("aria-expanded")).toBe("true");

    const cartoes = within(screen.getByRole("list", { name: "Setores" })).getAllByRole("listitem");
    expect(cartoes).toHaveLength(3);
    fireEvent.click(within(cartoes[1]).getByRole("button", { name: "Editar" }));
    expect(aoEditar).toHaveBeenCalledWith("s2");
  });

  it("no computador os filtros ficam à vista, sem o botão Filtros", () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    naLargura(1440);
    desenhar();

    expect(screen.getByLabelText("Buscar setor")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Filtros" })).toBeNull();
  });
});

describe("com a chave do visual novo desligada", () => {
  it("a tabela é a de hoje, sem selo do design system", () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "0");
    naLargura(390);
    const { container } = desenhar();

    expect(container.querySelector("table")).not.toBeNull();
    expect(container.querySelector("[data-nivel]")).toBeNull();
    expect(screen.getByLabelText("Buscar setor")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Filtros" })).toBeNull();
    expect(screen.getByRole("columnheader", { name: "Ações" })).toBeTruthy();
  });
});
