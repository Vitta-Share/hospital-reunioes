"use client";

// As Rotinas no visual novo (issue #2406, o `T.rotinas` do site do diretor
// com a camada `hsm.js`, que as põe em lista): a faixa com os três cartões e,
// num cartão, uma linha por Rotina, nunca cartões lado a lado. Cada linha tem
// o selo pelo ciclo em aberto mais antigo, a frequência, os últimos ciclos e
// as ações; encerrar e escolher a frequência ficam no "⋮".

import { useCallback, useEffect, useState } from "react";
import { CircleAlert, CircleCheck, Clock } from "lucide-react";

import { MolduraDoModulo } from "@/components/layout/MolduraDoModulo";
import { Etiqueta } from "@/components/ui/Etiqueta";
import { FaixaDoTopo, type NumeroDoModulo } from "@/components/ui/FaixaDoTopo";
import { ListaDeLinhas, type ItemDaLista } from "@/components/ui/ListaDeLinhas";
import type { ItemDoMenu } from "@/components/ui/MenuDeMaisOpcoes";
import type { NivelDoPrazo } from "@/components/ui/SeloDeSituacao";
import { UltimosCiclos } from "@/components/ui/UltimosCiclos";
import { createClient } from "@/lib/supabase/client";

import type { Rotina } from "./ListaDeRotinas";
import { ModalDaFrequencia, ModalDeAnotacao } from "./ModalDaRotina";

export interface NumerosDasRotinas {
  no_meu_nome: number;
  das_minhas_reunioes: number;
  ciclos_vencidos: number;
  vencem_hoje: number;
  realizadas_90_dias: number | null;
}

const FREQUENCIA: Record<string, string> = { SEMANAL: "Semanal", QUINZENAL: "Quinzenal", MENSAL: "Mensal" };

type Pedido =
  | { tipo: "nao_realizada"; rotina: Rotina; inicio: string }
  | { tipo: "encerrar"; rotina: Rotina }
  | { tipo: "frequencia"; rotina: Rotina };

async function cabecalho(): Promise<Record<string, string>> {
  const {
    data: { session },
  } = await createClient().auth.getSession();
  return session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {};
}

function doisDigitos(n: number | undefined): string {
  return String(n ?? 0).padStart(2, "0");
}

/** O ciclo em aberto mais antigo: é nele que Realizada e Não realizada agem. */
function maisAntigo(rotina: Rotina) {
  return [...rotina.ciclos_em_aberto].sort((a, b) => a.inicio.localeCompare(b.inicio))[0];
}

/**
 * Pelo prazo, com o ciclo vencido no topo: as ativas pelo fim do ciclo em
 * aberto mais antigo; depois as ativas sem ciclo em aberto; as encerradas
 * no fim.
 */
export function pelaOrdemDoPrazo(rotinas: readonly Rotina[]): Rotina[] {
  const chave = (r: Rotina): [number, string] => {
    if (r.status !== "ATIVA") return [2, r.descricao];
    const ciclo = maisAntigo(r);
    return ciclo ? [0, ciclo.fim] : [1, r.descricao];
  };
  return [...rotinas].sort((a, b) => {
    const [ga, ka] = chave(a);
    const [gb, kb] = chave(b);
    return ga - gb || ka.localeCompare(kb) || a.descricao.localeCompare(b.descricao);
  });
}

function nivel(r: Rotina): NivelDoPrazo {
  const n = r.nivel_do_prazo;
  return typeof n === "number" && n >= 0 && n <= 5 ? (n as NivelDoPrazo) : 0;
}

export function TelaDasRotinas() {
  const [rotinas, setRotinas] = useState<Rotina[] | null>(null);
  const [numeros, setNumeros] = useState<NumerosDasRotinas | null>(null);
  const [pedido, setPedido] = useState<Pedido | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    const headers = await cabecalho();
    const [lista, contas] = await Promise.all([
      fetch("/api/rotinas", { headers }),
      fetch("/api/rotinas/numeros", { headers }),
    ]);
    setRotinas(lista.ok ? ((await lista.json()) as Rotina[]) : []);
    if (contas.ok) setNumeros((await contas.json()) as NumerosDasRotinas);
  }, []);

  useEffect(() => {
    carregar().catch(() => setRotinas([]));
  }, [carregar]);

  // O Início (issue #1944) chega com #rotina-<id>: a rolagem espera a lista.
  const carregou = rotinas !== null;
  useEffect(() => {
    if (!carregou || !window.location.hash.startsWith("#rotina-")) return;
    document.getElementById(decodeURIComponent(window.location.hash.slice(1)))?.scrollIntoView();
  }, [carregou]);

  async function enviar(url: string, corpo?: Record<string, string>) {
    setErro(null);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { ...(corpo ? { "Content-Type": "application/json" } : {}), ...(await cabecalho()) },
        ...(corpo ? { body: JSON.stringify(corpo) } : {}),
      });
      if (!res.ok) {
        const dados = await res.json().catch(() => ({}));
        setErro(typeof dados.detail === "string" ? dados.detail : "Não deu para registrar agora. Tente de novo.");
        return;
      }
      setPedido(null);
      await carregar();
    } catch {
      setErro("Sem conexão. Tente de novo.");
    }
  }

  function item(r: Rotina): ItemDaLista {
    const ciclo = maisAntigo(r);
    const ativa = r.status === "ATIVA";
    const quem = r.e_minha ? "Você é a responsável" : `Responsável: ${r.responsavel_nome || "sem nome"}`;
    const emAberto = r.ciclos_em_aberto.length > 1 ? `${r.ciclos_em_aberto.length} ciclos em aberto` : undefined;
    const menu: ItemDoMenu[] = [];
    if (r.pode_escolher_frequencia) {
      menu.push({ rotulo: "Escolher frequência", aoEscolher: () => setPedido({ tipo: "frequencia", rotina: r }) });
    }
    if (r.pode_encerrar) {
      menu.push({
        rotulo: "Encerrar a Rotina",
        destrutivo: true,
        aoEscolher: () => setPedido({ tipo: "encerrar", rotina: r }),
      });
    }
    const marca = ativa && r.pode_marcar && ciclo;
    return {
      chave: r.id,
      ancora: `rotina-${r.id}`,
      nivel: nivel(r),
      situacao: r.rotulo_do_selo || "Sem prazo",
      titulo: r.descricao,
      contexto: [quem, r.reuniao_titulo, emAberto].filter(Boolean).join(" · "),
      etiqueta: r.frequencia ? <Etiqueta>{FREQUENCIA[r.frequencia]}</Etiqueta> : undefined,
      extra: <UltimosCiclos ciclos={r.ultimos_ciclos ?? []} />,
      acao: marca
        ? { rotulo: "Realizada", aoClicar: () => enviar(`/api/rotinas/${r.id}/ciclos/${ciclo.inicio}/realizada`) }
        : undefined,
      segundaAcao: marca
        ? { rotulo: "Não realizada", aoClicar: () => setPedido({ tipo: "nao_realizada", rotina: r, inicio: ciclo.inicio }) }
        : undefined,
      menu: menu.length ? menu : undefined,
    };
  }

  const pedemHoje = (numeros?.ciclos_vencidos ?? 0) + (numeros?.vencem_hoje ?? 0);
  const situacao = numeros
    ? `${numeros.no_meu_nome} ${numeros.no_meu_nome === 1 ? "Rotina" : "Rotinas"} no seu nome e ${
        numeros.das_minhas_reunioes
      } das Reuniões que você conduz. ${pedemHoje} ${pedemHoje === 1 ? "pede" : "pedem"} a Verificação hoje.`
    : "";
  const cartoes: NumeroDoModulo[] = [
    {
      rotulo: "Ciclos vencidos",
      valor: doisDigitos(numeros?.ciclos_vencidos),
      icone: <CircleAlert size={20} />,
      tom: (numeros?.ciclos_vencidos ?? 0) > 0 ? "critico" : "neutro",
    },
    { rotulo: "Vencem hoje", valor: doisDigitos(numeros?.vencem_hoje), icone: <Clock size={20} /> },
    {
      rotulo: "Realizadas em 90 dias",
      valor: numeros?.realizadas_90_dias === null || numeros === null ? "-" : `${numeros.realizadas_90_dias}%`,
      icone: <CircleCheck size={20} />,
    },
  ];

  const ordenadas = rotinas ? pelaOrdemDoPrazo(rotinas) : [];

  return (
    <MolduraDoModulo
      faixa={
        <FaixaDoTopo modulo="meu-trabalho" sobre="Meu trabalho" titulo="Rotinas" situacao={situacao} cartoes={cartoes} />
      }
    >
      <section
        aria-label="Rotinas"
        className="flex flex-col gap-(--espaco-4) p-(--espaco-5) max-md:p-(--espaco-4)"
        style={{
          minWidth: 0,
          border: "var(--espessura-borda) solid var(--cor-borda)",
          borderRadius: "var(--raio)",
          background: "var(--cor-superficie)",
        }}
      >
        {erro && (
          <p role="alert" style={{ margin: 0, font: "var(--texto-corpo)", color: "var(--cor-critico-texto)" }}>
            {erro}
          </p>
        )}
        {rotinas === null ? (
          <p style={{ margin: 0, color: "var(--cor-texto-secundario)" }}>Carregando as Rotinas...</p>
        ) : ordenadas.length === 0 ? (
          <p style={{ margin: 0, color: "var(--cor-texto-secundario)" }}>
            Nenhuma Rotina no seu nome ou nas Reuniões que você conduz.
          </p>
        ) : (
          <ListaDeLinhas rotulo="Rotinas" itens={ordenadas.map(item)} />
        )}
      </section>

      {pedido?.tipo === "nao_realizada" && (
        <ModalDeAnotacao
          titulo="Não realizada"
          subtitulo={pedido.rotina.descricao}
          pergunta="Por que não foi realizada?"
          rotuloDoBotao="Registrar"
          aoConfirmar={(anotacao) =>
            enviar(`/api/rotinas/${pedido.rotina.id}/ciclos/${pedido.inicio}/nao-realizada`, { anotacao })
          }
          aoFechar={() => setPedido(null)}
        />
      )}
      {pedido?.tipo === "encerrar" && (
        <ModalDeAnotacao
          titulo="Encerrar a Rotina"
          subtitulo={pedido.rotina.descricao}
          pergunta="Por que a Rotina acaba?"
          rotuloDoBotao="Encerrar"
          aoConfirmar={(anotacao) => enviar(`/api/rotinas/${pedido.rotina.id}/encerrar`, { anotacao })}
          aoFechar={() => setPedido(null)}
        />
      )}
      {pedido?.tipo === "frequencia" && (
        <ModalDaFrequencia
          subtitulo={pedido.rotina.descricao}
          aoConfirmar={(frequencia) => enviar(`/api/rotinas/${pedido.rotina.id}/frequencia`, { frequencia })}
          aoFechar={() => setPedido(null)}
        />
      )}
    </MolduraDoModulo>
  );
}
