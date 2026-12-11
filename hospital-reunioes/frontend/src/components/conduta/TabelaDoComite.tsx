"use client";

/**
 * As colunas comuns às tabelas de Minha vez e de Casos no visual novo (issue
 * #2410): Protocolo, Rito, Etapa e categoria, Prazo do rito e a ação. Só
 * metadados: nenhuma coluna leva nome de pessoa ou trecho de relato.
 */

import type { CSSProperties, ReactNode } from "react";

import { Etiqueta } from "@/components/ui/Etiqueta";
import { SeloDeSituacao } from "@/components/ui/SeloDeSituacao";
import type { ColunaDaTabela } from "@/components/ui/Tabela";
import { rotuloDaEtapa, type Rito } from "@/lib/conduta/comite";
import { diaBr, rotuloCurtoDoRito, rotuloDaCategoria, seloDaLinha } from "@/lib/conduta/modulo";
import type { NivelDoPrazo } from "@/components/ui/SeloDeSituacao";

/** O que uma linha das duas tabelas precisa ter. */
export interface LinhaDoComite {
  id: string;
  protocolo: string;
  etapa: string | null;
  rito: Rito | null;
  categoria?: string | null;
  prazo_em: string | null;
  prazo_vencido: boolean;
  nivel_do_prazo?: NivelDoPrazo;
  rotulo_do_selo?: string;
}

export const SECUNDARIO: CSSProperties = {
  display: "block",
  font: "var(--texto-legenda)",
  color: "var(--cor-texto-secundario)",
};

export function enderecoDoCaso(id: string): string {
  return `/comite-de-conduta/casos/${id}`;
}

/**
 * As quatro primeiras colunas. `extraDoProtocolo` põe as linhas secundárias
 * embaixo do protocolo (Rota Especial, guarda vencida).
 */
export function colunasDoComite<L extends LinhaDoComite>(
  extraDoProtocolo: (linha: L) => ReactNode = () => null,
): ColunaDaTabela<L>[] {
  return [
    {
      chave: "protocolo",
      titulo: "Protocolo",
      celula: (linha) => (
        <span className="block">
          <span style={{ fontVariantNumeric: "tabular-nums", color: "var(--cor-texto-titulo)", whiteSpace: "nowrap" }}>
            {linha.protocolo}
          </span>
          {extraDoProtocolo(linha)}
        </span>
      ),
    },
    {
      chave: "rito",
      titulo: "Rito",
      tipo: "elementos",
      celula: (linha) => <Etiqueta>{rotuloCurtoDoRito(linha.rito)}</Etiqueta>,
    },
    {
      chave: "etapa",
      titulo: "Etapa e categoria",
      celula: (linha) => (
        <span className="block">
          <span style={{ display: "block", color: "var(--cor-texto-titulo)" }}>{rotuloDaEtapa(linha.etapa)}</span>
          <span style={SECUNDARIO}>{rotuloDaCategoria(linha.categoria)}</span>
        </span>
      ),
    },
    {
      chave: "prazo",
      titulo: "Prazo do rito",
      tipo: "elementos",
      celula: (linha) => {
        const selo = seloDaLinha(linha);
        return (
          <span className="inline-flex flex-col items-center gap-(--espaco-1)">
            <SeloDeSituacao nivel={selo.nivel} rotulo={selo.rotulo} />
            {linha.prazo_em ? <span style={SECUNDARIO}>{`até ${diaBr(linha.prazo_em)}`}</span> : null}
            {/* O prazo vencido fica registrado para sempre, mesmo depois de prorrogar. */}
            {linha.prazo_vencido && selo.nivel !== 5 ? <Etiqueta tom="critico">Prazo vencido</Etiqueta> : null}
          </span>
        );
      },
    },
  ];
}
