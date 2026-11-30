import { CalendarDays, X } from "lucide-react";

/** Etiqueta do filtro da Reunião na Lista e no Kanban (issue #2331). */
export function EtiquetaDaReuniao({ idReuniao, onTirar }: { idReuniao: string; onTirar: () => void }) {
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
