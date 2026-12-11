"use client";

import { Suspense } from "react";

import { CasosDoComite } from "@/components/conduta/CasosDoComite";
import { CasosNoVisualNovo } from "@/components/conduta/CasosNoVisualNovo";
import { TelaDoComite } from "@/components/conduta/TelaDoComite";
import { useVisualNovo } from "@/hooks/useVisualNovo";

/** Casos do Comitê de Conduta (issue #1824; visual novo, issue #2410). */
export default function CasosPage() {
  const visualNovo = useVisualNovo();
  if (visualNovo) {
    // O filtro vem do endereço (`?rito=`, `?situacao=`): o Guia dos ritos e o cartão da Rota Especial levam até aqui.
    return (
      <Suspense>
        <CasosNoVisualNovo />
      </Suspense>
    );
  }
  return (
    <TelaDoComite titulo="Casos" orientacao="Todos os casos a que você tem acesso.">
      <CasosDoComite />
    </TelaDoComite>
  );
}
