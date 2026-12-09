"use client";

import { useParams } from "next/navigation";

import { InvestigacaoDoCaso } from "@/components/seguranca-do-paciente/InvestigacaoDoCaso";

/** A investigação de um caso do Núcleo, a tela do link do e-mail de designação (issue #2536). */
export default function InvestigacaoPage() {
  const params = useParams();
  return (
    <div className="max-w-4xl mx-auto space-y-4">
      <div>
        <h1 className="text-2xl text-text">Investigação</h1>
        <p className="text-sm text-text-secondary mt-1">
          O caso que a Presidência do Núcleo designou para você.
        </p>
      </div>
      <InvestigacaoDoCaso id={params.id as string} />
    </div>
  );
}
