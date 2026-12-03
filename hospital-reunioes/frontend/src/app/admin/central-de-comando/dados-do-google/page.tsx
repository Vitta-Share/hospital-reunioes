import { Suspense } from "react";

import { DadosDoGoogle } from "@/components/central-de-comando/DadosDoGoogle";
import { MedicaoPrototipo } from "@/components/central-de-comando/prototipo-agencia/MedicaoPrototipo";
import { lerPeriodo } from "@/lib/central-de-comando/periodo";

/**
 * Os Dados do Google da Central de Comando (issue #817, ADR 0058).
 *
 * O período mora no endereço (`?periodo=`): o link guardado abre no mesmo
 * período, e o que se digita errado vira o padrão de 28 dias. Esta página só
 * lê o endereço: os números vêm do backend, pela tela, com o token da sessão.
 *
 * PROTÓTIPO (#2479, branch prototype/2477-agencia): a Medição em três
 * variantes (`?variant=A|B|C`) por cima da tela de hoje, que fica recolhida.
 */
export default async function DadosDoGooglePage({
  searchParams,
}: {
  searchParams: Promise<{ periodo?: string | string[] }>;
}) {
  const { periodo } = await searchParams;
  return (
    <Suspense>
      <MedicaoPrototipo hoje={<DadosDoGoogle periodo={lerPeriodo(periodo)} />} />
    </Suspense>
  );
}
