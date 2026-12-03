import { Suspense } from "react";

import { PautaDoMesPrototipo } from "@/components/central-de-comando/prototipo-agencia/PautaDoMesPrototipo";

/**
 * PROTÓTIPO, descartável (#2481): a Pauta do mês da agência, com as
 * variantes no `?variant=` (A, B, C). Dado fixo no front, sem backend.
 */
export default function PautaDoMesPage() {
  return (
    <Suspense>
      <PautaDoMesPrototipo />
    </Suspense>
  );
}
