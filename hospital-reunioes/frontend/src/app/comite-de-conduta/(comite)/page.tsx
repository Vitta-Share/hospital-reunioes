"use client";

import { MinhaVez } from "@/components/conduta/MinhaVez";
import { MinhaVezNoVisualNovo } from "@/components/conduta/MinhaVezNoVisualNovo";
import { TelaDoComite } from "@/components/conduta/TelaDoComite";
import { useVisualNovo } from "@/hooks/useVisualNovo";

/** MINHA VEZ, a tela inicial do Comitê de Conduta (issue #1824; visual novo, issue #2410). */
export default function MinhaVezPage() {
  const visualNovo = useVisualNovo();
  if (visualNovo) return <MinhaVezNoVisualNovo />;
  return (
    <TelaDoComite titulo="Minha vez" orientacao="O que depende de você agora, do mais urgente ao menos urgente.">
      <MinhaVez />
    </TelaDoComite>
  );
}
