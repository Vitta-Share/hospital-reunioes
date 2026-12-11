import { CalendarDays, X } from "lucide-react";

import { useVisualNovo } from "@/hooks/useVisualNovo";

/** Etiqueta do filtro da Reunião na Lista e no Kanban (issue #2331). */
export function EtiquetaDaReuniao({ idReuniao, onTirar }: { idReuniao: string; onTirar: () => void }) {
  const visualNovo = useVisualNovo();

  // No visual novo (issue #2406): o raio da etiqueta, sem ponta redonda, e o
  // botão de tirar com 44 px de toque no celular.
  if (visualNovo) {
    return (
      <span className="etiqueta inline-flex items-center gap-1 pl-2 rounded-(--raio-pequeno) text-xs bg-(--cor-informacao-fundo) text-(--cor-informacao-texto)">
        <CalendarDays aria-hidden className="w-4 h-4" />
        <span>{`Reunião ${idReuniao}`}</span>
        <button
          type="button"
          onClick={onTirar}
          aria-label={`Tirar o filtro da Reunião ${idReuniao}`}
          title="Tirar o filtro da Reunião"
          className="inline-flex items-center justify-center size-6 max-md:size-11 rounded-(--raio-pequeno) hover:bg-(--cor-acao-suave-hover) transition-colors cursor-pointer"
        >
          <X aria-hidden className="w-4 h-4" />
        </button>
      </span>
    );
  }

  return (
    <span className="etiqueta inline-flex items-center gap-1.5 pl-3 pr-1 py-1 rounded-full text-xs font-semibold bg-primary/10 text-primary">
      <CalendarDays className="w-3.5 h-3.5" />
      <span>{`Reunião ${idReuniao}`}</span>
      <button
        type="button"
        onClick={onTirar}
        aria-label={`Tirar o filtro da Reunião ${idReuniao}`}
        title="Tirar o filtro da Reunião"
        className="inline-flex items-center justify-center w-5 h-5 rounded-full hover:bg-primary/20 transition-colors cursor-pointer"
      >
        <X className="w-3 h-3" />
      </button>
    </span>
  );
}
