"use client";

/**
 * Avaliações do QR igual à referência (issue #2407, PRD #2342): o topo do
 * módulo com a aba Avaliações marcada, o filtro Período, os quatro números,
 * as barras Por nota e Por ponto de escuta (o clique no ponto filtra a lista
 * e rola até ela) e o cartão da lista com Mostrar, Ponto e Nota.
 *
 * Fora da referência, e por isso fora desta tela com a chave ligada: os
 * gráficos por turno, por dia da semana e a evolução semanal, e o "% que
 * pediu retorno".
 *
 * A página continua dona da leitura e das ações de cada nota; aqui só se
 * desenha, e cada nota da lista é a que a página já monta.
 */

import { useRef, type CSSProperties, type ReactNode } from "react";

import { Aviso } from "@/components/ui/Aviso";
import { BarraDeProgresso } from "@/components/ui/BarraDeProgresso";
import { CartaoDeNumero } from "@/components/ui/CartaoDeNumero";
import { FiltroEmPilula } from "@/components/ui/FiltroEmPilula";
import {
  PERIODOS_DA_ABA,
  formatarMedia,
  formatarPorcentagem,
  type FiltrosDaLista,
  type NumerosDaAba,
  type PaginaDaLista,
  type PeriodoDaAba,
} from "@/lib/ouvidoria/avaliacoes";
import { doisAlgarismos } from "@/lib/ouvidoria/modulo";

import { CARTAO_BRANCO, MARGEM_DA_GRADE, TopoDaOuvidoria } from "./TopoDaOuvidoria";

/** A contagem de cada nota no período, de 5 a 1 (issue #2407). */
export interface ContagemDaNota {
  nota: number;
  volume: number;
}

type Mostrar = "todas" | "comentario" | "revisar";

interface AvaliacoesNoVisualNovoProps {
  perfil: string | null | undefined;
  numeros: (NumerosDaAba & { por_nota?: ContagemDaNota[] }) | null;
  lista: PaginaDaLista | null;
  filtros: FiltrosDaLista;
  aoMudar: (mudanca: Partial<FiltrosDaLista>) => void;
  erro: string | null;
  /** As notas da lista, como a página já as monta (com Converter e Arquivar). */
  itens: ReactNode;
  /** A paginação, quando há mais de uma página. */
  paginacao: ReactNode;
}

const DIAS: Record<PeriodoDaAba, string> = {
  "7d": "nos últimos 7 dias",
  "30d": "nos últimos 30 dias",
  "90d": "nos últimos 90 dias",
  "365d": "nos últimos 12 meses",
  tudo: "em todo o histórico",
};

/** "Nota média 4,2 nos últimos 30 dias. Notas 1 e 2 com comentário entram em Para revisar." */
export function situacaoDasAvaliacoes(media: number | null, periodo: PeriodoDaAba): string {
  const regra = "Notas 1 e 2 com comentário entram em Para revisar.";
  if (media === null) return `Nenhuma avaliação ${DIAS[periodo]}. ${regra}`;
  return `Nota média ${formatarMedia(media)} ${DIAS[periodo]}. ${regra}`;
}

function mostrarDosFiltros(filtros: FiltrosDaLista): Mostrar {
  if (filtros.paraRevisar) return "revisar";
  if (filtros.comComentario) return "comentario";
  return "todas";
}

function corDaNota(nota: number): string {
  if (nota <= 2) return "var(--cor-critico-solido)";
  if (nota >= 4) return "var(--cor-sucesso-solido)";
  return "var(--cor-acao)";
}

export function AvaliacoesNoVisualNovo({
  perfil,
  numeros,
  lista,
  filtros,
  aoMudar,
  erro,
  itens,
  paginacao,
}: AvaliacoesNoVisualNovoProps) {
  const ancoraDaLista = useRef<HTMLElement>(null);
  const indicadores = numeros?.indicadores ?? null;
  const pontos = (numeros?.por_ponto ?? []).filter((p) => p.ponto_id);
  const porNota = numeros?.por_nota ?? [];
  const maiorNota = Math.max(1, ...porNota.map((n) => n.volume));
  const paraRevisar = lista?.para_revisar_total ?? null;

  function escolherOPonto(pontoId: string) {
    aoMudar({ pontoId: filtros.pontoId === pontoId ? "" : pontoId });
    ancoraDaLista.current?.scrollIntoView?.({ behavior: "smooth", block: "start" });
  }

  return (
    <div data-avaliacoes-da-ouvidoria="" className="min-w-0">
      <TopoDaOuvidoria
        aba="avaliacoes"
        perfil={perfil}
        titulo="Avaliações do QR"
        situacao={
          indicadores ? situacaoDasAvaliacoes(indicadores.nota_media, filtros.periodo) : "Carregando as avaliações"
        }
      />
      <div className={`${MARGEM_DA_GRADE} py-(--espaco-6) flex flex-col gap-(--espaco-4) min-w-0`}>
        <div role="group" aria-label="Período" className="flex flex-wrap gap-(--espaco-2)">
          <FiltroEmPilula
            rotulo="Período"
            opcoes={PERIODOS_DA_ABA.map((p) => ({ valor: p.valor, texto: p.rotulo }))}
            valor={filtros.periodo}
            aoEscolher={(valor) => aoMudar({ periodo: valor as PeriodoDaAba })}
          />
        </div>

        {erro ? (
          <Aviso estado="critico" titulo="Algo não carregou">
            {erro}
          </Aviso>
        ) : null}

        <div data-numeros-das-avaliacoes="" className="grid grid-cols-2 gap-(--espaco-3) lg:grid-cols-4">
          <CartaoDeNumero rotulo="Avaliações" valor={indicadores ? doisAlgarismos(indicadores.volume) : "-"} />
          <CartaoDeNumero rotulo="Nota média" valor={indicadores ? formatarMedia(indicadores.nota_media) : "-"} />
          <CartaoDeNumero
            rotulo="Notas 4 e 5"
            valor={
              <span style={{ color: "var(--cor-sucesso-texto)" }}>
                {indicadores ? formatarPorcentagem(indicadores.pct_4_e_5) : "-"}
              </span>
            }
          />
          <CartaoDeNumero
            rotulo="Para revisar"
            valor={paraRevisar === null ? "-" : doisAlgarismos(paraRevisar)}
            tom={(paraRevisar ?? 0) > 0 ? "critico" : "neutro"}
            aoClicar={() => aoMudar({ paraRevisar: true, comComentario: false })}
          />
        </div>

        <div className="grid gap-(--espaco-4) lg:grid-cols-2 min-w-0">
          <section data-bloco-das-avaliacoes="Por nota" style={CARTAO_BRANCO} className="flex flex-col gap-(--espaco-3) min-w-0">
            <h2 style={TITULO_DO_BLOCO}>Por nota</h2>
            <ul className="flex flex-col gap-(--espaco-2)" style={LISTA_LIMPA}>
              {porNota.map(({ nota, volume }) => (
                <li key={nota} data-nota={nota} className="grid grid-cols-[72px_1fr_40px] items-center gap-(--espaco-3)">
                  <span aria-label={`${nota} estrelas`} style={{ color: "var(--cor-dourado-vivo)", letterSpacing: "1px" }}>
                    {"★".repeat(nota)}
                  </span>
                  <span
                    aria-hidden
                    style={{ height: "8px", borderRadius: "var(--raio)", background: "var(--cor-superficie-rebaixada)" }}
                  >
                    <span
                      data-barra-da-nota=""
                      style={{
                        display: "block",
                        height: "100%",
                        width: `${(volume / maiorNota) * 100}%`,
                        borderRadius: "var(--raio)",
                        background: corDaNota(nota),
                      }}
                    />
                  </span>
                  <span style={{ ...LEGENDA, textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{volume}</span>
                </li>
              ))}
            </ul>
          </section>

          <section
            data-bloco-das-avaliacoes="Por ponto de escuta"
            style={CARTAO_BRANCO}
            className="flex flex-col gap-(--espaco-3) min-w-0"
          >
            <h2 style={TITULO_DO_BLOCO}>Por ponto de escuta</h2>
            {pontos.length === 0 ? (
              <p style={LEGENDA}>Nenhum ponto avaliado no período.</p>
            ) : (
              <ul className="flex flex-col gap-(--espaco-2)" style={LISTA_LIMPA}>
                {pontos.map((ponto) => (
                  <li key={ponto.ponto_id}>
                    <button
                      type="button"
                      aria-pressed={filtros.pontoId === ponto.ponto_id}
                      onClick={() => escolherOPonto(ponto.ponto_id!)}
                      className="grid w-full grid-cols-[minmax(0,1fr)_minmax(0,1fr)_48px] items-center gap-(--espaco-3) cursor-pointer border-0 bg-transparent p-(--espaco-1) text-left rounded-(--raio) hover:bg-(--cor-superficie-rebaixada)"
                    >
                      <span className="truncate">{ponto.nome}</span>
                      <BarraDeProgresso
                        rotulo={`${ponto.nome}: nota média`}
                        valor={ponto.nota_media ?? 0}
                        maximo={5}
                        tom={(ponto.nota_media ?? 0) < 3 ? "critico" : "acao"}
                      />
                      <span style={{ ...LEGENDA, textAlign: "right" }}>{formatarMedia(ponto.nota_media)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <section
          ref={ancoraDaLista}
          data-lista-das-avaliacoes=""
          style={CARTAO_BRANCO}
          className="flex flex-col gap-(--espaco-3) min-w-0"
        >
          <div role="group" aria-label="Filtros da lista" className="flex flex-wrap gap-(--espaco-2)">
            <FiltroEmPilula
              rotulo="Mostrar"
              opcoes={[
                { valor: "todas", texto: "Todas" },
                { valor: "comentario", texto: "Só com comentário" },
                { valor: "revisar", texto: `Para revisar${paraRevisar === null ? "" : ` (${paraRevisar})`}` },
              ]}
              valor={mostrarDosFiltros(filtros)}
              aoEscolher={(valor) =>
                aoMudar({ comComentario: valor === "comentario", paraRevisar: valor === "revisar" })
              }
            />
            <FiltroEmPilula
              rotulo="Ponto"
              opcoes={[{ valor: "", texto: "Todos" }, ...pontos.map((p) => ({ valor: p.ponto_id!, texto: p.nome }))]}
              valor={filtros.pontoId}
              aoEscolher={(valor) => aoMudar({ pontoId: valor })}
            />
            <FiltroEmPilula
              rotulo="Nota"
              opcoes={[
                { valor: "", texto: "Todas" },
                ...[5, 4, 3, 2, 1].map((n) => ({ valor: String(n), texto: `${n} ${n === 1 ? "estrela" : "estrelas"}` })),
              ]}
              valor={filtros.nota}
              aoEscolher={(valor) => aoMudar({ nota: valor })}
            />
          </div>
          {!lista ? (
            <p style={LEGENDA}>Carregando as avaliações...</p>
          ) : lista.itens.length === 0 ? (
            <p style={LEGENDA}>
              Nenhuma nota com esses filtros no período. As notas do QR aparecem aqui assim que alguém avalia.
            </p>
          ) : (
            itens
          )}
          {paginacao}
        </section>
      </div>
    </div>
  );
}

const TITULO_DO_BLOCO: CSSProperties = {
  margin: 0,
  font: "var(--texto-titulo-secao)",
  textTransform: "uppercase",
  letterSpacing: "var(--entreletra-caixa-alta)",
  color: "var(--cor-texto-titulo)",
};

const LEGENDA: CSSProperties = {
  margin: 0,
  font: "var(--texto-legenda)",
  color: "var(--cor-texto-secundario)",
};

const LISTA_LIMPA: CSSProperties = { margin: 0, padding: 0, listStyle: "none" };
