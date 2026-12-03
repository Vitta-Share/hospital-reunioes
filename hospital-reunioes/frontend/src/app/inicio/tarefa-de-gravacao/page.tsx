import { Suspense } from "react";

import { TarefaDeGravacaoPrototipo } from "@/components/inicio/prototipo-agencia/MinhaFilaPrototipo";

/** PROTÓTIPO (#2481, branch prototype/2477-agencia): a Tarefa de gravação, com roteiro e envio dos vídeos. */
export default function TarefaDeGravacaoPage() {
  return (
    <Suspense>
      <TarefaDeGravacaoPrototipo />
    </Suspense>
  );
}
