"use client";

import { FilaDeTranscricoesSemDestino } from "@/components/reunioes/FilaDeTranscricoesSemDestino";

/**
 * A fila Transcrições sem destino (issue #2599, ADR 0114): as gravações do
 * Fireflies que chegaram sem um Código da gravação válido.
 */
export default function TranscricoesSemDestinoPage() {
  return (
    <div className="max-w-4xl mx-auto space-y-4">
      <div>
        <h1 className="text-2xl text-text">Transcrições sem destino</h1>
        <p className="text-sm text-text-secondary mt-1">
          As gravações do Fireflies que chegaram sem o Código da gravação certo. Confira a sugestão pelo horário e
          puxe a Transcrição para a sua Reunião. O texto só abre depois de puxar.
        </p>
      </div>
      <FilaDeTranscricoesSemDestino />
    </div>
  );
}
