"use client";

import { useRouter } from "next/navigation";

import { FiltroEmPilula } from "@/components/ui/FiltroEmPilula";
import { PERIODOS, type Periodo, diasDoPeriodo } from "@/lib/central-de-comando/periodo";

/**
 * O seletor de período no visual novo (issue #2414): a pílula "PERÍODO: 28
 * DIAS" da barra de frescor. Como o `SeletorDePeriodo`, troca o `?periodo=`
 * do endereço: o link guardado abre no mesmo período.
 */
export function PeriodoEmPilula({
  ativo,
  caminho,
  periodos = PERIODOS,
}: {
  ativo: Periodo;
  caminho: string;
  periodos?: readonly Periodo[];
}) {
  const router = useRouter();
  return (
    <FiltroEmPilula
      rotulo="Período"
      opcoes={periodos.map((periodo) => ({ valor: periodo, texto: `${diasDoPeriodo(periodo)} dias` }))}
      valor={ativo}
      aoEscolher={(valor) => router.push(`${caminho}?periodo=${valor}`)}
    />
  );
}
