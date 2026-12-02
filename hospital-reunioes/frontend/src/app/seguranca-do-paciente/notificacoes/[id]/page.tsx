"use client";

import { useParams } from "next/navigation";

import { CasoDoNucleo } from "@/components/seguranca-do-paciente/CasoDoNucleo";
import { TelaDoNucleo } from "@/components/seguranca-do-paciente/TelaDoNucleo";

const VOLTA = { href: "/seguranca-do-paciente/notificacoes", texto: "Notificações" };

/**
 * Um caso do Núcleo, a tela que o e-mail de ciência da Ouvidoria abre (issue
 * #1997). No visual novo, abre no cabeçalho do caso do design system (issue
 * #2408).
 */
export default function CasoDoNucleoPage() {
  const params = useParams();
  return (
    <TelaDoNucleo
      titulo="Caso"
      orientacao="Leia o caso como ele chegou ao Núcleo."
      recurso={["casos", "casos_graves"]}
      voltar={VOLTA}
      paginaDeCaso
    >
      <CasoDoNucleo id={params.id as string} voltar={VOLTA} />
    </TelaDoNucleo>
  );
}
