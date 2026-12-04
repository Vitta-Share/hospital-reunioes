"use client";

/**
 * O topo comum às telas da Ouvidoria no visual novo (issue #2407, PRD #2342):
 * a faixa com a sobrelinha, o título, a situação e as ações; os quatro
 * números do módulo, os mesmos em todas as abas; e a fileira de abas, com a
 * aba da rota marcada. Fila, Painel, Avaliações, Responsáveis, Triagem de
 * e-mail, Pontos e Prazos abrem com ele.
 *
 * Os números saem do índice (`/api/ouvidoria/protocolos`) e a porcentagem de
 * `/api/ouvidoria/metricas` nos últimos 90 dias. A tela que já leu o índice
 * passa a lista e o topo não pede de novo.
 */

import { useEffect, useState, type ReactNode } from "react";
import { AlertCircle, CircleCheck, ClipboardList, Clock } from "lucide-react";

import { Abas } from "@/components/ui/Abas";
import { FaixaDoTopo, type NumeroDoModulo } from "@/components/ui/FaixaDoTopo";
import { podeVerAvaliacoes } from "@/lib/ouvidoria/avaliacoes";
import type { ManifestacaoIndice } from "@/lib/ouvidoria/fila";
import {
  abasDoModulo,
  doisAlgarismos,
  inicioDos90Dias,
  numerosDaOuvidoria,
  type AbaDaOuvidoria,
} from "@/lib/ouvidoria/modulo";
import { hojeNoHospital, percentualRespondidoNoPrazo, podeVerPainel } from "@/lib/ouvidoria/painel";
import { podeVerTriagemDeEmail } from "@/lib/ouvidoria/triagem-email";
import { createClient } from "@/lib/supabase/client";

/** A margem da grade, a mesma da faixa: 20, 24 e 32 px. */
export const MARGEM_DA_GRADE = "px-5 md:px-6 lg:px-8";

/** O cartão branco que guarda a lista da tela, o `.cartao.bloco` da referência. */
export const CARTAO_BRANCO = {
  minWidth: 0,
  padding: "var(--espaco-5)",
  borderRadius: "var(--raio)",
  background: "var(--cor-superficie)",
  border: "var(--espessura-borda) solid var(--cor-borda)",
} as const;

async function lerJson<T>(url: string, token: string): Promise<T | null> {
  try {
    const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

/** O que o topo lê por conta própria. `null` é "não leu", nunca zero. */
interface LeiturasDoTopo {
  manifestacoes: ManifestacaoIndice[] | null;
  noPrazo90: number | null;
  paraRevisar: number | null;
  triagemPendente: number | null;
}

function useLeiturasDoTopo(
  perfil: string | null | undefined,
  manifestacoesDaTela: readonly ManifestacaoIndice[] | null | undefined,
  noventaDiasDaTela: number | null | undefined
): LeiturasDoTopo {
  const [lido, setLido] = useState<LeiturasDoTopo>({
    manifestacoes: null,
    noPrazo90: null,
    paraRevisar: null,
    triagemPendente: null,
  });
  const lerOIndice = manifestacoesDaTela === undefined;
  const lerOs90Dias = noventaDiasDaTela === undefined;

  useEffect(() => {
    let vivo = true;
    (async () => {
      const {
        data: { session },
      } = await createClient().auth.getSession();
      const token = session?.access_token;
      if (!token || !vivo) return;
      const doPainel = podeVerPainel(perfil) && lerOs90Dias;
      const [indice, metricas, revisar, triagem] = await Promise.all([
        lerOIndice ? lerJson<{ protocolos: ManifestacaoIndice[] }>("/api/ouvidoria/protocolos", token) : null,
        doPainel
          ? lerJson<{ prazo?: { trechos?: { trecho: string; percentual_cumprido: number | null }[] } }>(
              `/api/ouvidoria/metricas?inicio=${inicioDos90Dias(hojeNoHospital())}`,
              token
            )
          : null,
        podeVerAvaliacoes(perfil) ? lerJson<{ total: number }>("/api/ouvidoria/avaliacoes/para-revisar", token) : null,
        podeVerTriagemDeEmail(perfil)
          ? lerJson<{ emails: { estado: string }[] }>("/api/ouvidoria/triagem-email", token)
          : null,
      ]);
      if (!vivo) return;
      setLido({
        manifestacoes: indice?.protocolos ?? null,
        noPrazo90: metricas ? percentualRespondidoNoPrazo(metricas.prazo) : null,
        paraRevisar: typeof revisar?.total === "number" ? revisar.total : null,
        triagemPendente: triagem ? (triagem.emails ?? []).filter((e) => e.estado === "pendente").length : null,
      });
    })();
    return () => {
      vivo = false;
    };
  }, [perfil, lerOIndice, lerOs90Dias]);

  return lido;
}

/** Os quatro cartões do módulo; o de 90 dias só para o Perfil da Ouvidoria. */
export function cartoesDaOuvidoria(
  manifestacoes: readonly ManifestacaoIndice[] | null,
  noPrazo90: number | null,
  comNoventaDias: boolean
): NumeroDoModulo[] {
  const numeros = manifestacoes ? numerosDaOuvidoria(manifestacoes) : null;
  const valor = (n: number | undefined) => (n === undefined ? "-" : doisAlgarismos(n));
  const cartoes: NumeroDoModulo[] = [
    {
      rotulo: "Aguardando validação",
      valor: valor(numeros?.aguardandoValidacao),
      icone: <ClipboardList size={20} />,
      href: "/ouvidoria",
    },
    {
      rotulo: "Prazo estourado",
      valor: valor(numeros?.estourados),
      icone: <AlertCircle size={20} />,
      href: "/ouvidoria/painel",
      tom: numeros && numeros.estourados > 0 ? "critico" : "neutro",
    },
    {
      rotulo: "Vencem em 2 dias úteis",
      valor: valor(numeros?.vencemEmDoisDias),
      icone: <Clock size={20} />,
      href: "/ouvidoria/painel",
    },
  ];
  if (comNoventaDias) {
    cartoes.push({
      rotulo: "Respondidos no prazo em 90 dias",
      valor: noPrazo90 === null ? "-" : `${Math.round(noPrazo90)}%`,
      icone: <CircleCheck size={20} />,
      href: "/ouvidoria/painel",
    });
  }
  return cartoes;
}

interface TopoDaOuvidoriaProps {
  /** A aba da rota, marcada com `aria-current="page"`. */
  aba: AbaDaOuvidoria;
  perfil: string | null | undefined;
  /** "Qualidade e segurança" na Fila, "Ouvidoria" nas outras abas. */
  sobre?: string;
  titulo: string;
  situacao: ReactNode;
  acao?: ReactNode;
  acaoDeApoio?: ReactNode;
  /** O índice que a tela já leu; sem ele, o topo lê. */
  manifestacoes?: readonly ManifestacaoIndice[] | null;
  /** A porcentagem de 90 dias que a tela já leu (o Painel); sem ela, o topo lê. */
  noPrazo90?: number | null;
}

export function TopoDaOuvidoria({
  aba,
  perfil,
  sobre = "Ouvidoria",
  titulo,
  situacao,
  acao,
  acaoDeApoio,
  manifestacoes,
  noPrazo90,
}: TopoDaOuvidoriaProps) {
  const lido = useLeiturasDoTopo(perfil, manifestacoes, noPrazo90);
  const lista = manifestacoes === undefined ? lido.manifestacoes : manifestacoes;
  const numeros = lista ? numerosDaOuvidoria(lista) : null;
  const abas = abasDoModulo(perfil, {
    fila: lista ? lista.filter((m) => m.status !== "encerrado" && !m.arquivado).length : null,
    painel: numeros ? numeros.estourados : null,
    avaliacoes: lido.paraRevisar,
    triagem: lido.triagemPendente,
  });
  return (
    <>
      <FaixaDoTopo
        modulo="ouvidoria"
        sobre={sobre}
        titulo={titulo}
        situacao={situacao}
        acao={acao}
        acaoDeApoio={acaoDeApoio}
        cartoes={cartoesDaOuvidoria(lista, noPrazo90 === undefined ? lido.noPrazo90 : noPrazo90, podeVerPainel(perfil))}
      />
      {abas.length > 1 ? (
        <div className={`${MARGEM_DA_GRADE} pt-(--espaco-4) min-w-0`} data-abas-do-modulo="">
          <Abas variante="link" rotulo="Telas da Ouvidoria" abas={abas} atual={aba} />
        </div>
      ) : null}
    </>
  );
}
