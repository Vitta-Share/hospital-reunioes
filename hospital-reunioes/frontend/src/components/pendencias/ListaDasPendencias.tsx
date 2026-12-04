"use client";

// As Pendências na linha de lista do design system (issue #2406, PRD #2342,
// ADR 0118, `PLATAFORMA.md` 5.1). A Lista agrupa pela etapa da Pendência; o
// Kanban abaixo de 768 px agrupa pelas colunas dele. Em cada grupo o vencido
// vem primeiro, e o selo pinta pelo Nível do prazo que o servidor calculou.

import { Etiqueta } from "@/components/ui/Etiqueta";
import type { EtapaDoGrupo } from "@/components/ui/CabecalhoDeGrupo";
import { ListaDeLinhas, type GrupoDaLista, type ItemDaLista } from "@/components/ui/ListaDeLinhas";
import type { NivelDoPrazo } from "@/components/ui/SeloDeSituacao";
import type { Pendencia, SituacaoPendencia, StatusPendencia } from "@/types";

interface GrupoDaPendencia {
  titulo: string;
  etapa: EtapaDoGrupo;
}

/**
 * A etapa de cada estado gravado da Pendência: pendente aguarda começar, em
 * progresso está em andamento, concluída e cancelada estão encerradas.
 */
const GRUPO_DO_ESTADO: Record<StatusPendencia, GrupoDaPendencia> = {
  PENDENTE: { titulo: "A começar", etapa: "aguarda-comecar" },
  EM_PROGRESSO: { titulo: "Em andamento", etapa: "em-andamento" },
  CONCLUIDO: { titulo: "Concluídas", etapa: "encerrado" },
  CANCELADO: { titulo: "Canceladas", etapa: "encerrado" },
};

/**
 * As colunas do Quadro, na ordem dele: começa pelas Atrasadas, como no site
 * do diretor, e segue com as situações do app (issue #2406). Atrasada e
 * Repactuada não são etapa (são o prazo de uma pendência aberta): o
 * cabeçalho delas fica neutro.
 */
export const COLUNAS_DO_KANBAN: readonly SituacaoPendencia[] = [
  "ATRASADO",
  "PENDENTE",
  "EM_PROGRESSO",
  "REPACTUADA",
  "CONCLUIDO",
  "CANCELADO",
];

export const GRUPO_DA_COLUNA: Record<SituacaoPendencia, GrupoDaPendencia> = {
  PENDENTE: { titulo: "Pendentes", etapa: "aguarda-comecar" },
  EM_PROGRESSO: { titulo: "Em progresso", etapa: "em-andamento" },
  ATRASADO: { titulo: "Atrasadas", etapa: "neutro" },
  CONCLUIDO: { titulo: "Concluídas", etapa: "encerrado" },
  CANCELADO: { titulo: "Canceladas", etapa: "encerrado" },
  REPACTUADA: { titulo: "Repactuadas", etapa: "neutro" },
};

/** O Nível do prazo do servidor; sem ele (ou fora da escala), sem prazo. */
export function nivelDaPendencia(p: Pendencia): NivelDoPrazo {
  const nivel = p.nivel_do_prazo;
  return typeof nivel === "number" && nivel >= 0 && nivel <= 5 ? (nivel as NivelDoPrazo) : 0;
}

export function rotuloDoSelo(p: Pendencia): string {
  return p.rotulo_do_selo || "Sem prazo";
}

/** Vencidos no topo: maior nível primeiro, mantendo a ordem do servidor no empate. */
export function peloPrazo(pendencias: readonly Pendencia[]): Pendencia[] {
  return pendencias
    .map((p, indice) => ({ p, indice }))
    .sort((a, b) => nivelDaPendencia(b.p) - nivelDaPendencia(a.p) || a.indice - b.indice)
    .map(({ p }) => p);
}

interface ListaDasPendenciasProps {
  rotulo: string;
  pendencias: readonly Pendencia[];
  /** `etapa`: a Lista, pelo estado gravado. `coluna`: o Kanban no celular. */
  agruparPor: "etapa" | "coluna";
  setorDe: (p: Pendencia) => string | undefined;
  aoAbrir: (p: Pendencia) => void;
}

export function ListaDasPendencias({ rotulo, pendencias, agruparPor, setorDe, aoAbrir }: ListaDasPendenciasProps) {
  function item(p: Pendencia): ItemDaLista {
    const reuniao = p.reuniao_titulo || (p.id_reuniao ? `Reunião ${p.id_reuniao}` : undefined);
    const contexto = [p.responsavel_nome, setorDe(p), reuniao]
      .filter(Boolean)
      .join(" · ");
    const aberta = p.status === "PENDENTE" || p.status === "EM_PROGRESSO";
    return {
      chave: p.id_acao,
      nivel: nivelDaPendencia(p),
      situacao: rotuloDoSelo(p),
      titulo: p.descricao_acao,
      contexto: contexto || undefined,
      etiqueta: aberta && p.repactuada ? <Etiqueta>Repactuada</Etiqueta> : undefined,
      acao: { rotulo: "Abrir", aoClicar: () => aoAbrir(p) },
    };
  }

  const grupos: GrupoDaLista[] =
    agruparPor === "etapa"
      ? (Object.keys(GRUPO_DO_ESTADO) as StatusPendencia[]).map((estado) => ({
          chave: estado,
          ...GRUPO_DO_ESTADO[estado],
          itens: peloPrazo(pendencias.filter((p) => p.status === estado)).map(item),
        }))
      : COLUNAS_DO_KANBAN.map((coluna) => ({
          chave: coluna,
          ...GRUPO_DA_COLUNA[coluna],
          itens: peloPrazo(pendencias.filter((p) => (p.situacao ?? p.status) === coluna)).map(item),
        }));

  return <ListaDeLinhas rotulo={rotulo} grupos={grupos.filter((grupo) => grupo.itens.length > 0)} />;
}
