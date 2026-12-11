"use client";

import { CodigoDeConduta } from "@/components/conduta/CodigoDeConduta";
import { ConfiguracoesDoCanal } from "@/components/conduta/ConfiguracoesDoCanal";
import { ConfiguracoesNoVisualNovo } from "@/components/conduta/ConfiguracoesNoVisualNovo";
import { LinkDoGuia } from "@/components/conduta/LinkDoGuia";
import { useVisualNovo } from "@/hooks/useVisualNovo";

/** Configurações do Canal de Conduta, só da coordenação (issues #1826 e #1841; visual novo, issue #2410). */
export default function ConfiguracoesDoCanalPage() {
  const visualNovo = useVisualNovo();
  if (visualNovo) return <ConfiguracoesNoVisualNovo />;
  return (
    <div className="p-4 md:p-8 max-w-3xl mx-auto w-full">
      <div className="mb-4">
        <LinkDoGuia />
      </div>
      <h1 className="text-2xl font-bold text-slate-900">Configurações</h1>
      <p className="text-slate-500 text-sm mt-0.5 mb-5">Contatos e textos usados nas telas públicas.</p>
      <ConfiguracoesDoCanal />
      <div className="mt-6">
        <CodigoDeConduta />
      </div>
    </div>
  );
}
