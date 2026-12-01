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

import { renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useVisualNovo } from "@/hooks/useVisualNovo";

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
