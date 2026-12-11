"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { InvestigacaoDoCaso } from "@/components/seguranca-do-paciente/InvestigacaoDoCaso";

/**
 * A investigação de um caso do Núcleo, a tela do link do e-mail de
 * designação (issues #2536 e #2537), com o link de voltar no topo.
 */
export default function InvestigacaoPage() {
  const params = useParams();
  return (
    <div className="max-w-4xl mx-auto space-y-4">
      <div>
        <Link href="/" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700 mb-2">
          <ArrowLeft className="w-4 h-4" aria-hidden="true" /> Início
        </Link>
        <h1 className="text-2xl text-text">Investigação</h1>
        <p className="text-sm text-text-secondary mt-1">
          O caso que a Presidência do Núcleo designou para você.
        </p>
      </div>
      <InvestigacaoDoCaso id={params.id as string} />
    </div>
  );
}
