"use client";

/**
 * PROTÓTIPO, descartável (skill /prototype, ramo UI). A barra flutuante que
 * troca a variante da tela pelo `?variant=` do endereço, com as setas da tela
 * e do teclado. Não é parte do design avaliado: fica escondida em produção.
 */

import { useCallback, useEffect } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";

export interface VarianteDoPrototipo {
  chave: string;
  nome: string;
}

export function useVariante(variantes: readonly VarianteDoPrototipo[]): string {
  const params = useSearchParams();
  const pedida = params.get("variant")?.toUpperCase();
  return variantes.some((v) => v.chave === pedida) ? (pedida as string) : variantes[0].chave;
}

export function BarraDeVariantes({ variantes }: { variantes: readonly VarianteDoPrototipo[] }) {
  const router = useRouter();
  const caminho = usePathname();
  const params = useSearchParams();
  const atual = useVariante(variantes);
  const indice = variantes.findIndex((v) => v.chave === atual);

  const ir = useCallback(
    (passo: number) => {
      const proxima = variantes[(indice + passo + variantes.length) % variantes.length];
      const novos = new URLSearchParams(params.toString());
      novos.set("variant", proxima.chave);
      router.replace(`${caminho}?${novos.toString()}`, { scroll: false });
    },
    [caminho, indice, params, router, variantes],
  );

  useEffect(() => {
    function aoTeclar(evento: KeyboardEvent) {
      const alvo = evento.target as HTMLElement | null;
      if (alvo?.closest("input, textarea, select, [contenteditable='true']")) return;
      if (evento.key === "ArrowLeft") ir(-1);
      if (evento.key === "ArrowRight") ir(1);
    }
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [ir]);

  if (process.env.NODE_ENV === "production") return null;

  return (
    <div
      role="toolbar"
      aria-label="Variantes do protótipo"
      style={{
        position: "fixed",
        left: "50%",
        bottom: "24px",
        transform: "translateX(-50%)",
        zIndex: 60,
        display: "flex",
        alignItems: "center",
        gap: "8px",
        padding: "6px",
        background: "var(--cor-superficie-invertida)",
        color: "var(--cor-texto-sobre-invertida)",
        borderRadius: "var(--raio)",
        boxShadow: "var(--sombra-elevada)",
        font: "var(--texto-legenda)",
      }}
    >
      <button type="button" aria-label="Variante anterior" onClick={() => ir(-1)} style={SETA}>
        <ChevronLeft size={18} />
      </button>
      <span style={{ padding: "0 8px", whiteSpace: "nowrap" }}>
        Protótipo · {atual} ({variantes[indice]?.nome}) · {indice + 1} de {variantes.length}
      </span>
      <button type="button" aria-label="Próxima variante" onClick={() => ir(1)} style={SETA}>
        <ChevronRight size={18} />
      </button>
    </div>
  );
}

const SETA = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  width: "32px",
  height: "32px",
  borderRadius: "var(--raio-pequeno)",
  background: "transparent",
  color: "inherit",
  border: "1px solid currentColor",
  cursor: "pointer",
} as const;
