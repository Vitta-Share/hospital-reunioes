"use client";

import { FilaDoNotivisa } from "@/components/seguranca-do-paciente/FilaDoNotivisa";
import { TelaDoNucleo } from "@/components/seguranca-do-paciente/TelaDoNucleo";
import { ORIENTACAO_DA_FILA_DO_NOTIVISA } from "@/lib/seguranca-do-paciente/notivisa";

/** A fila "A notificar na Anvisa" (issue #2535). */
export default function FilaDoNotivisaPage() {
  return (
    <TelaDoNucleo titulo="A notificar na Anvisa" orientacao={ORIENTACAO_DA_FILA_DO_NOTIVISA} recurso="triagem">
      <FilaDoNotivisa />
    </TelaDoNucleo>
  );
}
