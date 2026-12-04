"use client";

// O topo comum de Pendências no visual novo (issue #2406, o `cabPend` do site
// do diretor): a faixa, os quatro cartões e as abas Lista, Quadro e
// Concluídas. Mora no layout, então não muda de lugar nem de tamanho ao
// trocar de aba. Os números vêm de `/pendencias/stats`, do recorte inteiro de
// quem olha, sem os filtros da lista.

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { CalendarDays, CircleAlert, CircleCheck, Clock } from "lucide-react";

import { Abas } from "@/components/ui/Abas";
import { ANEL_NO_FOCO_SOBRE_A_MARCA } from "@/components/ui/anelDeFoco";
import { FaixaDoTopo, type NumeroDoModulo } from "@/components/ui/FaixaDoTopo";
import { comFiltros } from "@/lib/pendencias/filtrosNaUrl";
import { createClient } from "@/lib/supabase/client";
import type { PendenciaStats } from "@/types";

import { MolduraDoModulo } from "@/components/layout/MolduraDoModulo";

/** "7" vira "07", como nos cartões do site do diretor. */
export function doisDigitos(n: number | undefined): string {
  return String(n ?? 0).padStart(2, "0");
}

export function porcentagem(n: number | null | undefined): string {
  return n === null || n === undefined ? "-" : `${n}%`;
}

/** As abas do módulo: cada uma é uma tela. */
const ABAS = [
  { id: "lista", rotulo: "Lista", caminho: "/pendencias" },
  { id: "quadro", rotulo: "Quadro", caminho: "/pendencias/kanban" },
  { id: "concluidas", rotulo: "Concluídas", caminho: "/pendencias/concluidas" },
] as const;

function abaDoCaminho(caminho: string): string {
  if (caminho.startsWith("/pendencias/kanban")) return "quadro";
  if (caminho.startsWith("/pendencias/concluidas")) return "concluidas";
  return "lista";
}

export function TopoDasPendencias() {
  const caminho = usePathname();
  const searchParams = useSearchParams();
  const [stats, setStats] = useState<PendenciaStats | null>(null);

  useEffect(() => {
    let viva = true;
    createClient()
      .auth.getSession()
      .then(async ({ data: { session } }) => {
        if (!session?.access_token) return;
        const res = await fetch("/api/pendencias/stats", {
          headers: { Authorization: `Bearer ${session.access_token}` },
        });
        if (viva && res.ok) setStats(await res.json());
      })
      .catch(console.error);
    return () => {
      viva = false;
    };
  }, []);

  const abertas = stats ? (stats.pendente ?? 0) + (stats.em_progresso ?? 0) + (stats.atrasado ?? 0) + (stats.repactuada ?? 0) : undefined;
  const fechadas = stats ? (stats.concluido ?? 0) + (stats.cancelado ?? 0) : undefined;
  const atrasadas = stats?.atrasado ?? 0;

  const situacao = stats
    ? `${stats.no_meu_nome ?? 0} no seu nome e ${stats.das_minhas_reunioes ?? 0} das Reuniões que você conduz. ${atrasadas} ${
        atrasadas === 1 ? "passou" : "passaram"
      } do prazo.`
    : "";

  const cartoes: NumeroDoModulo[] = [
    {
      rotulo: "Passaram do prazo",
      valor: doisDigitos(stats?.atrasado),
      icone: <CircleAlert size={20} />,
      tom: atrasadas > 0 ? "critico" : "neutro",
    },
    { rotulo: "Vencem em 48 horas", valor: doisDigitos(stats?.vencem_48_horas), icone: <Clock size={20} /> },
    {
      rotulo: "Contestações para você",
      valor: doisDigitos(stats?.contestacoes_para_voce),
      icone: <CalendarDays size={20} />,
    },
    { rotulo: "No prazo em 90 dias", valor: porcentagem(stats?.no_prazo_90_dias), icone: <CircleCheck size={20} /> },
  ];

  return (
    <MolduraDoModulo
      faixa={
        <FaixaDoTopo
          modulo="meu-trabalho"
          sobre="Meu trabalho"
          titulo="Pendências"
          situacao={situacao}
          cartoes={cartoes}
          acao={
            <Link
              href="/reunioes"
              // O botão "clara" da faixa (`Botao`), como link: leva a outra tela.
              className={`inline-flex items-center justify-center no-underline h-(--altura-botao) max-md:h-(--altura-botao-celular) max-md:w-full px-(--espaco-5) rounded-(--raio) bg-(--branco) text-(--marinho-900) hover:bg-(--cor-acao-suave-hover) ${ANEL_NO_FOCO_SOBRE_A_MARCA}`}
              style={{ font: "var(--texto-botao)", textTransform: "uppercase", letterSpacing: "var(--entreletra-caixa-alta)" }}
            >
              Ver as Reuniões de origem
            </Link>
          }
        />
      }
    >
      <Abas
        variante="link"
        rotulo="Telas de Pendências"
        atual={abaDoCaminho(caminho)}
        abas={ABAS.map((aba) => ({
          id: aba.id,
          rotulo: aba.rotulo,
          href: comFiltros(aba.caminho, searchParams, {}),
          contador: aba.id === "lista" ? abertas : aba.id === "concluidas" ? fechadas : undefined,
        }))}
      />
    </MolduraDoModulo>
  );
}
