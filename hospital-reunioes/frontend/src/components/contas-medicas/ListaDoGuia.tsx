"use client";

/**
 * A lista da Mesa de trabalho (issue #1952, PRD #1933): todas as Linhas da
 * conta por dia e setor, com a contagem de cada grupo. Cada Linha mostra o
 * estado, o verbo, o nome e o valor, e o clique a torna o Item da vez. A
 * marcada fica apagada. O cabeçalho de cada dia tem o "Faltou isto" e o
 * "Marcar o dia como feito". A lista rola sozinha, ao lado do Item da vez.
 *
 * O interruptor "Só o que falta" (issue #1957) esconde as Linhas marcadas e o
 * dia que fica sem nenhuma; a contagem do dia continua a do grupo inteiro.
 */

import { useRef } from "react";

import { COR_DO_REENVIO, ESTADO_MARCADO, ETIQUETA } from "@/components/contas-medicas/ItemDaVez";
import { CabecalhoDeGrupo } from "@/components/ui/CabecalhoDeGrupo";
import { Legenda } from "@/components/ui/Legenda";
import { useLarguraEnxuta } from "@/components/ui/ListaDeLinhas";
import { SeloDeSituacao } from "@/components/ui/SeloDeSituacao";
import { useVisualNovo } from "@/hooks/useVisualNovo";
import {
  type GrupoGuia,
  ROTULO_ACAO,
  ROTULO_ESTADO,
  ROTULO_REENVIO,
  faltaFazer,
  rotuloDoGrupo,
  valorComSinal,
} from "@/lib/contas-medicas/guia";
import { LEGENDA_DO_SO_O_QUE_FALTA } from "@/lib/contas-medicas/textos";

const COR_DO_ESTADO: Record<string, string> = {
  ABERTA: "bg-realce-suave text-primary",
  EM_VALIDACAO: "bg-aviso-fundo text-aviso-texto",
  DECIDIDA: "bg-aviso-fundo text-aviso-texto",
};

/** A linha no visual novo (`PLATAFORMA.md` 4.7): sem divisória, o fundo marca a da vez. */
const LINHA_DO_VISUAL_NOVO =
  "w-full rounded-(--raio) px-(--espaco-3) py-(--espaco-2) text-left flex flex-wrap items-center gap-x-2 gap-y-1 " +
  "transition-colors duration-(--tempo-hover) motion-reduce:transition-none";

interface Props {
  grupos: GrupoGuia[];
  idDaVez: string | null;
  concluida: boolean;
  ocupado: boolean;
  soOQueFalta: boolean;
  onAlternarSoOQueFalta: () => void;
  onEscolher: (linhaId: string) => void;
  onFaltouIsto: (dia: string) => void;
  onMarcarODia: (grupo: GrupoGuia) => void;
}

function contagem(n: number): string {
  return n === 1 ? "1 item" : `${n} itens`;
}

export function ListaDoGuia({
  grupos,
  idDaVez,
  concluida,
  ocupado,
  soOQueFalta,
  onAlternarSoOQueFalta,
  onEscolher,
  onFaltouIsto,
  onMarcarODia,
}: Props) {
  const visualNovo = useVisualNovo();
  const raiz = useRef<HTMLElement>(null);
  // Todos os selos da lista com a mesma largura, a do estado mais longo (`PLATAFORMA.md` 4.3).
  const larguraDoSelo = useLarguraEnxuta(
    grupos.flatMap((grupo) => grupo.linhas.map((linha) => ROTULO_ESTADO[linha.estado])),
    raiz,
  );
  return (
    <section
      ref={raiz}
      aria-label="Itens da conta"
      className="min-w-0 space-y-4 overflow-y-auto max-h-[60vh] lg:max-h-[calc(100vh-16rem)] pr-1"
    >
      <div>
        <button
          type="button"
          role="switch"
          aria-checked={soOQueFalta}
          onClick={onAlternarSoOQueFalta}
          className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600"
        >
          <span
            aria-hidden="true"
            className={`relative inline-flex h-4 w-7 shrink-0 rounded-pilula-baixa transition-colors ${
              soOQueFalta ? "bg-primary" : "bg-slate-300"
            }`}
          >
            <span
              className={`absolute top-0.5 h-3 w-3 rounded-pilula-baixa bg-white transition-all ${
                soOQueFalta ? "left-3.5" : "left-0.5"
              }`}
            />
          </span>
          Só o que falta
        </button>
        <Legenda className="text-xs">{LEGENDA_DO_SO_O_QUE_FALTA}</Legenda>
      </div>
      {grupos.map((grupo) => {
        const rotulo = rotuloDoGrupo(grupo);
        const visiveis = soOQueFalta ? grupo.linhas.filter(faltaFazer) : grupo.linhas;
        if (soOQueFalta && visiveis.length === 0) return null;
        return (
          <section key={rotulo} aria-label={rotulo} className="space-y-1.5">
            {visualNovo && (
              // O dia não é etapa: o cabeçalho de grupo fica neutro (`PLATAFORMA.md` 5.1).
              <CabecalhoDeGrupo titulo={rotulo} contador={grupo.linhas.length} />
            )}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              {!visualNovo && (
                <>
                  <h2 className="text-xs font-semibold uppercase tracking-[0.04em] text-slate-500">{rotulo}</h2>
                  <span className="text-xs text-slate-400">{contagem(grupo.linhas.length)}</span>
                </>
              )}
              <div className="ml-auto flex flex-wrap items-center gap-3">
                {grupo.data && (
                  <button
                    type="button"
                    onClick={() => onFaltouIsto(grupo.data as string)}
                    className="text-xs font-semibold text-primary hover:underline"
                  >
                    Faltou isto
                  </button>
                )}
                {!concluida && grupo.linhas.some((linha) => linha.estado === "ABERTA" && linha.acao !== "VALIDAR") && (
                  <button
                    type="button"
                    onClick={() => onMarcarODia(grupo)}
                    disabled={ocupado}
                    className="text-xs font-semibold text-primary hover:underline disabled:opacity-50"
                  >
                    Marcar o dia como feito
                  </button>
                )}
              </div>
            </div>
            <ul className="space-y-1">
              {visiveis.map((linha) => {
                const daVez = linha.id === idDaVez;
                const marcado = linha.acao === "VALIDAR" ? undefined : ESTADO_MARCADO[linha.estado];
                return (
                  <li key={linha.id} data-nivel={visualNovo ? 0 : undefined}>
                    <button
                      type="button"
                      aria-current={daVez ? "true" : undefined}
                      onClick={() => onEscolher(linha.id)}
                      className={
                        visualNovo
                          ? `${LINHA_DO_VISUAL_NOVO} ${daVez ? "bg-(--cor-superficie-selecionada)" : "hover:bg-(--cor-superficie-rebaixada)"} ${marcado ? "opacity-60" : ""}`
                          : `w-full rounded-lg border px-3 py-2 text-left flex flex-wrap items-center gap-x-2 gap-y-1 ${
                              daVez ? "border-primary bg-realce-suave" : "border-border bg-white hover:border-slate-300"
                            } ${marcado ? "opacity-60" : ""}`
                      }
                    >
                      {visualNovo ? (
                        // Um selo por linha, cinza: o item do Guia não tem prazo.
                        <SeloDeSituacao nivel={0} rotulo={ROTULO_ESTADO[linha.estado]} largura={larguraDoSelo} />
                      ) : (
                        <span className={`${ETIQUETA} ${marcado?.cor ?? COR_DO_ESTADO[linha.estado] ?? ""}`}>
                          {ROTULO_ESTADO[linha.estado]}
                        </span>
                      )}
                      <span className="text-xs font-semibold text-slate-500">{ROTULO_ACAO[linha.acao]}</span>
                      <span className="min-w-0 flex-1 break-words text-sm text-slate-800 normal-case">
                        {linha.descricao ?? linha.codigo ?? "Linha do guia"}
                      </span>
                      {linha.reenvio && (
                        <span className={`${ETIQUETA} ${COR_DO_REENVIO[linha.reenvio]}`}>
                          {ROTULO_REENVIO[linha.reenvio]}
                        </span>
                      )}
                      {linha.valor_diferenca != null && (
                        <span className="text-sm text-slate-600">{valorComSinal(linha.valor_diferenca)}</span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </section>
  );
}
