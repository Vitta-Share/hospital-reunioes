"use client";

import { FilaDoComite } from "@/components/conduta/FilaDoComite";
import { TelaDoComite } from "@/components/conduta/TelaDoComite";

/** A fila Gravações do Comitê sem destino (issue #2608, ADR 0115, decisão 8). */
export default function FilaDoComitePage() {
  return (
    <TelaDoComite
      titulo="Gravações do Comitê sem destino"
      orientacao="Gravações com código C que não casou com nenhum depoimento. Puxe cada uma para o depoimento ou a reunião certa: com 15 dias ela é apagada."
    >
      <FilaDoComite />
    </TelaDoComite>
  );
}
