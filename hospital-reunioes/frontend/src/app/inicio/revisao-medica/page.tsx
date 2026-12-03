import { Suspense } from "react";

import { RevisaoMedicaPrototipo } from "@/components/inicio/prototipo-agencia/MinhaFilaPrototipo";

/** PROTÓTIPO (#2480, branch prototype/2477-agencia): a tela do Médico revisor, só com a peça. */
export default function RevisaoMedicaPage() {
  return (
    <Suspense>
      <RevisaoMedicaPrototipo />
    </Suspense>
  );
}
