import { Suspense } from "react";

import { FilaDeAprovacaoPrototipo } from "@/components/central-de-comando/prototipo-agencia/FilaDeAprovacaoPrototipo";

/**
 * PROTÓTIPO, descartável (#2480): a Fila de aprovação da agência, com as
 * variantes no `?variant=` (A, B, C). Dado fixo no front, sem backend.
 */
export default function FilaDeAprovacaoPage() {
  return (
    <Suspense>
      <FilaDeAprovacaoPrototipo />
    </Suspense>
  );
}
