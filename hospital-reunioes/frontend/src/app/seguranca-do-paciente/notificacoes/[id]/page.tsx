"use client";

import { useParams } from "next/navigation";

import { CasoDoNucleo } from "@/components/seguranca-do-paciente/CasoDoNucleo";
import { DesignacaoDoCaso } from "@/components/seguranca-do-paciente/DesignacaoDoCaso";
import { TelaDoNucleo } from "@/components/seguranca-do-paciente/TelaDoNucleo";
import { useCurrentParticipante } from "@/hooks/useCurrentParticipante";

const VOLTA = { href: "/seguranca-do-paciente/notificacoes", texto: "Notificações" };

/**
 * Um caso do Núcleo, a tela que o e-mail de ciência da Ouvidoria abre (issue
 * #1997). No visual novo, abre no cabeçalho do caso do design system (issue
 * #2408).
 */
export default function CasoDoNucleoPage() {
  const params = useParams();
  const { participante } = useCurrentParticipante();
  // A designação de quem investiga é da Presidência e do Acesso pleno (issue #2536).
  const designa = participante?.recursos_nsp?.includes("triagem") ?? false;
  return (
    <TelaDoNucleo
      titulo="Caso"
      orientacao="Leia o caso como ele chegou ao Núcleo."
      recurso={["casos", "casos_graves"]}
      voltar={VOLTA}
      paginaDeCaso
    >
      <div className="space-y-4">
        <CasoDoNucleo id={params.id as string} voltar={VOLTA} />
        {designa && <DesignacaoDoCaso id={params.id as string} />}
      </div>
    </TelaDoNucleo>
  );
}
