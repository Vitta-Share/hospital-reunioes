"use client";

import { useId, useState, type ReactNode } from "react";
import { SlidersHorizontal } from "lucide-react";

import { Botao } from "@/components/ui/Botao";
import { useTelaEstreita } from "@/hooks/useTelaEstreita";

/**
 * Os filtros de uma tela do visual novo (issue #2415, `PLATAFORMA.md` 5.1):
 * no celular ficam atrás de um botão "Filtros", para o primeiro item aparecer
 * logo; do tablet para cima ficam à vista.
 */
export function FiltrosNoCelular({ children }: { children: ReactNode }) {
  const estreita = useTelaEstreita();
  const [abertos, setAbertos] = useState(false);
  const idDoPainel = useId();

  if (!estreita) return <div data-filtros="">{children}</div>;

  return (
    <div data-filtros="" className="flex flex-col" style={{ gap: "var(--espaco-3)" }}>
      <Botao
        variante="contorno"
        aria-expanded={abertos}
        aria-controls={idDoPainel}
        onClick={() => setAbertos((v) => !v)}
        style={{ width: "100%" }}
      >
        <SlidersHorizontal aria-hidden size={18} />
        Filtros
      </Botao>
      {abertos ? <div id={idDoPainel}>{children}</div> : null}
    </div>
  );
}
