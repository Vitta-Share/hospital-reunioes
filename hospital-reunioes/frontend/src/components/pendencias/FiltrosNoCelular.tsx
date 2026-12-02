"use client";

import { useId, useState, type ReactNode } from "react";
import { SlidersHorizontal } from "lucide-react";

import { Botao } from "@/components/ui/Botao";
import { useTelaEstreita } from "@/hooks/useTelaEstreita";
import { useVisualNovo } from "@/hooks/useVisualNovo";

/**
 * Os filtros da Lista e do Kanban de Pendências (issue #2406,
 * `PLATAFORMA.md` 5.1): no celular, com o visual novo, ficam atrás de um
 * botão "Filtros", para a primeira pendência aparecer logo. Fora disso, os
 * filtros aparecem abertos, como sempre.
 */
export function FiltrosNoCelular({ children }: { children: ReactNode }) {
  const visualNovo = useVisualNovo();
  const telaEstreita = useTelaEstreita();
  const [aberto, setAberto] = useState(false);
  const id = useId();

  if (!visualNovo || !telaEstreita) return <>{children}</>;

  return (
    <>
      <Botao
        variante="contorno"
        aria-expanded={aberto}
        aria-controls={id}
        onClick={() => setAberto((valor) => !valor)}
        className="w-full"
      >
        <SlidersHorizontal aria-hidden className="w-4 h-4" />
        Filtros
      </Botao>
      {aberto && (
        <div id={id} className="flex flex-col gap-4">
          {children}
        </div>
      )}
    </>
  );
}
