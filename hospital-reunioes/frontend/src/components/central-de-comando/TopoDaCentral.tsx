"use client";

/**
 * O topo da Central de Comando no visual novo (issue #2414, PRD #2342, ADR
 * 0118): a faixa com "Administração · Central de Comando", o título da aba, a
 * frase de situação com os números do período e o propósito; os quatro
 * cartões (Visitantes, Contatos gerados, Seguidores, Nota no Google) e as
 * abas do módulo (Visão geral, Objetivos, Google, Instagram), que substituem
 * a navegação da Central pelo menu.
 *
 * Mora no layout da Central: na troca de aba o App Router mantém o layout, e
 * os cartões não fazem uma ida a mais ao servidor por aba. Os números saem de
 * uma leitura só da Visão Geral (`contatos` e `nota_no_google` entraram nela
 * para isso), relida só quando o período muda.
 */

import { useEffect, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { Globe, MessageCircle, Star, Users } from "lucide-react";

import { Abas, type AbaDeLink } from "@/components/ui/Abas";
import { FaixaDoTopo, type NumeroDoModulo } from "@/components/ui/FaixaDoTopo";
import { getAuthToken } from "@/hooks/useAuth";
import { BASE_CENTRAL } from "@/lib/central-de-comando/api";
import { formatarInteiro } from "@/lib/central-de-comando/formato";
import { diasDoPeriodo, lerPeriodo, type Periodo } from "@/lib/central-de-comando/periodo";

import type { VisaoGeralPayload } from "./VisaoGeral";

const RAIZ = "/admin/central-de-comando";

export const SOBRE_DA_CENTRAL = "Administração · Central de Comando";

/**
 * Os Objetivos do catálogo (`backend/app/services/central_de_comando/objetivos/catalogo.py`),
 * para o título da faixa na lente e o contador da aba. Os em construção não contam.
 */
export const OBJETIVOS_DO_CATALOGO: readonly { id: string; nome: string; emConstrucao?: boolean }[] = [
  { id: "site-visitantes", nome: "Atrair mais visitantes pro site" },
  { id: "instagram-seguidores", nome: "Crescer no Instagram" },
  { id: "instagram-engajamento", nome: "Aumentar o engajamento no Instagram" },
  { id: "site-area", nome: "Levar mais gente para uma Área do site", emConstrucao: true },
  { id: "contatos", nome: "Gerar mais contatos" },
  { id: "google-reputacao", nome: "Melhorar a nota no Google" },
];

type AbaDaCentral = "visao-geral" | "objetivos" | "dados-do-google" | "instagram";

const TITULO_DA_ABA: Record<AbaDaCentral, string> = {
  "visao-geral": "Central de Comando",
  objetivos: "Objetivos",
  "dados-do-google": "Site, pelo Google",
  instagram: "Instagram",
};

/** A aba e, na lente, o Objetivo aberto, pelo endereço. */
export function abaDoEndereco(caminho: string): { aba: AbaDaCentral; objetivo: string | null } {
  const resto = caminho.startsWith(RAIZ) ? caminho.slice(RAIZ.length).replace(/^\/+/, "") : "";
  const [primeiro, segundo] = resto.split("/");
  if (primeiro === "objetivos") return { aba: "objetivos", objetivo: segundo || null };
  if (primeiro === "dados-do-google" || primeiro === "instagram") return { aba: primeiro, objetivo: null };
  return { aba: "visao-geral", objetivo: null };
}

/** A frase de situação com os números do período; sem os números, só o período. */
export function situacaoDaCentral(dados: VisaoGeralPayload | null, periodo: Periodo): string {
  const dias = `Nos últimos ${diasDoPeriodo(periodo)} dias`;
  if (!dados) return `${dias}, os números do Site e do Instagram.`;
  const partes: string[] = [];
  if (dados.visitantes.estado === "ok") {
    const visitantes = `${dias} o Site teve ${formatarInteiro(dados.visitantes.atual)} visitantes`;
    partes.push(
      typeof dados.contatos === "number"
        ? `${visitantes} e gerou ${formatarInteiro(dados.contatos)} contatos.`
        : `${visitantes}.`,
    );
  }
  if (dados.instagram.estado === "ok") {
    partes.push(`O Instagram ganhou ${formatarInteiro(dados.instagram.seguidores.crescimento)} seguidores.`);
  }
  return partes.length > 0 ? partes.join(" ") : `${dias}, os números do Site e do Instagram.`;
}

/** A nota com uma casa, na vírgula do português. */
function formatarNota(nota: number): string {
  return nota.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

export function cartoesDaCentral(dados: VisaoGeralPayload | null): NumeroDoModulo[] {
  const nada = "-";
  const visitantes = dados?.visitantes.estado === "ok" ? formatarInteiro(dados.visitantes.atual) : nada;
  const contatos = typeof dados?.contatos === "number" ? formatarInteiro(dados.contatos) : nada;
  const seguidores = dados?.instagram.estado === "ok" ? formatarInteiro(dados.instagram.seguidores.total) : nada;
  const nota = typeof dados?.nota_no_google?.nota === "number" ? formatarNota(dados.nota_no_google.nota) : nada;
  return [
    { rotulo: "Visitantes", valor: visitantes, icone: <Globe size={20} />, href: `${RAIZ}/dados-do-google` },
    { rotulo: "Contatos gerados", valor: contatos, icone: <MessageCircle size={20} />, href: `${RAIZ}/dados-do-google` },
    { rotulo: "Seguidores", valor: seguidores, icone: <Users size={20} />, href: `${RAIZ}/instagram` },
    { rotulo: "Nota no Google", valor: nota, icone: <Star size={20} />, href: `${RAIZ}/objetivos/google-reputacao` },
  ];
}

export function abasDaCentral(periodo: string | null): AbaDeLink[] {
  const consulta = periodo ? `?periodo=${periodo}` : "";
  return [
    { id: "visao-geral", rotulo: "Visão geral", href: `${RAIZ}/visao-geral${consulta}` },
    {
      id: "objetivos",
      rotulo: "Objetivos",
      href: `${RAIZ}/objetivos`,
      contador: OBJETIVOS_DO_CATALOGO.filter((o) => !o.emConstrucao).length,
    },
    { id: "dados-do-google", rotulo: "Google", href: `${RAIZ}/dados-do-google${consulta}` },
    { id: "instagram", rotulo: "Instagram", href: `${RAIZ}/instagram${consulta}` },
  ];
}

export function TopoDaCentral() {
  const caminho = usePathname() ?? "";
  const parametros = useSearchParams();
  const escolhido = parametros?.get("periodo") ?? null;
  const periodo = lerPeriodo(escolhido);
  const { aba, objetivo } = abaDoEndereco(caminho);
  const [dados, setDados] = useState<VisaoGeralPayload | null>(null);

  useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        const token = await getAuthToken();
        if (!token) return;
        const resposta = await fetch(`${BASE_CENTRAL}/visao-geral?periodo=${periodo}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!resposta.ok) return;
        const lido = (await resposta.json()) as VisaoGeralPayload;
        if (vivo) setDados(lido);
      } catch {
        // Sem os números, os cartões ficam com o traço; a tela de baixo conta o porquê.
      }
    })();
    return () => {
      vivo = false;
    };
  }, [periodo]);

  const titulo = objetivo
    ? (OBJETIVOS_DO_CATALOGO.find((o) => o.id === objetivo)?.nome ?? TITULO_DA_ABA.objetivos)
    : TITULO_DA_ABA[aba];

  return (
    <div className="mb-(--espaco-6) min-w-0">
      <FaixaDoTopo
        modulo="central-de-comando"
        sobre={SOBRE_DA_CENTRAL}
        titulo={titulo}
        situacao={situacaoDaCentral(dados, periodo)}
        cartoes={cartoesDaCentral(dados)}
      />
      <div className="min-w-0 overflow-x-auto pt-(--espaco-4)" data-abas-do-modulo="">
        <Abas variante="link" rotulo="Telas da Central de Comando" abas={abasDaCentral(escolhido)} atual={aba} />
      </div>
    </div>
  );
}
