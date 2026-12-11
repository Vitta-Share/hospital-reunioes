"use client";

import { useId, useState, type ReactNode } from "react";
import { SlidersHorizontal } from "lucide-react";

import { Botao } from "@/components/ui/Botao";
import { useTelaEstreita } from "@/hooks/useTelaEstreita";
import { useVisualNovo } from "@/hooks/useVisualNovo";

/**
 * Os filtros da lista no celular (issue #2411, `PLATAFORMA.md` 5.1; no kit
 * desde a issue #2414, que o usa na Tecnologia): com a
 * chave do visual novo ligada e a tela abaixo do tablet, a busca e os filtros
 * ficam atrás de um botão "Filtros", para o primeiro caso aparecer logo. No
 * computador, e com a chave desligada, ficam à vista, como hoje.
 */
export function FiltrosAtrasDoBotao({ children }: { children: ReactNode }) {
  const visualNovo = useVisualNovo();
  const estreita = useTelaEstreita();
  const [abertos, setAbertos] = useState(false);
  const id = useId();

  if (!visualNovo || !estreita) return <>{children}</>;

  return (
    <div className="flex basis-full flex-col gap-(--espaco-3)">
      <Botao
        variante="contorno"
        aria-expanded={abertos}
        aria-controls={id}
        onClick={() => setAbertos((atual) => !atual)}
        className="w-full"
      >
        <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
        Filtros
      </Botao>
      {abertos && (
        <div id={id} className="flex flex-col gap-(--espaco-3)">
          {children}
        </div>
      )}
    </div>
  );
}
