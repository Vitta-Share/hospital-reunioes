"use client";

/**
 * O topo comum às seis telas do Comitê de Conduta no visual novo (issue
 * #2410, PRD #2342): a faixa com "Agir certo.", os quatro números do módulo
 * (os mesmos em todas as abas, para a faixa não mudar de altura) e as abas
 * do módulo, só as que a pessoa abre.
 *
 * Os números vêm de `GET /api/comite-de-conduta/resumo`, atrás do portão da
 * lista. Quem não passa nele (a Direção, o membro com o Termo pendente) vê
 * os cartões com "-": a tela nunca inventa zero.
 */

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { AlertCircle, CalendarDays, Clock, ShieldCheck } from "lucide-react";

import { Abas } from "@/components/ui/Abas";
import { FaixaDoTopo, type NumeroDoModulo } from "@/components/ui/FaixaDoTopo";
import { chamarComite } from "@/lib/conduta/comite";
import {
  ENDERECO_DA_TELA,
  abasDoComite,
  valoresDosCartoes,
  type ResumoDoComite,
  type TelaDoComite,
} from "@/lib/conduta/modulo";

import { useTelasDoComite } from "./TelasDoComite";

/** A margem da grade, a mesma da faixa: 20, 24 e 32 px. */
export const MARGEM_DA_GRADE = "px-5 md:px-6 lg:px-8";

/** O cartão branco das telas do módulo, o `.cartao.bloco` da referência. */
export const CARTAO_BRANCO: CSSProperties = {
  minWidth: 0,
  padding: "var(--espaco-5)",
  borderRadius: "var(--raio)",
  background: "var(--cor-superficie)",
  border: "var(--espessura-borda) solid var(--cor-borda)",
};

/** O resumo do topo; `null` enquanto não leu ou quando o portão recusou. */
export function useResumoDoComite(pode: boolean): ResumoDoComite | null {
  const [resumo, setResumo] = useState<ResumoDoComite | null>(null);
  useEffect(() => {
    if (!pode) return;
    let vivo = true;
    chamarComite<ResumoDoComite>("/resumo")
      .then((corpo) => vivo && setResumo(corpo))
      .catch(() => vivo && setResumo(null));
    return () => {
      vivo = false;
    };
  }, [pode]);
  return resumo;
}

/** Os quatro cartões, na ordem da referência. */
export function cartoesDoComite(resumo: ResumoDoComite | null): NumeroDoModulo[] {
  const valores = valoresDosCartoes(resumo);
  return [
    {
      rotulo: "Esperando você",
      valor: valores.esperando,
      icone: <AlertCircle size={20} />,
      href: ENDERECO_DA_TELA["minha-vez"],
      tom: valores.esperandoVencido ? "critico" : "neutro",
    },
    { rotulo: "Casos abertos", valor: valores.abertos, icone: <CalendarDays size={20} />, href: ENDERECO_DA_TELA.casos },
    {
      rotulo: "Na Rota Especial",
      valor: valores.especial,
      icone: <ShieldCheck size={20} />,
      href: `${ENDERECO_DA_TELA.casos}?situacao=especial`,
    },
    { rotulo: "Recomendações sem decisão", valor: valores.recomendacoes, icone: <Clock size={20} /> },
  ];
}

interface TopoDoComiteProps {
  /** A tela da rota, marcada com `aria-current="page"`. */
  tela: TelaDoComite;
  titulo: string;
  situacao: ReactNode;
  /** A ação da faixa, uma só: o "Guia dos ritos" de Minha vez, o "Ir para Minha vez" do Guia. */
  acao?: ReactNode;
  /** Sem os cartões: Minha vez com o Termo pendente. */
  semNumeros?: boolean;
}

export function TopoDoComite({ tela, titulo, situacao, acao, semNumeros = false }: TopoDoComiteProps) {
  const telas = useTelasDoComite();
  const resumo = useResumoDoComite(telas.casos && !semNumeros);
  const abas = abasDoComite(telas, tela, resumo);
  return (
    <>
      <FaixaDoTopo
        modulo="comite-de-conduta"
        sobre="Comitê de Conduta"
        titulo={titulo}
        situacao={situacao}
        acao={acao}
        cartoes={semNumeros ? undefined : cartoesDoComite(resumo)}
      />
      <div className={`${MARGEM_DA_GRADE} pt-(--espaco-4) min-w-0`} data-abas-do-modulo="">
        <Abas variante="link" rotulo="Telas do Comitê de Conduta" abas={abas} atual={tela} />
      </div>
    </>
  );
}

/** O corpo das telas do módulo, abaixo das abas, na grade da página. */
export function CorpoDoComite({ children }: { children: ReactNode }) {
  return (
    <div className={`${MARGEM_DA_GRADE} pt-(--espaco-4) pb-(--espaco-8) min-w-0 flex flex-col gap-(--espaco-4)`}>
      {children}
    </div>
  );
}

/** O aviso de sigilo do pé das listas: escudo e texto em caixa suave. */
export function AvisoDeSigilo({ children }: { children: ReactNode }) {
  return (
    <p
      data-aviso-de-sigilo=""
      className="flex items-start gap-(--espaco-2)"
      style={{
        margin: "var(--espaco-4) 0 0",
        padding: "var(--espaco-3) var(--espaco-4)",
        borderRadius: "var(--raio)",
        background: "var(--cor-superficie-rebaixada)",
        border: "var(--espessura-borda) solid var(--cor-borda)",
        font: "var(--texto-legenda)",
        color: "var(--cor-texto-secundario)",
      }}
    >
      <ShieldCheck size={16} aria-hidden className="mt-0.5 shrink-0" />
      <span>{children}</span>
    </p>
  );
}
