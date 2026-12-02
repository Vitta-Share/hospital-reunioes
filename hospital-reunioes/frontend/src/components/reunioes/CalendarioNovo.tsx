"use client";

// O Calendário de Reuniões no design system (issue #2413, PRD #2342, ADR 0118,
// `PLATAFORMA.md` 4.17). A página guarda o estado (período, visão, eventos,
// filtros) e o caminho antigo; este componente desenha o visual novo, atrás da
// chave: a faixa do topo, o controle encaixado Mês · Semana · Lista, a grade
// com o evento na cor do papel de quem vê, a Semana com as horas e a Lista com
// a linha do design system.

import { useState, type CSSProperties, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Plus, SlidersHorizontal, Trash2, Upload } from "lucide-react";

import { Abas } from "@/components/ui/Abas";
import { Aviso } from "@/components/ui/Aviso";
import { Botao } from "@/components/ui/Botao";
import { FaixaDoTopo } from "@/components/ui/FaixaDoTopo";
import { ListaDeLinhas, type GrupoDaLista } from "@/components/ui/ListaDeLinhas";
import { useToast } from "@/components/ui/Toast";
import { useTelaEstreita } from "@/hooks/useTelaEstreita";
import {
  COR_DO_PAPEL,
  PAPEIS_DA_LEGENDA,
  ataFechada,
  gruposDaAgenda,
  papelDoEvento,
  seloDaReuniao,
  type EventoCalendario,
} from "@/lib/reunioes/calendario";

export type VisaoDoCalendario = "month" | "week" | "list";

const ABAS_DA_VISAO = [
  { id: "month", rotulo: "Mês" },
  { id: "week", rotulo: "Semana" },
  { id: "list", rotulo: "Lista" },
] as const;

const DIAS_DA_SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

/** As horas da Semana, das 07:00 às 19:00. */
const HORAS_DA_SEMANA = Array.from({ length: 13 }, (_, i) => i + 7);

/** Quantos eventos o dia do mês mostra antes do "mais". */
const EVENTOS_POR_DIA = 3;

function chaveDoDia(data: Date): string {
  return `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, "0")}-${String(data.getDate()).padStart(2, "0")}`;
}

function hora(evento: EventoCalendario): string {
  return evento.hora_inicio ? evento.hora_inicio.substring(0, 5) : "";
}

function tituloDoEvento(evento: EventoCalendario): string {
  return evento.titulo || evento.tipo || "Reunião";
}

/** "12/11" a partir de "2026-11-12". */
function diaCurto(data: string): string {
  const [, mes, dia] = data.split("-");
  return `${dia}/${mes}`;
}

function horaDoEvento(evento: EventoCalendario): number {
  return evento.hora_inicio ? parseInt(evento.hora_inicio.split(":")[0], 10) : 0;
}

export interface CalendarioNovoProps {
  /** Os eventos do período, já com o filtro de facilitador. */
  eventos: readonly EventoCalendario[];
  carregando: boolean;
  /** O `id` de quem está vendo, para o papel; `null` enquanto o perfil carrega. */
  idDeQuemVe: string | null;
  /** O dia de hoje, em `AAAA-MM-DD`. */
  hoje: string;
  visao: VisaoDoCalendario;
  aoTrocarVisao: (visao: VisaoDoCalendario) => void;
  /** "Novembro de 2026" ou "8-14 de Novembro 2026". */
  periodo: string;
  aoVoltar: () => void;
  aoAvancar: () => void;
  aoIrParaHoje: () => void;
  /** A grade do mês, com `null` nos dias de fora. */
  gradeDoMes: readonly (Date | null)[];
  diasDaSemana: readonly Date[];
  /** O link de volta de cada reunião, para o detalhe devolver ao mesmo período. */
  linkDaReuniao: (evento: EventoCalendario) => string;
  aoAbrirReuniao: (evento: EventoCalendario) => void;
  /** Sem o perfil a tela não sabe quem agenda, e os gestos de criar não respondem. */
  podeAgendar: boolean;
  aoAgendar: (data: Date, hora?: string) => void;
  aoImportar: () => void;
  /** O aviso de sucesso da última ação. */
  aviso: string | null;
  /** Os campos de filtro, montados pela página. */
  filtros: ReactNode;
  filtrosAtivos: boolean;
  aoDesmarcar: (id: string) => void;
  aoExcluirSerie: () => void;
}

export function CalendarioNovo(props: CalendarioNovoProps) {
  const { eventos, carregando, visao, hoje } = props;
  const telaEstreita = useTelaEstreita();
  // Os filtros no celular ficam atrás do botão "Filtros" (`PLATAFORMA.md` 5.1).
  const [filtrosAbertos, setFiltrosAbertos] = useState(false);
  const filtrosVisiveis = !telaEstreita || filtrosAbertos;

  const parados = eventos.filter((e) => papelDoEvento(e, props.idDeQuemVe, hoje) === "precisa").length;
  const situacao = carregando
    ? "Carregando reuniões"
    : `${eventos.length} ${eventos.length === 1 ? "reunião" : "reuniões"} no período · ${parados} com ata parada`;

  return (
    <div data-calendario-de-reunioes="" className="min-w-0">
      <FaixaDoTopo
        modulo="reunioes"
        titulo="Calendário"
        situacao={situacao}
        acao={
          <>
            <Botao
              variante="cheio"
              data-variante="cheio"
              desabilitado={!props.podeAgendar}
              onClick={() => props.aoAgendar(new Date())}
              className="max-md:flex-1"
            >
              <Plus aria-hidden="true" className="w-4 h-4 shrink-0" />
              Agendar reunião
            </Botao>
            <Botao variante="contorno" data-variante="contorno" onClick={props.aoImportar} className="max-md:flex-1">
              <Upload aria-hidden="true" className="w-4 h-4 shrink-0" />
              Importar transcrição
            </Botao>
          </>
        }
      />

      <div className="px-5 md:px-6 lg:px-8 py-(--espaco-6) flex flex-col gap-(--espaco-4) min-w-0">
        {props.aviso && (
          <Aviso estado="sucesso" titulo="Feito">
            {props.aviso}
          </Aviso>
        )}

        <div className="flex flex-wrap items-center gap-(--espaco-2) min-w-0">
          {telaEstreita && (
            <Botao
              variante="contorno"
              data-variante="contorno"
              aria-expanded={filtrosAbertos}
              aria-controls="filtros-do-calendario"
              onClick={() => setFiltrosAbertos((antes) => !antes)}
            >
              <SlidersHorizontal aria-hidden="true" className="w-4 h-4 shrink-0" />
              {props.filtrosAtivos ? "Filtros ligados" : "Filtros"}
            </Botao>
          )}
          {filtrosVisiveis && (
            <div
              id="filtros-do-calendario"
              role="group"
              aria-label="Filtros do calendário"
              className="grid w-full grid-cols-1 items-end gap-(--espaco-4) md:grid-cols-3 lg:grid-cols-4 min-w-0"
            >
              {props.filtros}
            </div>
          )}
        </div>

        <section
          aria-label="Reuniões do período"
          className="flex flex-col gap-(--espaco-4) min-w-0"
          style={CARTAO}
        >
          <div className="flex flex-wrap items-center justify-between gap-(--espaco-3) min-w-0">
            <div className="flex items-center gap-(--espaco-2) min-w-0">
              <Botao variante="contorno" data-variante="contorno" aria-label="Período anterior" onClick={props.aoVoltar}>
                <ChevronLeft aria-hidden="true" className="w-4 h-4 shrink-0" />
              </Botao>
              <Botao variante="contorno" data-variante="contorno" onClick={props.aoIrParaHoje}>
                Hoje
              </Botao>
              <Botao variante="contorno" data-variante="contorno" aria-label="Próximo período" onClick={props.aoAvancar}>
                <ChevronRight aria-hidden="true" className="w-4 h-4 shrink-0" />
              </Botao>
              <h2 style={TITULO_DO_PERIODO}>{props.periodo}</h2>
            </div>
            <Abas
              rotulo="Visão do calendário"
              variante="encaixada"
              abas={ABAS_DA_VISAO}
              ativa={visao}
              aoTrocar={(id) => props.aoTrocarVisao(id as VisaoDoCalendario)}
              idDoPainel="painel-do-calendario"
            />
          </div>

          <div id="painel-do-calendario" role="tabpanel" aria-labelledby={`aba-${visao}`} className="min-w-0">
            {visao === "month" ? (
              <GradeDoMes {...props} telaEstreita={telaEstreita} />
            ) : visao === "week" ? (
              <GradeDaSemana {...props} telaEstreita={telaEstreita} />
            ) : (
              <ListaDaAgenda {...props} />
            )}
          </div>

          <Legenda visao={visao} />
        </section>
      </div>
    </div>
  );
}

const CARTAO: CSSProperties = {
  padding: "var(--espaco-4)",
  border: "var(--espessura-borda) solid var(--cor-borda)",
  borderRadius: "var(--raio)",
  background: "var(--cor-superficie)",
};

const TITULO_DO_PERIODO: CSSProperties = {
  margin: 0,
  minWidth: 0,
  font: "var(--texto-titulo-secao)",
  textTransform: "uppercase",
  letterSpacing: "var(--entreletra-caixa-alta)",
  color: "var(--cor-texto)",
};

function Legenda({ visao }: { visao: VisaoDoCalendario }) {
  return (
    <div className="flex flex-wrap items-center gap-x-(--espaco-4) gap-y-(--espaco-2)" style={LEGENDA}>
      {visao !== "list" && (
        <ul aria-label="Legenda do calendário" className="contents">
          {PAPEIS_DA_LEGENDA.map(({ papel, rotulo }) => (
            <li key={papel} className="inline-flex items-center gap-(--espaco-2)">
              <i
                data-papel={papel}
                aria-hidden="true"
                style={{
                  display: "inline-block",
                  width: "12px",
                  height: "12px",
                  borderRadius: "var(--raio-caixa-selecao)",
                  background: COR_DO_PAPEL[papel].fundo,
                  border: papel === "encerrada" ? "var(--espessura-borda) solid var(--cinza-300)" : undefined,
                }}
              />
              {rotulo}
            </li>
          ))}
        </ul>
      )}
      <span>
        {visao === "list"
          ? "Abra uma reunião para ver a pauta, a ata e as pendências."
          : "Clique numa reunião para ver a pauta e as pendências. Clique num dia para agendar."}
      </span>
    </div>
  );
}

const LEGENDA: CSSProperties = { font: "var(--texto-legenda)", color: "var(--cor-texto-secundario)" };

// ──────────────────────────────────────────
// O evento da grade
// ──────────────────────────────────────────

/** Desmarcar é só da reunião programada ou parada no erro (#65). */
function podeDesmarcar(evento: EventoCalendario): boolean {
  return evento.status_ata === "PROGRAMADA" || evento.status_ata === "ERRO";
}

function useDesmarcar(evento: EventoCalendario, aoDesmarcar: (id: string) => void) {
  const { toast } = useToast();
  const [confirmando, setConfirmando] = useState(false);
  const [desmarcando, setDesmarcando] = useState(false);

  async function desmarcar() {
    if (!podeDesmarcar(evento)) {
      toast("Essa reunião não pode ser desmarcada", "warning");
      return;
    }
    if (!confirmando) {
      setConfirmando(true);
      setTimeout(() => setConfirmando(false), 3000);
      return;
    }
    setDesmarcando(true);
    try {
      const { createClient } = await import("@/lib/supabase/client");
      const {
        data: { session },
      } = await createClient().auth.getSession();
      const token = session?.access_token;
      const res = await fetch(`/api/reunioes/${evento.id_reuniao}`, {
        method: "DELETE",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error("Falha ao desmarcar");
      aoDesmarcar(evento.id_reuniao);
    } catch {
      toast("Não foi possível desmarcar a reunião", "error");
      setDesmarcando(false);
      setConfirmando(false);
    }
  }

  return { confirmando, desmarcando, desmarcar };
}

interface EventoDaGradeProps {
  evento: EventoCalendario;
  idDeQuemVe: string | null;
  hoje: string;
  href: string;
  /** No celular o mês mostra só a marca do evento (`PLATAFORMA.md` 4.17). */
  soMarca: boolean;
  aoDesmarcar: (id: string) => void;
}

/**
 * Um evento da grade: até duas linhas, 12/16, raio de 8 px, na cor do papel
 * de quem vê, exposto em `data-papel`. A lixeira desmarca com dois cliques.
 */
function EventoDaGrade({ evento, idDeQuemVe, hoje, href, soMarca, aoDesmarcar }: EventoDaGradeProps) {
  const papel = papelDoEvento(evento, idDeQuemVe, hoje);
  const { fundo, texto } = COR_DO_PAPEL[papel];
  const titulo = tituloDoEvento(evento);
  const quando = hora(evento);
  const { confirmando, desmarcando, desmarcar } = useDesmarcar(evento, aoDesmarcar);
  const descricao = `${quando ? `${quando} ` : ""}${titulo}`;

  if (soMarca) {
    return (
      <a
        href={href}
        data-papel={papel}
        aria-label={descricao}
        title={descricao}
        onClick={(e) => e.stopPropagation()}
        style={{
          display: "block",
          height: "8px",
          borderRadius: "var(--raio-caixa-selecao)",
          background: papel === "encerrada" ? "var(--cinza-300)" : fundo,
        }}
      />
    );
  }

  const fechada = ataFechada(evento);
  return (
    <div className="group/evento relative min-w-0">
      <a
        href={href}
        data-papel={papel}
        title={descricao}
        onClick={(e) => e.stopPropagation()}
        className="hover:underline"
        style={{
          display: "-webkit-box",
          WebkitLineClamp: 2,
          WebkitBoxOrient: "vertical",
          overflow: "hidden",
          padding: papel === "encerrada" ? "var(--espaco-1) 0" : "var(--espaco-1) var(--espaco-2)",
          paddingRight: fechada ? undefined : "var(--espaco-6)",
          borderRadius: "var(--raio-pequeno)",
          font: "var(--texto-rotulo)",
          letterSpacing: 0,
          background: fundo,
          color: texto,
          textDecorationColor: "currentColor",
        }}
      >
        {quando && <span style={{ fontVariantNumeric: "tabular-nums" }}>{quando} </span>}
        <span>{titulo}</span>
      </a>
      {!fechada && (
        <button
          type="button"
          aria-label={confirmando ? `Confirmar: desmarcar ${titulo}` : `Desmarcar ${titulo}`}
          title={confirmando ? "Clique de novo para confirmar" : "Desmarcar reunião"}
          disabled={desmarcando}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            void desmarcar();
          }}
          className={
            "absolute right-0 top-0 inline-flex items-center justify-center cursor-pointer " +
            (confirmando
              ? ""
              : "opacity-60 group-hover/evento:opacity-100 hover:text-(--cor-critico-texto) focus-visible:opacity-100")
          }
          style={{
            width: "var(--espaco-6)",
            height: "var(--espaco-6)",
            borderRadius: "var(--raio-pequeno)",
            background: confirmando ? "var(--cor-critico-solido)" : "transparent",
            color: confirmando ? "var(--cor-critico-sobre-solido)" : texto,
          }}
        >
          <Trash2 aria-hidden="true" className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}

// ──────────────────────────────────────────
// Mês
// ──────────────────────────────────────────

function eventosPorDia(eventos: readonly EventoCalendario[]): Record<string, EventoCalendario[]> {
  return [...eventos]
    .sort((a, b) => (a.hora_inicio ?? "99").localeCompare(b.hora_inicio ?? "99"))
    .reduce<Record<string, EventoCalendario[]>>((acc, ev) => {
      (acc[ev.data] ??= []).push(ev);
      return acc;
    }, {});
}

const GRADE: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(7, minmax(0, 1fr))",
  border: "var(--espessura-borda) solid var(--cinza-200)",
  borderRadius: "var(--raio)",
  overflow: "hidden",
  background: "var(--cor-superficie)",
};

const DIA_DA_SEMANA: CSSProperties = {
  padding: "var(--espaco-2)",
  textAlign: "left",
  font: "var(--texto-rotulo)",
  textTransform: "uppercase",
  letterSpacing: "var(--entreletra-caixa-alta)",
  color: "var(--cor-texto-secundario)",
  background: "var(--cinza-50)",
  borderBottom: "var(--espessura-borda) solid var(--cinza-200)",
};

/** O número do dia: caixa de 24 px, na cor de ação quando é hoje. */
function NumeroDoDia({ data, hoje, fora }: { data: Date; hoje: boolean; fora?: boolean }) {
  return (
    <span
      data-hoje={hoje ? "" : undefined}
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        alignSelf: "flex-start",
        minWidth: "var(--espaco-6)",
        height: "var(--espaco-6)",
        padding: "0 var(--espaco-1)",
        borderRadius: "var(--raio-pequeno)",
        font: "var(--texto-rotulo)",
        fontVariantNumeric: "tabular-nums",
        background: hoje ? "var(--cor-acao)" : "transparent",
        color: hoje ? "var(--cor-texto-sobre-cor)" : fora ? "var(--cinza-400)" : "var(--cor-texto-secundario)",
      }}
    >
      {data.getDate()}
    </span>
  );
}

function GradeDoMes(props: CalendarioNovoProps & { telaEstreita: boolean }) {
  const { gradeDoMes, hoje, telaEstreita } = props;
  const porDia = eventosPorDia(props.eventos);
  const [abertos, setAbertos] = useState<Record<string, boolean>>({});

  return (
    <div role="grid" aria-label="Mês" style={GRADE}>
      {DIAS_DA_SEMANA.map((dia) => (
        <div key={dia} role="columnheader" style={DIA_DA_SEMANA}>
          {telaEstreita ? dia.charAt(0) : dia}
        </div>
      ))}
      {gradeDoMes.map((data, i) => {
        const coluna = i % 7;
        const ultimaLinha = i >= gradeDoMes.length - 7;
        const chave = data ? chaveDoDia(data) : `vazio-${i}`;
        const ehHoje = chave === hoje;
        const fimDeSemana = coluna === 0 || coluna === 6;
        const doDia = data ? (porDia[chave] ?? []) : [];
        const mostrados = abertos[chave] || telaEstreita ? doDia : doDia.slice(0, EVENTOS_POR_DIA);
        return (
          <div
            key={chave}
            role="gridcell"
            data-testid={data ? `dia-${chave}` : undefined}
            onClick={() => data && props.podeAgendar && props.aoAgendar(data)}
            className={data ? "cursor-pointer" : undefined}
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "var(--espaco-1)",
              minWidth: 0,
              minHeight: telaEstreita ? "64px" : "104px",
              padding: telaEstreita ? "var(--espaco-1)" : "var(--espaco-2)",
              borderRight: coluna === 6 ? undefined : "var(--espessura-borda) solid var(--cinza-200)",
              borderBottom: ultimaLinha ? undefined : "var(--espessura-borda) solid var(--cinza-200)",
              background: ehHoje ? "var(--azul-50)" : fimDeSemana || !data ? "var(--cinza-50)" : "var(--cor-superficie)",
            }}
          >
            {data && (
              <>
                <NumeroDoDia data={data} hoje={ehHoje} />
                {mostrados.map((evento) => (
                  <EventoDaGrade
                    key={evento.id_reuniao}
                    evento={evento}
                    idDeQuemVe={props.idDeQuemVe}
                    hoje={hoje}
                    href={props.linkDaReuniao(evento)}
                    soMarca={telaEstreita}
                    aoDesmarcar={props.aoDesmarcar}
                  />
                ))}
                {!telaEstreita && doDia.length > EVENTOS_POR_DIA && !abertos[chave] && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setAbertos((antes) => ({ ...antes, [chave]: true }));
                    }}
                    className="cursor-pointer text-left hover:underline"
                    style={{ font: "var(--texto-rotulo)", letterSpacing: 0, color: "var(--cor-texto-link)" }}
                  >
                    +{doDia.length - EVENTOS_POR_DIA} mais
                  </button>
                )}
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ──────────────────────────────────────────
// Semana, com as horas
// ──────────────────────────────────────────

function GradeDaSemana(props: CalendarioNovoProps & { telaEstreita: boolean }) {
  const { diasDaSemana, hoje, telaEstreita } = props;
  const porDia = eventosPorDia(props.eventos);
  const colunas: CSSProperties = {
    display: "grid",
    gridTemplateColumns: `${telaEstreita ? "40px" : "64px"} repeat(7, minmax(0, 1fr))`,
  };

  return (
    <div role="grid" aria-label="Semana" style={{ ...GRADE, display: "block" }}>
      <div role="row" style={colunas}>
        <div role="columnheader" aria-label="Hora" style={DIA_DA_SEMANA} />
        {diasDaSemana.map((data) => {
          const chave = chaveDoDia(data);
          const ehHoje = chave === hoje;
          return (
            <div
              key={chave}
              role="columnheader"
              className="flex flex-col"
              style={{
                ...DIA_DA_SEMANA,
                gap: "var(--espaco-1)",
                minWidth: 0,
                background: ehHoje ? "var(--azul-50)" : DIA_DA_SEMANA.background,
              }}
            >
              <span>{telaEstreita ? DIAS_DA_SEMANA[data.getDay()].charAt(0) : DIAS_DA_SEMANA[data.getDay()]}</span>
              <NumeroDoDia data={data} hoje={ehHoje} />
            </div>
          );
        })}
      </div>
      {HORAS_DA_SEMANA.map((h, linha) => {
        const rotulo = `${String(h).padStart(2, "0")}:00`;
        const ultima = linha === HORAS_DA_SEMANA.length - 1;
        return (
          <div key={h} role="row" style={colunas}>
            <div
              role="rowheader"
              style={{
                padding: "var(--espaco-1)",
                textAlign: "right",
                font: "var(--texto-rotulo)",
                letterSpacing: 0,
                fontVariantNumeric: "tabular-nums",
                color: "var(--cor-texto-secundario)",
                borderRight: "var(--espessura-borda) solid var(--cinza-200)",
                borderBottom: ultima ? undefined : "var(--espessura-borda) solid var(--cinza-200)",
              }}
            >
              {rotulo}
            </div>
            {diasDaSemana.map((data, coluna) => {
              const chave = chaveDoDia(data);
              const doHorario = (porDia[chave] ?? []).filter((e) => horaDoEvento(e) === h);
              return (
                <div
                  key={chave}
                  role="gridcell"
                  data-testid={`slot-${chave}-${rotulo}`}
                  onClick={() => props.podeAgendar && props.aoAgendar(data, rotulo)}
                  className="cursor-pointer flex flex-col"
                  style={{
                    gap: "var(--espaco-1)",
                    minWidth: 0,
                    minHeight: "var(--espaco-9)",
                    padding: "var(--espaco-1)",
                    borderRight: coluna === 6 ? undefined : "var(--espessura-borda) solid var(--cinza-200)",
                    borderBottom: ultima ? undefined : "var(--espessura-borda) solid var(--cinza-200)",
                    background: chave === hoje ? "var(--azul-50)" : undefined,
                  }}
                >
                  {doHorario.map((evento) => (
                    <EventoDaGrade
                      key={evento.id_reuniao}
                      evento={evento}
                      idDeQuemVe={props.idDeQuemVe}
                      hoje={hoje}
                      href={props.linkDaReuniao(evento)}
                      soMarca={telaEstreita}
                      aoDesmarcar={props.aoDesmarcar}
                    />
                  ))}
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

// ──────────────────────────────────────────
// Lista
// ──────────────────────────────────────────

/** "Você conduz", ou quem conduz pelo nome que vem entre os participantes. */
function quemConduz(evento: EventoCalendario, idDeQuemVe: string | null): string {
  if (idDeQuemVe !== null && evento.facilitador_id === idDeQuemVe) return "Você conduz";
  const facilitador = evento.participantes.find((p) => p.id === evento.facilitador_id);
  return facilitador?.nome ? `Conduz: ${facilitador.nome}` : "";
}

function ListaDaAgenda(props: CalendarioNovoProps) {
  const { eventos, hoje, idDeQuemVe } = props;
  const { toast } = useToast();

  if (props.carregando && eventos.length === 0) {
    return <p style={LEGENDA}>Carregando reuniões</p>;
  }
  if (eventos.length === 0) {
    return (
      <p style={{ font: "var(--texto-corpo)", color: "var(--cor-texto-secundario)" }}>
        Nenhuma reunião neste período. Para agendar, use Agendar reunião.
      </p>
    );
  }

  async function excluirSerie(evento: EventoCalendario) {
    const nome = evento.nome_grupo_recorrencia || tituloDoEvento(evento);
    if (!confirm(`Apagar todas as reuniões da série "${nome}"?`)) return;
    try {
      const { createClient } = await import("@/lib/supabase/client");
      const {
        data: { session },
      } = await createClient().auth.getSession();
      const token = session?.access_token;
      const res = await fetch(`/api/reunioes/grupo/${evento.id_grupo_recorrencia}`, {
        method: "DELETE",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) {
        const corpo = await res.json().catch(() => ({}));
        throw new Error(corpo.detail || "Não foi possível apagar a série");
      }
      props.aoExcluirSerie();
    } catch (erro: unknown) {
      toast(erro instanceof Error ? erro.message : "Não foi possível apagar a série", "error");
    }
  }

  const grupos: GrupoDaLista[] = gruposDaAgenda(eventos, hoje).map((grupo) => ({
    chave: grupo.chave,
    titulo: grupo.titulo,
    etapa: grupo.etapa,
    itens: grupo.eventos.map((evento) => {
      const selo = seloDaReuniao(evento);
      const pessoas = evento.participantes.length;
      const quando = [diaCurto(evento.data), hora(evento)].filter(Boolean).join(", ");
      const contexto = [quando, quemConduz(evento, idDeQuemVe), `${pessoas} ${pessoas === 1 ? "pessoa" : "pessoas"}`]
        .filter(Boolean)
        .join(" · ");
      return {
        chave: evento.id_reuniao,
        nivel: selo.nivel,
        situacao: selo.rotulo,
        titulo: tituloDoEvento(evento),
        contexto,
        acao: { rotulo: "Abrir", aoClicar: () => props.aoAbrirReuniao(evento) },
        aoAbrirMaisOpcoes: evento.id_grupo_recorrencia ? () => void excluirSerie(evento) : undefined,
      };
    }),
  }));

  return <ListaDeLinhas rotulo="Reuniões do período" grupos={grupos} />;
}
