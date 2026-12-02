"use client";

import { ListaDeDefinicoesDeProcesso } from "@/components/reunioes/ListaDeDefinicoesDeProcesso";
import { FaixaDoTopo } from "@/components/ui/FaixaDoTopo";
import { useVisualNovo } from "@/hooks/useVisualNovo";

const EXPLICACAO =
  "O que as reuniões do setor combinaram sobre como se faz dali para frente, com o trecho da ata. Não tem " +
  "responsável nem prazo: é para consultar quando precisar.";

/**
 * As Definições de processo do setor (issue #1875, ADR 0098, decisão 9): as
 * linhas do tipo Processo das atas, por setor da reunião, com o trecho copiado.
 * Com a chave do visual novo, abre com a faixa do topo (issue #2413).
 */
export default function DefinicoesDeProcessoPage() {
  const visualNovo = useVisualNovo();

  if (visualNovo) {
    return (
      <div className="min-w-0">
        <FaixaDoTopo modulo="reunioes" titulo="Definições de processo" situacao={EXPLICACAO} />
        <div className="px-5 md:px-6 lg:px-8 py-(--espaco-6) min-w-0">
          <ListaDeDefinicoesDeProcesso />
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-4">
      <div>
        <h1 className="text-2xl text-text">Definições de processo</h1>
        <p className="text-sm text-text-secondary mt-1">
          O que as reuniões do setor combinaram sobre como se faz dali para frente, com o trecho da ata. Não tem
          responsável nem prazo: é para consultar quando precisar.
        </p>
      </div>
      <ListaDeDefinicoesDeProcesso />
    </div>
  );
}
