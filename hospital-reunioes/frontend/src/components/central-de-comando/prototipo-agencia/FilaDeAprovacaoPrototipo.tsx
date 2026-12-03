"use client";

/**
 * PROTÓTIPO, descartável (#2480, ADR 0120). Três variantes da Fila de
 * aprovação na rota /admin/central-de-comando/fila-de-aprovacao, trocadas
 * pelo `?variant=` e pela barra flutuante:
 *
 * - A, Lista por etapa: a fila do design system (PLATAFORMA 5.1), com a peça
 *   aberta numa folha lateral e a aprovação de período numa barra própria.
 * - B, Calendário do mês: a grade do mês com as peças nos dias, aprovação
 *   por semana na ponta de cada linha e a peça num painel ao lado.
 * - C, Uma peça por vez: a mesa de decisão, peça grande no meio, conferência
 *   e botões ao lado, e avança sozinha depois de cada decisão.
 */

import { useMemo, useState } from "react";
import { CalendarCheck, CheckCheck, ChevronLeft, ChevronRight, Inbox } from "lucide-react";

import { Aviso } from "@/components/ui/Aviso";
import { Botao } from "@/components/ui/Botao";
import { FaixaDoTopo } from "@/components/ui/FaixaDoTopo";
import { FolhaLateral } from "@/components/ui/FolhaLateral";
import { ListaDeLinhas, type GrupoDaLista } from "@/components/ui/ListaDeLinhas";
import { SeloDeSituacao } from "@/components/ui/SeloDeSituacao";
import { BarraDeVariantes, useVariante, type VarianteDoPrototipo } from "@/components/prototipo/BarraDeVariantes";

import {
  BotaoDaPausa,
  CARTAO,
  CORPO,
  ConferenciaDaPeca,
  DecisoesDaPeca,
  EtiquetaDoFormato,
  FaixaDaPausa,
  LEGENDA,
  Miolo,
  PessoaIdentificavel,
  PreviaDaPeca,
  ROTULO,
  Sangria,
  Secao,
  TITULO_BLOCO,
  podeAprovar,
  quandoVaiAoAr,
  useFila,
  type Fila,
} from "./comum";
import { SEMANAS, dataCurta, semanaDa, seloDaPeca, type Peca } from "./dados";

export const VARIANTES_DA_FILA: readonly VarianteDoPrototipo[] = [
  { chave: "A", nome: "Lista por etapa" },
  { chave: "B", nome: "Calendário do mês" },
  { chave: "C", nome: "Uma peça por vez" },
];

export function FilaDeAprovacaoPrototipo() {
  const variante = useVariante(VARIANTES_DA_FILA);
  const fila = useFila();
  return (
    <Sangria>
      {variante === "A" && <VarianteA fila={fila} />}
      {variante === "B" && <VarianteB fila={fila} />}
      {variante === "C" && <VarianteC fila={fila} />}
      {fila.aviso}
      <BarraDeVariantes variantes={VARIANTES_DA_FILA} />
    </Sangria>
  );
}

/* ------------------------------------------------------------ contas */

function contas(pecas: Peca[]) {
  const prontas = pecas.filter((p) => p.estado === "pronta");
  const liberadas = prontas.filter(podeAprovar);
  const andamento = pecas.filter((p) => p.estado === "em-conferencia" || p.estado === "aguardando-revisao");
  const agendadas = pecas.filter((p) => p.estado === "aprovada");
  const problema = pecas.filter((p) => p.estado === "passou-da-data" || p.estado === "falhou");
  return { prontas, liberadas, andamento, agendadas, problema };
}

function fraseDeSituacao(pecas: Peca[]): string {
  const { liberadas, problema } = contas(pecas);
  const partes = [];
  partes.push(
    liberadas.length === 0
      ? "Nenhuma peça pronta para aprovar"
      : `${liberadas.length} ${liberadas.length === 1 ? "peça pronta" : "peças prontas"} para aprovar; a mais próxima vai ao ar ${quandoVaiAoAr(liberadas[0])}`,
  );
  if (problema.length) partes.push(`${problema.length} passou da data ou falhou`);
  return partes.join(". ") + ".";
}

type Periodo = "s1" | "s2" | "s3" | "s4" | "mes";
const NOME_DO_PERIODO: Record<Periodo, string> = {
  s1: "Esta semana",
  s2: "Próxima semana",
  s3: "13/12 a 19/12",
  s4: "20/12 a 26/12",
  mes: "Dezembro inteiro",
};

function noPeriodo(pecas: Peca[], periodo: Periodo): Peca[] {
  if (periodo === "mes") return pecas.filter((p) => p.data >= "2026-12-01");
  return pecas.filter((p) => semanaDa(p.data).chave === periodo);
}

/** Aprovar um período aprova só o que está pronto (ADR 0120, decisão 5). */
function divisaoDoPeriodo(pecas: Peca[], periodo: Periodo) {
  const dentro = noPeriodo(pecas, periodo).filter((p) => p.estado !== "publicada" && p.estado !== "aprovada");
  const entram = dentro.filter((p) => p.estado === "pronta" && podeAprovar(p));
  const ficam = dentro.filter((p) => !entram.includes(p));
  return { entram, ficam };
}

function motivoDeFicar(p: Peca): string {
  if (p.estado === "passou-da-data") return "passou da data; decida sozinha";
  if (p.estado === "falhou") return "falhou ao publicar";
  if (p.estado === "em-conferencia") return "ainda em conferência";
  if (p.estado === "aguardando-revisao") return "aguarda a revisão médica";
  return (p.motivo ?? "não está pronta").toLowerCase();
}

/* ======================================================== Variante A */

function VarianteA({ fila }: { fila: Fila }) {
  const [aberta, setAberta] = useState<string | null>(null);
  const [periodo, setPeriodo] = useState<Periodo>("s1");
  const peca = fila.pecas.find((p) => p.id === aberta) ?? null;
  const { liberadas, andamento, agendadas, problema } = contas(fila.pecas);
  const { entram, ficam } = divisaoDoPeriodo(fila.pecas, periodo);

  const porData = (a: Peca, b: Peca) => (a.data + a.hora).localeCompare(b.data + b.hora);
  const linha = (p: Peca, verbo: string) => {
    const selo = seloDaPeca(p);
    return {
      chave: p.id,
      nivel: selo.nivel,
      situacao: selo.rotulo,
      titulo: p.titulo,
      contexto: [quandoVaiAoAr(p), p.autor, p.clinica ? `Clínica · ${p.revisor ?? "sem revisor"}` : null]
        .filter(Boolean)
        .join(" · "),
      etiqueta: <EtiquetaDoFormato formato={p.formato} />,
      data: dataCurta(p.data),
      acao: { rotulo: verbo, aoClicar: () => setAberta(p.id) },
    };
  };

  const grupos: GrupoDaLista[] = ([
    {
      chave: "voce",
      titulo: "Precisam de você",
      etapa: "aguarda-comecar",
      itens: fila.pecas
        .filter((p) => p.estado === "pronta" || p.estado === "passou-da-data" || p.estado === "falhou")
        .sort(porData)
        .map((p) => linha(p, "Decidir")),
    },
    {
      chave: "andamento",
      titulo: "Na conferência ou com o médico",
      etapa: "em-andamento",
      itens: andamento.sort(porData).map((p) => linha(p, "Ver")),
    },
    {
      chave: "agendadas",
      titulo: "Aprovadas, vão ao ar sozinhas",
      etapa: "pronto-para-concluir",
      itens: agendadas.sort(porData).map((p) => linha(p, "Ver")),
    },
    {
      chave: "publicadas",
      titulo: "Publicadas",
      etapa: "encerrado",
      itens: fila.pecas.filter((p) => p.estado === "publicada").sort(porData).map((p) => linha(p, "Ver")),
    },
  ] satisfies GrupoDaLista[]).filter((g) => g.itens.length);

  return (
    <>
      <FaixaDaPausa fila={fila} />
      <FaixaDoTopo
        modulo="admin"
        sobre="Central de Comando"
        titulo="Fila de aprovação"
        situacao={fraseDeSituacao(fila.pecas)}
        acao={
          <Botao variante="clara" onClick={() => document.getElementById("aprovar-periodo")?.scrollIntoView({ behavior: "smooth" })}>
            <CheckCheck size={18} /> Aprovar período
          </Botao>
        }
        acaoDeApoio={<BotaoDaPausa fila={fila} />}
        cartoes={[
          { rotulo: "Prontas para aprovar", valor: liberadas.length, destaque: true },
          { rotulo: "Na conferência ou com o médico", valor: andamento.length },
          { rotulo: "Aprovadas, agendadas", valor: agendadas.length },
          { rotulo: "Passou da data ou falhou", valor: problema.length, tom: problema.length ? "critico" : "neutro" },
        ]}
      />
      <Miolo>
        <section id="aprovar-periodo" className="p-5 space-y-4" style={CARTAO}>
          <div className="flex flex-wrap items-center gap-2">
            <h2 style={TITULO_BLOCO} className="mr-2">
              Aprovar de uma vez
            </h2>
            {(Object.keys(NOME_DO_PERIODO) as Periodo[]).map((chave) => (
              <button
                key={chave}
                type="button"
                aria-pressed={periodo === chave}
                onClick={() => setPeriodo(chave)}
                className="h-8 px-3"
                style={{
                  ...ROTULO,
                  borderRadius: "var(--raio)",
                  cursor: "pointer",
                  border: "1px solid var(--cor-borda-controle)",
                  background: periodo === chave ? "var(--cor-acao)" : "var(--cor-superficie)",
                  color: periodo === chave ? "var(--cor-texto-sobre-cor)" : "var(--cor-texto-titulo)",
                }}
              >
                {NOME_DO_PERIODO[chave]}
              </button>
            ))}
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <p style={ROTULO}>Entram ({entram.length})</p>
              {entram.length === 0 && <p style={LEGENDA}>Nada pronto neste período.</p>}
              {entram.map((p) => (
                <p key={p.id} style={CORPO}>
                  {dataCurta(p.data)} · {p.titulo}
                </p>
              ))}
            </div>
            <div className="space-y-2">
              <p style={ROTULO}>Ficam na Fila ({ficam.length})</p>
              {ficam.map((p) => (
                <p key={p.id} style={CORPO}>
                  {dataCurta(p.data)} · {p.titulo} <span style={LEGENDA}>· {motivoDeFicar(p)}</span>
                </p>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Botao desabilitado={entram.length === 0} onClick={() => fila.aprovar(entram.map((p) => p.id))}>
              Aprovar {entram.length} {entram.length === 1 ? "peça" : "peças"}
            </Botao>
            <span style={LEGENDA}>Cada peça vai ao ar sozinha na data marcada. Fica registrado com o seu nome.</span>
          </div>
        </section>

        <ListaDeLinhas rotulo="Peças da Fila de aprovação" grupos={grupos} />
      </Miolo>

      <FolhaLateral
        aberta={peca !== null}
        aoFechar={() => setAberta(null)}
        titulo={peca?.titulo ?? ""}
        sobre={peca ? `${peca.formato} · ${quandoVaiAoAr(peca)}` : undefined}
      >
        {peca && <DetalheDaPeca peca={peca} fila={fila} aoDecidir={() => setAberta(null)} />}
      </FolhaLateral>
    </>
  );
}

function DetalheDaPeca({ peca, fila, aoDecidir }: { peca: Peca; fila: Fila; aoDecidir?: () => void }) {
  const selo = seloDaPeca(peca);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <SeloDeSituacao nivel={selo.nivel} rotulo={selo.rotulo} />
        <EtiquetaDoFormato formato={peca.formato} />
      </div>
      <DecisoesDaPeca peca={peca} fila={fila} aoDecidir={aoDecidir} />
      <Secao titulo="A peça">
        <PreviaDaPeca peca={peca} />
      </Secao>
      <Secao titulo="Conferência da peça">
        <ConferenciaDaPeca peca={peca} fila={fila} />
        <PessoaIdentificavel peca={peca} fila={fila} />
      </Secao>
      <Secao titulo="Revisão e origem">
        <p style={CORPO}>
          {peca.clinica
            ? `Clínica. Médico revisor: ${peca.revisor ?? "a escolher"}; ${peca.revisao === "aprovada" ? "texto aprovado" : "revisão pendente"}.`
            : "Peça sem tema clínico, sem médico revisor."}
        </p>
        <p style={LEGENDA}>Feita por: {peca.autor}</p>
        <p style={LEGENDA}>Etiqueta do link: {peca.etiqueta}</p>
      </Secao>
    </div>
  );
}

/* ======================================================== Variante B */

const DIAS_DA_SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

function corDoChip(p: Peca): { fundo: string; texto: string } {
  if (p.estado === "passou-da-data" || p.estado === "falhou") return { fundo: "var(--cor-critico-fundo)", texto: "var(--cor-critico-texto)" };
  if (p.estado === "pronta") return { fundo: "var(--cor-atencao-fundo)", texto: "var(--cor-atencao-texto)" };
  if (p.estado === "aprovada") return { fundo: "var(--cor-informacao-fundo)", texto: "var(--cor-informacao-texto)" };
  if (p.estado === "publicada") return { fundo: "transparent", texto: "var(--cor-texto-secundario)" };
  return { fundo: "var(--cinza-100)", texto: "var(--cinza-800)" };
}

function VarianteB({ fila }: { fila: Fila }) {
  const [selecionada, setSelecionada] = useState<string | null>("emergencia-5-sinais");
  const [confirmando, setConfirmando] = useState<Periodo | null>(null);
  const peca = fila.pecas.find((p) => p.id === selecionada) ?? null;
  const mes = divisaoDoPeriodo(fila.pecas, "mes");

  const dias = useMemo(() => {
    const lista: string[] = [];
    const inicio = new Date(2026, 10, 29);
    for (let i = 0; i < 35; i++) {
      const d = new Date(inicio);
      d.setDate(inicio.getDate() + i);
      lista.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`);
    }
    return lista;
  }, []);
  const semanas = [0, 1, 2, 3, 4].map((i) => dias.slice(i * 7, i * 7 + 7));

  return (
    <>
      <FaixaDaPausa fila={fila} />
      <FaixaDoTopo
        modulo="admin"
        sobre="Central de Comando"
        titulo="Fila de aprovação"
        situacao={fraseDeSituacao(fila.pecas)}
        acao={
          <Botao variante="clara" desabilitado={mes.entram.length === 0} onClick={() => setConfirmando("mes")}>
            <CalendarCheck size={18} /> Aprovar o mês ({mes.entram.length})
          </Botao>
        }
        acaoDeApoio={<BotaoDaPausa fila={fila} />}
      />
      <Miolo>
        {confirmando && (
          <ConfirmacaoDePeriodo fila={fila} periodo={confirmando} aoFechar={() => setConfirmando(null)} />
        )}
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
          <div className="space-y-3 min-w-0">
            <h2 style={TITULO_BLOCO}>Dezembro de 2026</h2>
            <div style={{ border: "1px solid var(--cinza-200)", borderRadius: "var(--raio)", overflow: "hidden" }}>
              <div className="grid grid-cols-[repeat(7,minmax(0,1fr))_112px]" style={{ background: "var(--cinza-50)" }}>
                {DIAS_DA_SEMANA.map((d) => (
                  <div key={d} className="px-2 py-2" style={ROTULO}>
                    {d}
                  </div>
                ))}
                <div className="px-2 py-2" style={ROTULO}>
                  Semana
                </div>
              </div>
              {semanas.map((semana, i) => {
                const chave = (["s1", "s2", "s3", "s4"] as const)[i];
                const prontas = chave ? divisaoDoPeriodo(fila.pecas, chave).entram.length : 0;
                return (
                  <div key={i} className="grid grid-cols-[repeat(7,minmax(0,1fr))_112px]" style={{ borderTop: "1px solid var(--cinza-200)" }}>
                    {semana.map((dia) => {
                      const doDia = fila.pecas.filter((p) => p.data === dia);
                      const foraDoMes = dia < "2026-12-01";
                      const hoje = dia === "2026-12-03";
                      return (
                        <div
                          key={dia}
                          className="min-h-28 p-1.5 space-y-1"
                          style={{
                            borderLeft: "1px solid var(--cinza-200)",
                            background: hoje ? "var(--azul-50)" : foraDoMes ? "var(--cinza-50)" : "var(--cor-superficie)",
                          }}
                        >
                          <span
                            className="inline-flex h-6 min-w-6 items-center justify-center px-1"
                            style={{
                              font: "var(--texto-rotulo)",
                              borderRadius: "var(--raio-pequeno)",
                              background: hoje ? "var(--cor-acao)" : "transparent",
                              color: hoje ? "var(--cor-texto-sobre-cor)" : foraDoMes ? "var(--cor-texto-desabilitado)" : "var(--cor-texto-titulo)",
                            }}
                          >
                            {Number(dia.slice(8))}
                          </span>
                          {doDia.map((p) => {
                            const cor = corDoChip(p);
                            return (
                              <button
                                key={p.id}
                                type="button"
                                onClick={() => setSelecionada(p.id)}
                                aria-pressed={selecionada === p.id}
                                className="block w-full px-1.5 py-1 text-left normal-case"
                                style={{
                                  font: "var(--texto-rotulo)",
                                  lineHeight: "16px",
                                  textTransform: "none",
                                  letterSpacing: "normal",
                                  background: cor.fundo,
                                  color: cor.texto,
                                  borderRadius: "var(--raio-pequeno)",
                                  cursor: "pointer",
                                  outline: selecionada === p.id ? "2px solid var(--cor-acao)" : "none",
                                  display: "-webkit-box",
                                  WebkitLineClamp: 2,
                                  WebkitBoxOrient: "vertical",
                                  overflow: "hidden",
                                  textDecoration: p.estado === "publicada" ? "none" : undefined,
                                }}
                              >
                                {p.formato} · {p.titulo}
                              </button>
                            );
                          })}
                        </div>
                      );
                    })}
                    <div className="p-2 flex items-start" style={{ borderLeft: "1px solid var(--cinza-200)" }}>
                      {chave && prontas > 0 ? (
                        <Botao variante="contorno" tamanho="linha" onClick={() => setConfirmando(chave)}>
                          Aprovar {prontas}
                        </Botao>
                      ) : (
                        <span style={LEGENDA}>{chave ? "Nada pronto" : ""}</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="flex flex-wrap gap-4" style={LEGENDA}>
              {[
                { rotulo: "Pronta para aprovar", p: { estado: "pronta" } },
                { rotulo: "Aprovada", p: { estado: "aprovada" } },
                { rotulo: "Conferência ou revisão", p: { estado: "em-conferencia" } },
                { rotulo: "Passou da data ou falhou", p: { estado: "falhou" } },
                { rotulo: "Publicada", p: { estado: "publicada" } },
              ].map((l) => {
                const cor = corDoChip(l.p as Peca);
                return (
                  <span key={l.rotulo} className="flex items-center gap-2">
                    <span className="inline-block h-4 w-4" style={{ background: cor.fundo, border: "1px solid var(--cinza-200)", borderRadius: "4px" }} />
                    {l.rotulo}
                  </span>
                );
              })}
            </div>
          </div>

          <aside className="p-5 space-y-4 self-start lg:sticky lg:top-4" style={CARTAO} aria-label="Peça escolhida">
            {peca ? (
              <>
                <div className="space-y-1">
                  <p style={LEGENDA}>{quandoVaiAoAr(peca)}</p>
                  <h2 className="normal-case" style={{ ...CORPO, font: "var(--texto-titulo-secao)", color: "var(--cor-texto-titulo)" }}>{peca.titulo}</h2>
                </div>
                <DetalheDaPeca peca={peca} fila={fila} />
              </>
            ) : (
              <p style={LEGENDA}>Escolha uma peça no calendário.</p>
            )}
          </aside>
        </div>
      </Miolo>
    </>
  );
}

function ConfirmacaoDePeriodo({ fila, periodo, aoFechar }: { fila: Fila; periodo: Periodo; aoFechar: () => void }) {
  const { entram, ficam } = divisaoDoPeriodo(fila.pecas, periodo);
  const titulo = periodo === "mes" ? "Aprovar dezembro?" : `Aprovar a semana de ${SEMANAS.find((s) => s.chave === periodo)?.titulo.slice(10)}?`;
  return (
    <div className="p-5 space-y-3" style={{ ...CARTAO, boxShadow: "var(--sombra-elevada)" }} role="dialog" aria-label={titulo}>
      <h2 style={TITULO_BLOCO}>{titulo}</h2>
      <p style={CORPO}>
        {entram.length} {entram.length === 1 ? "peça vai" : "peças vão"} ao ar sozinhas na data marcada.
        {ficam.length ? ` ${ficam.length} ficam na Fila:` : ""}
      </p>
      <ul className="space-y-1">
        {ficam.map((p) => (
          <li key={p.id} style={LEGENDA}>
            {dataCurta(p.data)} · {p.titulo}: {motivoDeFicar(p)}
          </li>
        ))}
      </ul>
      <div className="flex gap-2">
        <Botao variante="texto" onClick={aoFechar}>
          Cancelar
        </Botao>
        <Botao
          onClick={() => {
            fila.aprovar(entram.map((p) => p.id));
            aoFechar();
          }}
        >
          Aprovar {entram.length}
        </Botao>
      </div>
    </div>
  );
}

/* ======================================================== Variante C */

function VarianteC({ fila }: { fila: Fila }) {
  const esperam = fila.pecas
    .filter((p) => p.estado === "pronta" || p.estado === "passou-da-data" || p.estado === "falhou")
    .sort((a, b) => {
      const peso = (p: Peca) => (p.estado === "falhou" || p.estado === "passou-da-data" ? 0 : 1);
      return peso(a) - peso(b) || a.data.localeCompare(b.data);
    });
  const [indice, setIndice] = useState(0);
  const [confirmando, setConfirmando] = useState(false);
  const atual = esperam[Math.min(indice, esperam.length - 1)];
  const tudo = divisaoDoPeriodo(fila.pecas, "mes");
  const resto = fila.pecas.filter((p) => !esperam.includes(p)).sort((a, b) => a.data.localeCompare(b.data));

  return (
    <>
      <FaixaDaPausa fila={fila} />
      <FaixaDoTopo
        modulo="admin"
        sobre="Central de Comando"
        titulo="Fila de aprovação"
        situacao={
          esperam.length
            ? `${esperam.length} ${esperam.length === 1 ? "peça espera" : "peças esperam"} a sua decisão. Comece pela de cima.`
            : "Nada espera a sua decisão."
        }
        acao={
          <Botao variante="clara" desabilitado={tudo.entram.length === 0} onClick={() => setConfirmando(true)}>
            <CheckCheck size={18} /> Aprovar as prontas ({tudo.entram.length})
          </Botao>
        }
        acaoDeApoio={<BotaoDaPausa fila={fila} />}
      />
      <Miolo>
        {confirmando && <ConfirmacaoDePeriodo fila={fila} periodo="mes" aoFechar={() => setConfirmando(false)} />}
        {!atual ? (
          <div className="p-10 text-center space-y-2" style={CARTAO}>
            <Inbox size={32} style={{ margin: "0 auto", color: "var(--cor-texto-secundario)" }} />
            <p style={CORPO}>Nenhuma peça espera você. As aprovadas vão ao ar sozinhas.</p>
            <p style={{ font: "var(--texto-titulo-secao)", color: "var(--cor-dourado-texto)" }}>Agir certo.</p>
          </div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-[220px_minmax(0,1fr)_400px]">
            <nav aria-label="Peças que esperam" className="space-y-1 max-lg:hidden">
              <p style={ROTULO} className="pb-2">
                Esperam você
              </p>
              {esperam.map((p, i) => {
                const selo = seloDaPeca(p);
                const ativo = p.id === atual.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setIndice(i)}
                    aria-current={ativo || undefined}
                    className="w-full text-left p-2 space-y-0.5 normal-case"
                    style={{
                      borderRadius: "var(--raio)",
                      cursor: "pointer",
                      background: ativo ? "var(--cor-superficie-selecionada)" : "transparent",
                    }}
                  >
                    <span className="flex items-center gap-1.5" style={LEGENDA}>
                      <span
                        aria-hidden
                        className="inline-block h-2 w-2 flex-none"
                        style={{
                          borderRadius: "2px",
                          background: selo.nivel >= 4 ? "var(--cor-critico-solido)" : "var(--cor-atencao-solido)",
                        }}
                      />
                      {dataCurta(p.data)} · {selo.rotulo}
                    </span>
                    <span style={{ ...CORPO, display: "block" }}>{p.titulo}</span>
                  </button>
                );
              })}
            </nav>

            <div className="space-y-4 min-w-0">
              <div className="flex items-center justify-between gap-3">
                <Botao variante="texto" tamanho="linha" desabilitado={indice === 0} onClick={() => setIndice(indice - 1)}>
                  <ChevronLeft size={16} /> Anterior
                </Botao>
                <span style={LEGENDA}>
                  {Math.min(indice, esperam.length - 1) + 1} de {esperam.length}
                </span>
                <Botao
                  variante="texto"
                  tamanho="linha"
                  desabilitado={indice >= esperam.length - 1}
                  onClick={() => setIndice(indice + 1)}
                >
                  Próxima <ChevronRight size={16} />
                </Botao>
              </div>
              <div className="p-6 flex justify-center" style={{ ...CARTAO, background: "var(--cor-superficie-rebaixada)" }}>
                <PreviaDaPeca peca={atual} grande />
              </div>
              <p style={LEGENDA}>
                {atual.formato} · vai ao ar {quandoVaiAoAr(atual)} · feita por {atual.autor} · link {atual.etiqueta}
              </p>
            </div>

            <aside className="space-y-6" aria-label="Decisão">
              <div className="space-y-2">
                <div className="flex flex-wrap gap-2">
                  <SeloDeSituacao {...{ nivel: seloDaPeca(atual).nivel, rotulo: seloDaPeca(atual).rotulo }} />
                  <EtiquetaDoFormato formato={atual.formato} />
                </div>
                <h2 className="normal-case" style={{ font: "var(--texto-titulo-secao)", color: "var(--cor-texto-titulo)" }}>{atual.titulo}</h2>
              </div>
              <DecisoesDaPeca peca={atual} fila={fila} empilhadas aoDecidir={() => setIndice((i) => Math.max(0, Math.min(i, esperam.length - 2)))} />
              <Secao titulo="Conferência da peça">
                <ConferenciaDaPeca peca={atual} fila={fila} compacta />
                <PessoaIdentificavel peca={atual} fila={fila} />
              </Secao>
              {atual.clinica && (
                <Aviso estado={atual.revisao === "aprovada" ? "sucesso" : "atencao"} titulo="Revisão médica">
                  {atual.revisao === "aprovada" ? `${atual.revisor} aprovou o texto.` : `Esperando ${atual.revisor}.`}
                </Aviso>
              )}
            </aside>
          </div>
        )}

        <details className="p-5" style={CARTAO}>
          <summary style={{ ...TITULO_BLOCO, cursor: "pointer" }}>O resto do mês ({resto.length})</summary>
          <ul className="pt-4 space-y-3">
            {resto.map((p) => {
              const selo = seloDaPeca(p);
              return (
                <li key={p.id} className="flex flex-wrap items-center gap-3">
                  <SeloDeSituacao nivel={selo.nivel} rotulo={selo.rotulo} largura={176} />
                  <span style={CORPO}>
                    {dataCurta(p.data)} · {p.titulo}
                  </span>
                  <span style={LEGENDA}>{p.motivo ?? ""}</span>
                </li>
              );
            })}
          </ul>
        </details>
      </Miolo>
    </>
  );
}
