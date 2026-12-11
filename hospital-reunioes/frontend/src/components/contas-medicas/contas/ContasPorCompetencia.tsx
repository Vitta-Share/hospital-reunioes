"use client";

import { useState } from "react";
import { Archive, ArchiveRestore } from "lucide-react";

import { Botao } from "@/components/ui/Botao";
import { CabecalhoDeGrupo } from "@/components/ui/CabecalhoDeGrupo";
import { Dica } from "@/components/ui/Dica";
import { useVisualNovo } from "@/hooks/useVisualNovo";
import {
  DICA_DO_ARQUIVAR,
  DICA_DO_DESARQUIVAR,
  agruparPorCompetencia,
  alvoDoMes,
  botaoDaConfirmacao,
  dicaDoArquivarOMes,
  perguntaDoMes,
  tituloDaCompetencia,
} from "@/lib/contas-medicas/arquivo";
import type { ItemDaFila } from "@/lib/contas-medicas/envio";
import { ETAPA_DO_GRUPO } from "@/lib/contas-medicas/selo";

import { ListaDeContas } from "./ListaDeContas";

/**
 * As etapas Concluídas e Arquivadas (issue #1958, ADR 0105): as contas
 * agrupadas por Competência, o mês mais recente primeiro, cada grupo com o
 * número de contas. Em Concluídas, cada conta que a pessoa pode arquivar tem
 * "Arquivar", e o cabeçalho do mês tem "Arquivar o mês", que pergunta na
 * própria lista antes de arquivar. Em Arquivadas, cada conta que a pessoa
 * pode mexer tem "Desarquivar". Pode a faturista da conta e quem tem o
 * painel completo (`todas`); o servidor confere de novo.
 */

const BOTAO = "inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold";
const SECUNDARIO = `${BOTAO} border border-border text-slate-700 hover:bg-slate-50`;

/**
 * O botão desta lista na forma de cada visual: no novo, o `Botao` do design
 * system (a segunda ação da linha é só texto, `PLATAFORMA.md` 4.7); no de
 * hoje, o de sempre.
 */
function BotaoDaLista({
  visualNovo,
  variante,
  antiga,
  onClick,
  children,
}: {
  visualNovo: boolean;
  variante: "cheio" | "contorno" | "texto";
  antiga: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  if (visualNovo) {
    return (
      <Botao variante={variante} tamanho="linha" onClick={onClick}>
        {children}
      </Botao>
    );
  }
  return (
    <button type="button" onClick={onClick} className={antiga}>
      {children}
    </button>
  );
}

export function ContasPorCompetencia({
  etapa,
  contas,
  todasDoMes,
  todas,
  onArquivar,
  onDesarquivar,
  onArquivarOMes,
}: {
  etapa: "concluidas" | "arquivadas";
  /** As contas que a tela mostra, já recortadas por "Todas" ou "Minhas". */
  contas: ItemDaFila[];
  /** As contas do mês sem o recorte: é delas que o "Arquivar o mês" conta. */
  todasDoMes: (mes: string | null) => ItemDaFila[];
  todas: boolean;
  onArquivar: (conta: ItemDaFila) => void;
  onDesarquivar: (conta: ItemDaFila) => void;
  onArquivarOMes: (mes: string) => void;
}) {
  const [confirmando, setConfirmando] = useState<string | null>(null);
  const visualNovo = useVisualNovo();
  const pode = (conta: ItemDaFila) => todas || Boolean(conta.minha);

  const extra = (conta: ItemDaFila) => {
    if (!pode(conta)) return null;
    if (etapa === "arquivadas") {
      return (
        <Dica texto={DICA_DO_DESARQUIVAR} abrePara="esquerda">
          <BotaoDaLista visualNovo={visualNovo} variante="texto" antiga={SECUNDARIO} onClick={() => onDesarquivar(conta)}>
            <ArchiveRestore className="h-3.5 w-3.5" aria-hidden="true" />
            Desarquivar
          </BotaoDaLista>
        </Dica>
      );
    }
    return (
      <Dica texto={DICA_DO_ARQUIVAR} abrePara="esquerda">
        <BotaoDaLista visualNovo={visualNovo} variante="texto" antiga={SECUNDARIO} onClick={() => onArquivar(conta)}>
          <Archive className="h-3.5 w-3.5" aria-hidden="true" />
          Arquivar
        </BotaoDaLista>
      </Dica>
    );
  };

  return (
    <div className={visualNovo ? "flex flex-col gap-(--espaco-7) p-(--espaco-3)" : "divide-y divide-border"}>
      {agruparPorCompetencia(contas).map(({ competencia, contas: doMes }) => {
        const titulo = tituloDaCompetencia(competencia);
        const alvo = competencia ? alvoDoMes(todasDoMes(competencia), todas) : [];
        const perguntando = competencia !== null && confirmando === competencia;
        const arquivarOMes = etapa === "concluidas" && competencia && alvo.length > 0 && !perguntando && (
          <Dica texto={dicaDoArquivarOMes(todas)} abrePara="esquerda">
            <BotaoDaLista
              visualNovo={visualNovo}
              variante="contorno"
              antiga={SECUNDARIO}
              onClick={() => setConfirmando(competencia)}
            >
              <Archive className="h-3.5 w-3.5" aria-hidden="true" />
              Arquivar o mês
            </BotaoDaLista>
          </Dica>
        );
        return (
          <section key={competencia ?? "sem-mes"} aria-label={titulo}>
            {visualNovo ? (
              // O mês é o grupo; a cor do cabeçalho é a da etapa (PLATAFORMA.md 5.1).
              <div className="flex flex-wrap items-center gap-2">
                <div className="min-w-0 flex-[1_1_200px]">
                  <CabecalhoDeGrupo titulo={titulo} etapa={ETAPA_DO_GRUPO[etapa]} contador={doMes.length} />
                </div>
                {arquivarOMes}
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 px-5 py-2">
                <h3 className="text-sm font-semibold text-slate-800">
                  {titulo}{" "}
                  <span className="font-normal text-slate-500">
                    {doMes.length === 1 ? "1 conta" : `${doMes.length} contas`}
                  </span>
                </h3>
                {arquivarOMes}
              </div>
            )}
            {perguntando && (
              <div
                role="group"
                aria-label="Confirmar o arquivar do mês"
                className="flex flex-wrap items-center justify-between gap-3 border-y border-amber-100 bg-amber-50 px-5 py-3"
              >
                <p className="text-sm text-amber-900">{perguntaDoMes(alvo, competencia)}</p>
                <div className="flex gap-2">
                  <BotaoDaLista
                    visualNovo={visualNovo}
                    variante="contorno"
                    antiga={SECUNDARIO}
                    onClick={() => setConfirmando(null)}
                  >
                    Cancelar
                  </BotaoDaLista>
                  <BotaoDaLista
                    visualNovo={visualNovo}
                    variante="cheio"
                    antiga={`${BOTAO} bg-primary text-white hover:bg-primary/90`}
                    onClick={() => {
                      setConfirmando(null);
                      onArquivarOMes(competencia);
                    }}
                  >
                    {botaoDaConfirmacao(alvo)}
                  </BotaoDaLista>
                </div>
              </div>
            )}
            <ListaDeContas contas={doMes} abreAlheias={todas} extra={extra} />
          </section>
        );
      })}
    </div>
  );
}
