"use client";

// O Dashboard de Reuniões no visual novo (issue #2413, PRD #2342, ADR 0118):
// a faixa com a frase da conformidade e os quatro cartões com a variação da
// semana, o aviso que manda ao Início, as pílulas de Período, Setor e
// Responsável, as barras de Pendências abertas por setor, a Evolução semanal
// da conformidade e o Ranking de 90 dias (só para quem o servidor manda).
// Os números chegam prontos de `/api/pendencias/painel`; a tela só lê.

import Link from "next/link";
import type { CSSProperties } from "react";
import { CalendarDays, CircleAlert, CircleCheck, Clock, SlidersHorizontal } from "lucide-react";
import { useState } from "react";

import type { ListaDoCard } from "@/components/dashboard/KpiCards";
import type { LinhaDoRanking, SetorDosAtrasos } from "@/components/dashboard/RankingDeAtrasos";
import { Aviso } from "@/components/ui/Aviso";
import { Botao } from "@/components/ui/Botao";
import { FaixaDoTopo, type NumeroDoModulo } from "@/components/ui/FaixaDoTopo";
import { FiltroEmPilula } from "@/components/ui/FiltroEmPilula";
import { Tabela, type ColunaDaTabela } from "@/components/ui/Tabela";
import { useTelaEstreita } from "@/hooks/useTelaEstreita";
import {
  NO_PRAZO_MINIMO,
  OPCOES_DO_PERIODO,
  barrasPorSetor,
  fraseDoPainel,
  rankingPeloNoPrazo,
  variacoesDosCartoes,
  type CardsDoPainel,
  type PeriodoDoPainel,
  type SetorDoPainel,
} from "@/lib/dashboard/painelNovo";

/** Uma semana fotografada, com a conformidade daquela segunda (issue #2413). */
export interface SemanaComConformidade {
  semana: string;
  atrasadas: number;
  conformidade?: number | null;
}

export interface LinhaDoRankingComEntregas extends LinhaDoRanking {
  entregas?: number;
  no_prazo?: number | null;
}

export interface PainelNoVisualNovo {
  cards: CardsDoPainel;
  semana_anterior?: CardsDoPainel | null;
  por_setor: SetorDoPainel[];
  evolucao?: SemanaComConformidade[];
  atrasos_por_setor?: SetorDosAtrasos[] | null;
  ranking?: LinhaDoRankingComEntregas[] | null;
}

interface OpcaoDoFiltro {
  valor: string;
  texto: string;
}

interface DashboardNoVisualNovoProps {
  painel: PainelNoVisualNovo | null;
  periodo: PeriodoDoPainel;
  aoMudarPeriodo: (periodo: PeriodoDoPainel) => void;
  setores: readonly OpcaoDoFiltro[];
  setoresEscolhidos: readonly string[];
  aoMudarSetores: (setores: string[]) => void;
  responsaveis: readonly OpcaoDoFiltro[];
  responsaveisEscolhidos: readonly string[];
  aoMudarResponsaveis: (responsaveis: string[]) => void;
  aoAbrirLista: (lista: ListaDoCard) => void;
}

const ICONE = { size: 20, strokeWidth: 1.75 } as const;

function emDoisDigitos(numero: number): string {
  return String(numero).padStart(2, "0");
}

export function DashboardNoVisualNovo(props: DashboardNoVisualNovoProps) {
  const { painel } = props;
  const telaEstreita = useTelaEstreita();
  const [filtrosAbertos, setFiltrosAbertos] = useState(false);

  const anterior = painel?.semana_anterior ?? null;
  const variacoes = painel ? variacoesDosCartoes(painel.cards, anterior) : null;
  const cartoes: NumeroDoModulo[] | undefined =
    painel && variacoes
      ? [
          {
            rotulo: "Conformidade",
            valor: `${painel.cards.conformidade}%`,
            icone: <CircleCheck {...ICONE} />,
            variacao: variacoes.conformidade,
          },
          {
            rotulo: "Vencem em 3 dias",
            valor: emDoisDigitos(painel.cards.vencem_em_3_dias),
            icone: <Clock {...ICONE} />,
            href: "/pendencias?criticas=true",
            variacao: variacoes.vencem,
          },
          {
            rotulo: "Atas paradas",
            valor: emDoisDigitos(painel.cards.atas_paradas),
            icone: <CircleAlert {...ICONE} />,
            tom: painel.cards.atas_paradas > 0 ? "critico" : "neutro",
            aoClicar: () => props.aoAbrirLista("atas-paradas"),
            variacao: variacoes.paradas,
          },
          {
            rotulo: "Aguardam assinatura",
            valor: emDoisDigitos(painel.cards.aguardam_assinatura),
            icone: <CalendarDays {...ICONE} />,
            aoClicar: () => props.aoAbrirLista("aguardam-assinatura"),
            variacao: variacoes.assinatura,
          },
        ]
      : undefined;
  const filtrosLigados =
    props.periodo !== "todo" || props.setoresEscolhidos.length > 0 || props.responsaveisEscolhidos.length > 0;

  return (
    // A faixa vai de borda a borda da área de conteúdo, como no Início.
    <div data-dashboard-visual-novo="" className="-mx-4 -mt-4 md:-mx-8 md:-mt-8 flex min-w-0 flex-col">
      <FaixaDoTopo
        modulo="reunioes"
        sobre="Reuniões e metas"
        titulo="Dashboard"
        situacao={
          <span aria-live="polite">
            {painel ? fraseDoPainel(painel.cards, anterior, painel.por_setor) : "Carregando o painel"}
          </span>
        }
        cartoes={cartoes}
      />
      <div className="px-5 md:px-6 lg:px-8 pt-4 pb-10 min-w-0 flex flex-col gap-4">
        <Aviso estado="informacao">
          Este painel olha as Reuniões e os setores. O que depende de você está no{" "}
          <Link href="/inicio" className="underline underline-offset-4">
            Início
          </Link>
          .
        </Aviso>

        <div className="flex min-w-0 flex-wrap items-center gap-2">
          {telaEstreita ? (
            <Botao
              variante="contorno"
              aria-expanded={filtrosAbertos}
              aria-controls="filtros-do-painel"
              onClick={() => setFiltrosAbertos((antes) => !antes)}
              className="w-full"
            >
              <SlidersHorizontal aria-hidden="true" className="h-4 w-4 shrink-0" />
              {filtrosLigados ? "Filtros ligados" : "Filtros"}
            </Botao>
          ) : null}
          {!telaEstreita || filtrosAbertos ? (
            <div
              id="filtros-do-painel"
              role="group"
              aria-label="Filtros do painel"
              className="flex min-w-0 flex-wrap items-center gap-2"
            >
              <FiltroEmPilula
                rotulo="Período"
                opcoes={OPCOES_DO_PERIODO}
                valor={props.periodo}
                aoEscolher={(valor) => props.aoMudarPeriodo(valor as PeriodoDoPainel)}
              />
              <FiltroEmPilula
                rotulo="Setor"
                multiplo
                todos="Todos os setores"
                opcoes={props.setores}
                valores={props.setoresEscolhidos}
                aoMudar={props.aoMudarSetores}
              />
              <FiltroEmPilula
                rotulo="Responsável"
                multiplo
                todos="Todos"
                opcoes={props.responsaveis}
                valores={props.responsaveisEscolhidos}
                aoMudar={props.aoMudarResponsaveis}
              />
            </div>
          ) : null}
        </div>

        <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-3">
          <section aria-labelledby="titulo-por-setor" className="flex min-w-0 flex-col gap-4 lg:col-span-2" style={CARTAO}>
            <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-2">
              <h2 id="titulo-por-setor" style={TITULO}>
                Pendências abertas por setor
              </h2>
              <p style={LEGENDA}>Clique num setor para ver as Pendências dele</p>
            </div>
            <BarrasPorSetor
              porSetor={painel?.por_setor ?? []}
              atrasos={painel?.atrasos_por_setor ?? null}
              carregando={!painel}
            />
          </section>
          <section aria-labelledby="titulo-evolucao" className="flex min-w-0 flex-col gap-4 self-start" style={CARTAO}>
            <h2 id="titulo-evolucao" style={TITULO}>
              Evolução semanal
            </h2>
            <p style={LEGENDA}>Conformidade das últimas 8 semanas</p>
            <EvolucaoDaConformidade semanas={painel?.evolucao ?? []} carregando={!painel} />
          </section>
        </div>

        {painel?.ranking ? <RankingDoNoPrazo linhas={painel.ranking} /> : null}
      </div>
    </div>
  );
}

// ──────────────────────────────────────────
// As barras por setor
// ──────────────────────────────────────────

function dicaDoSetor(setor: string, atrasos: readonly SetorDosAtrasos[] | null): string | undefined {
  const linha = atrasos?.find((a) => a.setor === setor);
  if (!linha) return undefined;
  return (
    `Nos últimos 90 dias: ${linha.atrasos} atrasos, ${linha.repactuacoes_vencidas} repactuações depois do prazo, ` +
    `${linha.concluidas_com_atraso} concluídas com atraso, ${linha.reaberturas} reaberturas e ` +
    `${linha.rotinas_nao_cumpridas} rotinas não cumpridas.`
  );
}

function BarrasPorSetor({
  porSetor,
  atrasos,
  carregando,
}: {
  porSetor: readonly SetorDoPainel[];
  atrasos: readonly SetorDosAtrasos[] | null;
  carregando: boolean;
}) {
  if (carregando) return <p style={LEGENDA}>Carregando as Pendências</p>;
  const barras = barrasPorSetor(porSetor);
  if (barras.length === 0) return <p style={LEGENDA}>Nenhuma Pendência aberta nas Reuniões que você vê.</p>;
  const maior = Math.max(1, ...barras.map((b) => b.noPrazo + b.atrasadas));

  return (
    <>
      <ul aria-label="Pendências abertas por setor" className="flex min-w-0 flex-col gap-1">
        {barras.map((barra) => {
          const rotulo =
            barra.atrasadas > 0
              ? `${barra.atrasadas} ${barra.atrasadas === 1 ? "atrasada" : "atrasadas"}`
              : `${barra.noPrazo} no prazo`;
          return (
            <li key={barra.setor} data-setor={barra.setor} className="min-w-0">
              <Link
                href={`/pendencias?setor=${encodeURIComponent(barra.setor)}`}
                title={dicaDoSetor(barra.setor, atrasos)}
                aria-label={`${barra.setor}: ${barra.noPrazo} no prazo e ${barra.atrasadas} atrasadas`}
                className="grid min-w-0 items-center gap-x-3 gap-y-1 rounded-(--raio-pequeno) px-1.5 py-2 hover:bg-(--cor-superficie-rebaixada) grid-cols-[minmax(0,1fr)_auto] md:grid-cols-[10rem_minmax(0,1fr)_7rem]"
              >
                <span className="min-w-0 truncate" style={{ font: "var(--texto-corpo)", color: "var(--cor-texto)" }}>
                  {barra.setor}
                </span>
                <span
                  aria-hidden="true"
                  className="col-span-2 row-start-2 flex min-w-0 md:col-span-1 md:row-start-1 md:col-start-2"
                  style={{ height: "var(--espaco-2)" }}
                >
                  <span
                    data-parte="no-prazo"
                    data-valor={barra.noPrazo}
                    style={{
                      width: `${(barra.noPrazo / maior) * 100}%`,
                      background: "var(--cor-acao)",
                      borderRadius: barra.atrasadas ? "999px 0 0 999px" : "999px",
                    }}
                  />
                  <span
                    data-parte="atrasadas"
                    data-valor={barra.atrasadas}
                    style={{
                      width: `${(barra.atrasadas / maior) * 100}%`,
                      background: "var(--cor-critico-solido)",
                      borderRadius: barra.noPrazo ? "0 999px 999px 0" : "999px",
                    }}
                  />
                </span>
                <span
                  className="text-right"
                  style={{
                    font: "var(--texto-legenda)",
                    color: barra.atrasadas > 0 ? "var(--cor-critico-texto)" : "var(--cor-texto-secundario)",
                  }}
                >
                  {rotulo}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap gap-4" style={LEGENDA}>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" style={{ ...QUADRADO, background: "var(--cor-acao)" }} />
          No prazo
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" style={{ ...QUADRADO, background: "var(--cor-critico-solido)" }} />
          Atrasadas
        </span>
      </div>
    </>
  );
}

// ──────────────────────────────────────────
// A Evolução semanal
// ──────────────────────────────────────────

function diaEMes(semana: string): string {
  const [, mes, dia] = semana.split("-");
  return `${dia}/${mes}`;
}

/** A linha com área da conformidade, só das semanas fotografadas (nada é recalculado do passado). */
function EvolucaoDaConformidade({
  semanas,
  carregando,
}: {
  semanas: readonly SemanaComConformidade[];
  carregando: boolean;
}) {
  if (carregando) return <p style={LEGENDA}>Carregando a evolução</p>;
  const pontos = semanas.filter((s): s is SemanaComConformidade & { conformidade: number } =>
    typeof s.conformidade === "number",
  );
  if (pontos.length === 0) {
    return (
      <p style={LEGENDA}>
        A evolução começa a contar na próxima segunda, quando os números da semana forem guardados.
      </p>
    );
  }
  const largura = 100;
  const altura = 40;
  const passo = pontos.length > 1 ? largura / (pontos.length - 1) : 0;
  const xy = pontos.map((p, i) => [pontos.length > 1 ? i * passo : largura / 2, altura - (p.conformidade / 100) * altura]);
  const linha = xy.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(" ");
  const area = `0,${altura} ${linha} ${largura},${altura}`;
  const primeiro = pontos[0];
  const ultimo = pontos[pontos.length - 1];

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <svg
        viewBox={`0 0 ${largura} ${altura}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={`Conformidade de ${primeiro.conformidade}% a ${ultimo.conformidade}% nas semanas fotografadas`}
        style={{ width: "100%", height: "120px", display: "block" }}
      >
        <polygon points={area} style={{ fill: "var(--azul-50)" }} />
        <polyline
          points={linha}
          vectorEffect="non-scaling-stroke"
          style={{ fill: "none", stroke: "var(--cor-acao)", strokeWidth: 2 }}
        />
      </svg>
      <ul aria-label="Conformidade por semana" className="sr-only">
        {pontos.map((p) => (
          <li key={p.semana}>{`Semana de ${diaEMes(p.semana)}: ${p.conformidade}%`}</li>
        ))}
      </ul>
      <div className="flex justify-between" style={LEGENDA}>
        <span>{primeiro.conformidade}%</span>
        <span>hoje {ultimo.conformidade}%</span>
      </div>
    </div>
  );
}

// ──────────────────────────────────────────
// O Ranking de 90 dias
// ──────────────────────────────────────────

interface LinhaNumerada extends LinhaDoRankingComEntregas {
  posicao: number;
}

const COLUNAS_DO_RANKING: readonly ColunaDaTabela<LinhaNumerada>[] = [
  { chave: "posicao", titulo: "#", tipo: "numero", celula: (l) => l.posicao },
  { chave: "pessoa", titulo: "Pessoa", celula: (l) => l.nome ?? "Sem nome" },
  { chave: "setor", titulo: "Setor", celula: (l) => l.setor },
  {
    chave: "no-prazo",
    titulo: "No prazo",
    celula: (l) =>
      typeof l.no_prazo === "number" ? (
        <span data-no-prazo={l.no_prazo} className="flex min-w-0 items-center gap-3">
          <span
            aria-hidden="true"
            className="flex min-w-16 flex-1 overflow-hidden"
            style={{ height: "var(--espaco-2)", borderRadius: "999px", background: "var(--azul-100)" }}
          >
            <span
              data-abaixo-do-minimo={l.no_prazo < NO_PRAZO_MINIMO ? "" : undefined}
              style={{
                width: `${l.no_prazo}%`,
                borderRadius: "999px",
                background: l.no_prazo < NO_PRAZO_MINIMO ? "var(--cor-critico-solido)" : "var(--cor-acao)",
              }}
            />
          </span>
          <span style={{ fontVariantNumeric: "tabular-nums" }}>{l.no_prazo}%</span>
        </span>
      ) : (
        <span style={{ color: "var(--cor-texto-secundario)" }}>Sem entrega</span>
      ),
  },
  { chave: "entregas", titulo: "Entregas", tipo: "numero", celula: (l) => l.entregas ?? 0 },
];

function RankingDoNoPrazo({ linhas }: { linhas: readonly LinhaDoRankingComEntregas[] }) {
  const numeradas = rankingPeloNoPrazo(linhas).map((linha, i) => ({ ...linha, posicao: i + 1 }));
  return (
    <section aria-labelledby="titulo-ranking" className="flex min-w-0 flex-col gap-4" style={CARTAO}>
      <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-2">
        <h2 id="titulo-ranking" style={TITULO}>
          Ranking de 90 dias
        </h2>
        <p style={LEGENDA}>Só o Super admin vê esta tabela</p>
      </div>
      {numeradas.length === 0 ? (
        <p style={LEGENDA}>Ninguém entregou Pendência nos últimos 90 dias.</p>
      ) : (
        <Tabela
          legenda="Ranking de 90 dias"
          colunas={COLUNAS_DO_RANKING}
          linhas={numeradas}
          chaveDaLinha={(linha) => linha.responsavel_id}
        />
      )}
    </section>
  );
}

const CARTAO: CSSProperties = {
  padding: "var(--espaco-5)",
  border: "var(--espessura-borda) solid var(--cor-borda)",
  borderRadius: "var(--raio)",
  background: "var(--cor-superficie)",
};

const TITULO: CSSProperties = {
  margin: 0,
  minWidth: 0,
  font: "var(--texto-titulo-secao)",
  textTransform: "uppercase",
  letterSpacing: "var(--entreletra-caixa-alta)",
  color: "var(--cor-texto)",
};

const LEGENDA: CSSProperties = { margin: 0, font: "var(--texto-legenda)", color: "var(--cor-texto-secundario)" };

const QUADRADO: CSSProperties = {
  display: "inline-block",
  width: "10px",
  height: "10px",
  borderRadius: "2px",
};
