"use client";

// O estado comum da Lista, do Quadro e das Concluídas no visual novo (issue
// #2406): a sessão, as Pendências do recorte, os filtros que moram na URL, o
// "De quem", a busca e a Pendência aberta no detalhe. As três abas leem a
// mesma coisa; cada uma mostra a sua parte.

import { useCallback, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { useCurrentParticipante } from "@/hooks/useCurrentParticipante";
import { useFacilitadores } from "@/hooks/useFacilitadores";
import { isSuperAdmin } from "@/lib/auth";
import { fetchParticipantesAtivos } from "@/lib/participantes";
import { comFiltros, type FiltrosDaTela } from "@/lib/pendencias/filtrosNaUrl";
import { createClient } from "@/lib/supabase/client";
import type { ComandoPendencia, Pendencia } from "@/types";

/** "No meu nome", "Das minhas Reuniões" ou "Todas". */
export type DeQuem = "meu" | "reunioes" | "todas";

export interface ParticipanteDaLista {
  id: string;
  nome_completo: string;
  setor?: string;
}

export interface FiltrosDoModulo {
  de: DeQuem;
  setor: string[];
  responsavel: string[];
  facilitador: string[];
  prazo_de: string;
  prazo_ate: string;
  criticas: boolean;
  reuniao: string;
}

/** Acima disso a tela avisa que a lista veio cortada. */
export const LIMITE_DA_LISTA = 500;

function lista(params: URLSearchParams, chave: string): string[] {
  return (params.get(chave) ?? "").split(",").filter(Boolean);
}

/**
 * Os filtros que chegam na URL. "De quem" começa em "No meu nome"; quem
 * chega com um recorte (a Reunião, o responsável, o Facilitador) vê todas
 * desse recorte.
 */
export function filtrosDaUrl(params: URLSearchParams): FiltrosDoModulo {
  const filtros: Omit<FiltrosDoModulo, "de"> = {
    setor: lista(params, "setor"),
    responsavel: lista(params, "responsavel"),
    facilitador: lista(params, "facilitador"),
    prazo_de: params.get("prazo_de") ?? "",
    prazo_ate: params.get("prazo_ate") ?? "",
    criticas: params.get("criticas") === "true",
    reuniao: params.get("reuniao") ?? "",
  };
  const pedido = params.get("de");
  const comRecorte = Boolean(filtros.reuniao || filtros.responsavel.length || filtros.facilitador.length);
  const de: DeQuem =
    pedido === "meu" || pedido === "reunioes" || pedido === "todas" ? pedido : comRecorte ? "todas" : "meu";
  return { de, ...filtros };
}

function paraUrl(filtros: FiltrosDoModulo): FiltrosDaTela {
  return { ...filtros, de: filtros.de === "meu" ? "" : filtros.de };
}

/** Se a aberta vence em até 3 dias, ou já venceu: o recorte das Críticas de hoje. */
function critica(p: Pendencia, hoje: Date): boolean {
  if (p.atrasada) return true;
  if ((p.status !== "PENDENTE" && p.status !== "EM_PROGRESSO") || !p.prazo) return false;
  const prazo = new Date(p.prazo + "T00:00:00");
  const dias = Math.ceil((prazo.getTime() - hoje.getTime()) / (1000 * 60 * 60 * 24));
  return dias >= 0 && dias <= 3;
}

export function usePendenciasDoModulo() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const { participante: eu, loading: carregandoEu } = useCurrentParticipante();
  const { facilitadores } = useFacilitadores();

  const [token, setToken] = useState<string | null>(null);
  const [userRole, setUserRole] = useState("");
  const [participantes, setParticipantes] = useState<ParticipanteDaLista[]>([]);
  const [pendencias, setPendencias] = useState<Pendencia[]>([]);
  const [total, setTotal] = useState(0);
  const [carregando, setCarregando] = useState(true);
  const [filtros, setFiltros] = useState<FiltrosDoModulo>(() => filtrosDaUrl(searchParams));
  const [busca, setBusca] = useState("");
  const [selecionada, setSelecionada] = useState<Pendencia | null>(null);
  const [acaoInicial, setAcaoInicial] = useState<ComandoPendencia | null>(null);

  useEffect(() => {
    let viva = true;
    createClient()
      .auth.getSession()
      .then(({ data: { session } }) => {
        if (!viva) return;
        const tk = session?.access_token ?? null;
        setToken(tk);
        setUserRole(session?.user?.user_metadata?.role || "coordenador");
        if (tk) fetchParticipantesAtivos<ParticipanteDaLista>(tk).then(setParticipantes).catch(console.error);
        else setCarregando(false);
      });
    return () => {
      viva = false;
    };
  }, []);

  const meuId = eu?.id;
  // "No meu nome" e "Das minhas Reuniões" esperam saber quem é a pessoa.
  const esperaQuemE = filtros.de !== "todas" && !meuId && carregandoEu;

  useEffect(() => {
    if (!token || esperaQuemE) return;
    let viva = true;
    const params = new URLSearchParams({ limit: String(LIMITE_DA_LISTA) });
    const responsaveis = filtros.responsavel.length ? filtros.responsavel : filtros.de === "meu" && meuId ? [meuId] : [];
    const facilitadoresDoFiltro = filtros.facilitador.length
      ? filtros.facilitador
      : filtros.de === "reunioes" && meuId
        ? [meuId]
        : [];
    if (responsaveis.length) params.append("responsavel_id", responsaveis.join(","));
    if (facilitadoresDoFiltro.length) params.append("facilitador_id", facilitadoresDoFiltro.join(","));
    if (filtros.setor.length) params.append("setor", filtros.setor.join(","));
    if (filtros.prazo_de) params.append("prazo_de", filtros.prazo_de);
    if (filtros.prazo_ate) params.append("prazo_ate", filtros.prazo_ate);
    if (filtros.reuniao) params.append("id_reuniao", filtros.reuniao);
    setCarregando(true);
    fetch(`/api/pendencias?${params.toString()}`, { headers: { Authorization: `Bearer ${token}` } })
      .then(async (res) => {
        if (!viva || !res.ok) return;
        setTotal(Number(res.headers.get("X-Total-Count") ?? 0));
        setPendencias(await res.json());
      })
      .catch(console.error)
      .finally(() => {
        if (viva) setCarregando(false);
      });
    return () => {
      viva = false;
    };
  }, [token, esperaQuemE, meuId, filtros]);

  /** Muda os filtros e leva a URL junto: as abas passam o mesmo recorte adiante. */
  const mudarFiltros = useCallback(
    (parcial: Partial<FiltrosDoModulo>) => {
      const novos = { ...filtros, ...parcial };
      setFiltros(novos);
      router.replace(comFiltros(pathname, searchParams, paraUrl(novos)), { scroll: false });
    },
    [filtros, router, pathname, searchParams],
  );

  const setorDe = useCallback(
    (p: Pendencia) => participantes.find((pt) => pt.id === p.responsavel_id)?.setor || undefined,
    [participantes],
  );

  const visiveis = useMemo(() => {
    const termo = busca.trim().toLocaleLowerCase("pt-BR");
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);
    return pendencias.filter((p) => {
      if (filtros.setor.length && !filtros.setor.includes(setorDe(p) ?? "")) return false;
      // "Das minhas Reuniões" são as de outra pessoa nas Reuniões que eu conduzo.
      if (filtros.de === "reunioes" && !filtros.facilitador.length && meuId && p.responsavel_id === meuId) return false;
      if (filtros.criticas && !critica(p, hoje)) return false;
      if (!termo) return true;
      const onde = [p.descricao_acao, p.responsavel_nome, p.co_responsavel_nome, setorDe(p)]
        .filter(Boolean)
        .join(" ")
        .toLocaleLowerCase("pt-BR");
      return onde.includes(termo);
    });
  }, [pendencias, filtros, busca, setorDe, meuId]);

  function atualizar(nova: Pendencia) {
    setPendencias((atuais) =>
      atuais.map((p) => (p.id_acao === nova.id_acao ? { ...nova, total_comentarios: p.total_comentarios } : p)),
    );
    setSelecionada((atual) => (atual && atual.id_acao === nova.id_acao ? nova : atual));
  }

  function abrir(p: Pendencia, acao: ComandoPendencia | null = null) {
    setAcaoInicial(acao);
    setSelecionada(p);
  }

  return {
    eu,
    meuId,
    superAdmin: isSuperAdmin(eu),
    token,
    userRole,
    participantes,
    facilitadores,
    pendencias: visiveis,
    todas: pendencias,
    total,
    carregando,
    filtros,
    mudarFiltros,
    busca,
    setBusca,
    setorDe,
    selecionada,
    acaoInicial,
    abrir,
    fechar: () => setSelecionada(null),
    atualizar,
  };
}

export type ModuloDasPendencias = ReturnType<typeof usePendenciasDoModulo>;
