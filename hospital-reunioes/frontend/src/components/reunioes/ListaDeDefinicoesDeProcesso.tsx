"use client";

import { useCallback, useEffect, useState, type CSSProperties } from "react";
import Link from "next/link";
import { CalendarDays, CircleCheck, Clock, Loader2, SlidersHorizontal } from "lucide-react";

import { Aviso } from "@/components/ui/Aviso";
import { Botao } from "@/components/ui/Botao";
import { CabecalhoDeGrupo } from "@/components/ui/CabecalhoDeGrupo";
import { FaixaDoTopo, type NumeroDoModulo } from "@/components/ui/FaixaDoTopo";
import { FiltroEmPilula } from "@/components/ui/FiltroEmPilula";
import { useTelaEstreita } from "@/hooks/useTelaEstreita";
import { createClient } from "@/lib/supabase/client";

/**
 * A tela das Definições de processo do setor (issue #1875, ADR 0098, decisão 9).
 *
 * As linhas do tipo Processo das atas enviadas, agrupadas pelo setor da
 * reunião, com o trecho da ata copiado. Sem responsável nem lembrete: é só
 * consulta. Tirar da lista pede anotação; quem pode tirar vem do servidor.
 */

export interface DefinicaoDeProcesso {
  id: string;
  id_reuniao: string;
  reuniao_titulo: string | null;
  reuniao_data: string | null;
  setor_id: string | null;
  setor_nome: string | null;
  trecho: string;
  objetivo: string | null;
  created_at: string | null;
  pode_retirar: boolean;
}

const SEM_SETOR = "Reunião sem setor";

/** "2026-11-10" vira "10/11/2026", sem passar por fuso. */
function dataBr(iso: string): string {
  const [ano, mes, dia] = iso.slice(0, 10).split("-");
  return `${dia}/${mes}/${ano}`;
}

async function cabecalho(): Promise<Record<string, string>> {
  const {
    data: { session },
  } = await createClient().auth.getSession();
  return session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {};
}

function agrupar(itens: DefinicaoDeProcesso[]): [string, DefinicaoDeProcesso[]][] {
  const grupos = new Map<string, DefinicaoDeProcesso[]>();
  for (const item of itens) {
    const setor = item.setor_nome || SEM_SETOR;
    grupos.set(setor, [...(grupos.get(setor) ?? []), item]);
  }
  return [...grupos.entries()];
}

function FormularioDeAnotacao({
  aoConfirmar,
  aoCancelar,
  visualNovo,
}: {
  aoConfirmar: (anotacao: string) => Promise<void>;
  aoCancelar: () => void;
  visualNovo: boolean;
}) {
  const [anotacao, setAnotacao] = useState("");
  const [enviando, setEnviando] = useState(false);
  const pronto = anotacao.trim().length > 0;

  async function confirmar() {
    if (!pronto) return;
    setEnviando(true);
    await aoConfirmar(anotacao.trim());
    setEnviando(false);
  }

  if (visualNovo) {
    return (
      <div className="mt-(--espaco-2) flex flex-col gap-(--espaco-3)" style={FORMULARIO}>
        <label className="flex flex-col gap-(--espaco-1)">
          <span style={{ font: "var(--texto-rotulo)", color: "var(--cor-texto)" }}>Anotação (obrigatória)</span>
          <textarea
            value={anotacao}
            onChange={(e) => setAnotacao(e.target.value)}
            placeholder="Diga por que o item sai da lista: repetido ou deixou de valer."
            className="w-full outline-none focus-visible:border-(--cor-acao)"
            style={CAIXA_DE_TEXTO}
          />
        </label>
        <div className="flex flex-wrap gap-(--espaco-2)">
          <Botao
            variante="cheio"
            desabilitado={!pronto}
            carregando={enviando}
            onClick={confirmar}
          >
            {enviando ? "Registrando" : "Confirmar"}
          </Botao>
          <Botao variante="contorno" onClick={aoCancelar}>
            Voltar
          </Botao>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-2 p-3 rounded-xl border border-primary/30 bg-primary/5 space-y-2">
      <label className="block">
        <span className="text-xs font-semibold text-slate-600">Anotação (obrigatória)</span>
        <textarea
          value={anotacao}
          onChange={(e) => setAnotacao(e.target.value)}
          placeholder="Diga por que o item sai da lista: repetido ou deixou de valer."
          className="mt-1 w-full min-h-[70px] rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-1 focus:ring-primary"
        />
      </label>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={confirmar}
          disabled={!pronto || enviando}
          className="px-4 py-2 rounded-lg bg-primary text-white text-sm font-semibold disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {enviando ? "Registrando..." : "Confirmar"}
        </button>
        <button
          type="button"
          onClick={aoCancelar}
          className="px-4 py-2 rounded-lg border border-slate-200 text-sm text-slate-600 hover:bg-slate-50"
        >
          Voltar
        </button>
      </div>
    </div>
  );
}

const FORMULARIO: CSSProperties = {
  padding: "var(--espaco-3)",
  border: "var(--espessura-borda) solid var(--cor-borda)",
  borderRadius: "var(--raio)",
  background: "var(--cor-superficie-rebaixada)",
};

const CAIXA_DE_TEXTO: CSSProperties = {
  minHeight: "72px",
  padding: "var(--espaco-2) var(--espaco-3)",
  border: "var(--espessura-borda) solid var(--cor-borda)",
  borderRadius: "var(--raio)",
  background: "var(--cor-superficie)",
  font: "var(--texto-corpo)",
  color: "var(--cor-texto)",
};

const LEGENDA: CSSProperties = { font: "var(--texto-legenda)", color: "var(--cor-texto-secundario)" };

/** "2026-11-10" vira "10/11", a data curta do rodapé do cartão. */
function diaEMes(iso: string): string {
  const [, mes, dia] = iso.slice(0, 10).split("-");
  return `${dia}/${mes}`;
}

const ICONE = { size: 20, strokeWidth: 1.75 } as const;

/** Quantos dias contam como novo no cartão "Novos em 30 dias". */
const DIAS_DE_NOVO = 30;

function emDoisDigitos(numero: number): string {
  return String(numero).padStart(2, "0");
}

/** "5 combinados de como o trabalho deve ser feito, tirados das Atas, em 4 setores." */
export function fraseDasDefinicoes(itens: readonly DefinicaoDeProcesso[]): string {
  const setores = new Set(itens.map((item) => item.setor_nome || SEM_SETOR)).size;
  const combinados = itens.length === 1 ? "1 combinado" : `${itens.length} combinados`;
  const emSetores = setores === 1 ? "em 1 setor" : `em ${setores} setores`;
  return `${combinados} de como o trabalho deve ser feito, tirados das Atas, ${emSetores}.`;
}

/**
 * As Definições de processo no visual novo (issue #2413): a faixa com a frase
 * e os três números, o cartão com o filtro de Setor e os grupos por setor com
 * o cabeçalho neutro (setor não é etapa). Cada definição é um cartão: o
 * Objetivo, o trecho da Ata como citação e o rodapé com o link da Ata e o
 * Tirar da lista. A definição ainda não tem título curto: o cartão abre na
 * linha do Objetivo.
 */
export function DefinicoesDeProcessoNoVisualNovo() {
  const telaEstreita = useTelaEstreita();
  const [itens, setItens] = useState<DefinicaoDeProcesso[] | null>(null);
  const [tirando, setTirando] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [setores, setSetores] = useState<string[]>([]);
  const [filtrosAbertos, setFiltrosAbertos] = useState(false);
  const [agora, setAgora] = useState<number | null>(null);

  const carregar = useCallback(async () => {
    const res = await fetch("/api/definicoes-processo", { headers: await cabecalho() });
    setItens(res.ok ? ((await res.json()) as DefinicaoDeProcesso[]) : []);
  }, []);

  useEffect(() => {
    setAgora(Date.now());
    carregar().catch(() => setItens([]));
  }, [carregar]);

  async function retirar(id: string, anotacao: string) {
    setErro(null);
    try {
      const res = await fetch(`/api/definicoes-processo/${id}/retirar`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(await cabecalho()) },
        body: JSON.stringify({ anotacao }),
      });
      if (!res.ok) {
        const dados = await res.json().catch(() => ({}));
        setErro(typeof dados.detail === "string" ? dados.detail : "Não deu para tirar da lista agora. Tente de novo.");
        return;
      }
      setTirando(null);
      await carregar();
    } catch {
      setErro("Sem conexão. Tente de novo.");
    }
  }

  const todos = itens ?? [];
  const nomesDosSetores = [...new Set(todos.map((item) => item.setor_nome || SEM_SETOR))];
  const desde = agora === null ? null : agora - DIAS_DE_NOVO * 24 * 60 * 60 * 1000;
  const novos =
    desde === null ? 0 : todos.filter((item) => item.created_at && Date.parse(item.created_at) >= desde).length;
  const cartoes: NumeroDoModulo[] | undefined = itens
    ? [
        { rotulo: "Processos definidos", valor: emDoisDigitos(todos.length), icone: <CircleCheck {...ICONE} /> },
        { rotulo: "Setores", valor: emDoisDigitos(nomesDosSetores.length), icone: <CalendarDays {...ICONE} /> },
        { rotulo: "Novos em 30 dias", valor: emDoisDigitos(novos), icone: <Clock {...ICONE} /> },
      ]
    : undefined;
  const filtrados = setores.length ? todos.filter((item) => setores.includes(item.setor_nome || SEM_SETOR)) : todos;

  return (
    // A faixa vai de borda a borda da área de conteúdo, como no Início.
    <div data-definicoes-visual-novo="" className="-mx-4 -mt-4 md:-mx-8 md:-mt-8 flex min-w-0 flex-col">
      <FaixaDoTopo
        modulo="definicoes-de-processo"
        sobre="Reuniões e metas"
        titulo="Definições de processo"
        situacao={
          <span aria-live="polite">{itens ? fraseDasDefinicoes(todos) : "Carregando as definições de processo"}</span>
        }
        cartoes={cartoes}
      />
      <div className="px-5 md:px-6 lg:px-8 pt-4 min-w-0">
        <section aria-label="Definições de processo" className="flex min-w-0 flex-col gap-4" style={CARTAO}>
          {itens === null ? (
            <p style={LEGENDA}>Carregando as definições de processo</p>
          ) : todos.length === 0 ? (
            <p style={{ font: "var(--texto-corpo)", color: "var(--cor-texto-secundario)" }}>
              O que as reuniões do setor combinaram sobre como se faz dali para frente, com o trecho da Ata. Não tem
              responsável nem prazo: é para consultar quando precisar. Nenhuma definição ainda nos setores das
              reuniões que você conduz: elas chegam aqui quando a Ata é enviada com uma linha do tipo Processo.
            </p>
          ) : (
            <>
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                {telaEstreita ? (
                  <Botao
                    variante="contorno"
                    aria-expanded={filtrosAbertos}
                    aria-controls="filtros-das-definicoes"
                    onClick={() => setFiltrosAbertos((antes) => !antes)}
                    className="w-full"
                  >
                    <SlidersHorizontal aria-hidden="true" className="h-4 w-4 shrink-0" />
                    {setores.length ? "Filtros ligados" : "Filtros"}
                  </Botao>
                ) : null}
                {!telaEstreita || filtrosAbertos ? (
                  <div id="filtros-das-definicoes" role="group" aria-label="Filtros das definições">
                    <FiltroEmPilula
                      rotulo="Setor"
                      multiplo
                      todos="Todos os setores"
                      opcoes={nomesDosSetores.map((nome) => ({ valor: nome, texto: nome }))}
                      valores={setores}
                      aoMudar={setSetores}
                    />
                  </div>
                ) : null}
              </div>
              {erro && (
                <Aviso estado="critico" titulo="O item não saiu da lista">
                  {erro}
                </Aviso>
              )}
              <div className="flex min-w-0 flex-col" style={{ gap: "var(--espaco-7)" }}>
                {agrupar(filtrados).map(([setor, doSetor]) => (
                  <section key={setor} aria-label={setor} className="flex min-w-0 flex-col gap-(--espaco-3)">
                    <CabecalhoDeGrupo titulo={setor} contador={doSetor.length} />
                    <ul aria-label={`Definições de processo de ${setor}`} className="flex flex-col gap-(--espaco-3)">
                      {doSetor.map((item) => (
                        <li
                          key={item.id}
                          data-definicao=""
                          className="flex min-w-0 flex-col gap-(--espaco-3)"
                          style={CARTAO_DA_DEFINICAO}
                        >
                          {item.objetivo && (
                            <p className="break-words" style={OBJETIVO}>
                              <span style={{ color: "var(--cor-texto)" }}>Objetivo:</span> {item.objetivo}
                            </p>
                          )}
                          <blockquote data-trecho="" className="break-words" style={CITACAO}>
                            {item.trecho}
                          </blockquote>
                          <div className="flex min-w-0 flex-wrap items-center justify-between gap-(--espaco-3)">
                            <Link
                              href={`/reunioes/${item.id_reuniao}`}
                              className="min-w-0 break-words underline-offset-4 hover:underline"
                              style={{ font: "var(--texto-legenda)", color: "var(--cor-texto-link)" }}
                            >
                              Da Ata: {item.reuniao_titulo || "Reunião sem título"}
                              {item.reuniao_data ? `, ${diaEMes(item.reuniao_data)}` : ""}
                            </Link>
                            {item.pode_retirar && (
                              <Botao variante="contorno" className="max-md:w-full" onClick={() => setTirando(item.id)}>
                                Tirar da lista
                              </Botao>
                            )}
                          </div>
                          {tirando === item.id && (
                            <FormularioDeAnotacao
                              visualNovo
                              aoConfirmar={(anotacao) => retirar(item.id, anotacao)}
                              aoCancelar={() => setTirando(null)}
                            />
                          )}
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}

const CARTAO: CSSProperties = {
  padding: "var(--espaco-5)",
  border: "var(--espessura-borda) solid var(--cor-borda)",
  borderRadius: "var(--raio)",
  background: "var(--cor-superficie)",
};

/** O cartão interno de cada definição: borda e raio, sem sombra. */
const CARTAO_DA_DEFINICAO: CSSProperties = {
  padding: "var(--espaco-5)",
  border: "var(--espessura-borda) solid var(--cor-borda)",
  borderRadius: "var(--raio)",
};

const OBJETIVO: CSSProperties = { margin: 0, font: "var(--texto-legenda)", color: "var(--cor-texto-secundario)" };

/** O trecho da Ata como citação, em caixa de superfície rebaixada. */
const CITACAO: CSSProperties = {
  margin: 0,
  padding: "var(--espaco-3) var(--espaco-4)",
  borderRadius: "var(--raio)",
  background: "var(--cor-superficie-rebaixada)",
  font: "var(--texto-corpo)",
  color: "var(--cor-texto)",
};

export function ListaDeDefinicoesDeProcesso() {
  const [itens, setItens] = useState<DefinicaoDeProcesso[] | null>(null);
  const [tirando, setTirando] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    const res = await fetch("/api/definicoes-processo", { headers: await cabecalho() });
    setItens(res.ok ? ((await res.json()) as DefinicaoDeProcesso[]) : []);
  }, []);

  useEffect(() => {
    carregar().catch(() => setItens([]));
  }, [carregar]);

  async function retirar(id: string, anotacao: string) {
    setErro(null);
    try {
      const res = await fetch(`/api/definicoes-processo/${id}/retirar`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(await cabecalho()) },
        body: JSON.stringify({ anotacao }),
      });
      if (!res.ok) {
        const dados = await res.json().catch(() => ({}));
        setErro(typeof dados.detail === "string" ? dados.detail : "Não deu para tirar da lista agora. Tente de novo.");
        return;
      }
      setTirando(null);
      await carregar();
    } catch {
      setErro("Sem conexão. Tente de novo.");
    }
  }

  if (itens === null) {
    return (
      <div className="flex items-center gap-2 text-sm text-slate-400">
        <Loader2 className="w-4 h-4 animate-spin" /> Carregando as definições de processo...
      </div>
    );
  }

  if (itens.length === 0) {
    return (
      <p className="text-sm text-text-secondary">
        Nenhuma definição de processo nos setores das reuniões que você conduz. Elas chegam aqui quando a ata é
        enviada com uma linha do tipo Processo.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      {erro && (
        <p role="alert" className="text-sm text-red-600">
          {erro}
        </p>
      )}
      {agrupar(itens).map(([setor, doSetor]) => (
        <section key={setor} className="rounded-xl border border-border bg-white p-4 space-y-2">
          <h2 className="text-base text-text">{setor}</h2>
          <ul aria-label={`Definições de processo de ${setor}`} className="divide-y divide-border">
            {doSetor.map((item) => (
              <li key={item.id} className="py-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm text-text break-words">{item.trecho}</p>
                    {item.objetivo && <p className="text-xs text-text-secondary mt-1">Para quê: {item.objetivo}</p>}
                    <p className="text-xs text-text-secondary mt-1">
                      Da ata de {item.reuniao_titulo || "reunião sem título"}
                      {item.reuniao_data ? `, ${dataBr(item.reuniao_data)}` : ""}.
                    </p>
                  </div>
                  {item.pode_retirar && (
                    <button
                      type="button"
                      onClick={() => setTirando(item.id)}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 text-sm text-slate-700 hover:bg-slate-50"
                    >
                      Tirar da lista
                    </button>
                  )}
                </div>
                {tirando === item.id && (
                  <FormularioDeAnotacao
                    visualNovo={false}
                    aoConfirmar={(anotacao) => retirar(item.id, anotacao)}
                    aoCancelar={() => setTirando(null)}
                  />
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
