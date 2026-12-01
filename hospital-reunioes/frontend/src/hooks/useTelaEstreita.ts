"use client";

import { useSyncExternalStore } from "react";

import { abaixoDe } from "@/lib/pontosDeQuebra";

/** Abaixo do tablet: o `max-md:` do `@theme`, 767 px. */
export const CONSULTA_DA_TELA_ESTREITA = abaixoDe("md");

function consulta(): MediaQueryList | null {
  return typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia(CONSULTA_DA_TELA_ESTREITA)
    : null;
}

function assinar(avisar: () => void): () => void {
  const lista = consulta();
  lista?.addEventListener("change", avisar);
  return () => lista?.removeEventListener("change", avisar);
}

/**
 * Se a tela é mais estreita que o tablet (768 px), onde a tabela e a linha de
 * lista viram cartão. Escolhe a forma em vez de esconder uma delas pelo CSS,
 * que deixaria cada valor duas vezes na árvore (o mesmo motivo do
 * `useTelaLarga`). O servidor fica com a forma larga; a tela estreita troca
 * para o cartão logo depois de montar.
 */
export function useTelaEstreita(): boolean {
  return useSyncExternalStore(
    assinar,
    () => consulta()?.matches ?? false,
    () => false,
  );
}
