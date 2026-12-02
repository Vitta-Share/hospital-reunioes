"use client";

import { useSyncExternalStore } from "react";

import { abaixoDe } from "@/lib/pontosDeQuebra";

/** Abaixo do computador: o `max-lg:` do `@theme`, 1039 px. */
export const CONSULTA_ABAIXO_DO_COMPUTADOR = abaixoDe("lg");

function consulta(): MediaQueryList | null {
  return typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia(CONSULTA_ABAIXO_DO_COMPUTADOR)
    : null;
}

function assinar(avisar: () => void): () => void {
  const lista = consulta();
  lista?.addEventListener("change", avisar);
  return () => lista?.removeEventListener("change", avisar);
}

/**
 * Se a tela é mais estreita que o computador (1040 px). No visual novo, o
 * menu lateral do tablet largo (768 a 1039 px) fica recolhido nos ícones
 * (PLATAFORMA.md 2.3, issue #2401); abaixo de 768 px ele nem aparece. O
 * servidor fica com o computador; a tela menor recolhe logo depois de montar.
 */
export function useTelaAbaixoDoComputador(): boolean {
  return useSyncExternalStore(
    assinar,
    () => consulta()?.matches ?? false,
    () => false,
  );
}
