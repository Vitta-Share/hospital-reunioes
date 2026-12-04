"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { QuemRespondeAVoce } from "@/components/inicio/QuemRespondeAVoce";
import { ANEL_NO_FOCO } from "@/components/ui/anelDeFoco";
import { FaixaDoTopo } from "@/components/ui/FaixaDoTopo";
import { useVisualNovo } from "@/hooks/useVisualNovo";

/**
 * A tabela completa de Quem responde a você (issue #2405): o "Ver todas" do
 * resumo do Início abre aqui. É a mesma tabela que o Início mostrava, com a
 * linha que abre o que venceu e não foi entregue. O layout do Início guarda
 * o acesso (sessão, Secretária fora).
 */
export default function QuemRespondePage() {
  const visualNovo = useVisualNovo();
  const voltar = (
    <Link
      href="/inicio"
      className={`inline-flex items-center gap-2 rounded-(--raio) text-sm text-text-secondary underline-offset-4 hover:underline ${ANEL_NO_FOCO}`}
    >
      <ArrowLeft aria-hidden size={16} />
      Voltar ao Início
    </Link>
  );

  if (!visualNovo) {
    return (
      <div className="max-w-5xl mx-auto space-y-6">
        {voltar}
        <h1 className="text-xl text-text">Quem responde a você</h1>
        <QuemRespondeAVoce />
      </div>
    );
  }

  return (
    <div className="-mx-4 -mt-4 md:-mx-8 md:-mt-8 flex flex-col gap-6">
      <FaixaDoTopo
        modulo="inicio"
        titulo="Quem responde a você"
        situacao="As pessoas que você acompanha, com o que venceu e o que está em aberto."
      />
      <div className="px-5 md:px-6 lg:px-8 flex flex-col gap-4">
        {voltar}
        <QuemRespondeAVoce />
      </div>
    </div>
  );
}
