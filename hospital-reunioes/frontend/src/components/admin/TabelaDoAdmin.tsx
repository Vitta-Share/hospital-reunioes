"use client";

// A tabela das telas do Admin (issue #2415, PRD #2342, ADR 0118). Recebe as
// mesmas propriedades do `DataTable` de hoje, para a tela não ter duas
// definições de coluna. Com a chave do visual novo desligada, é o próprio
// `DataTable`; ligada, é a `Tabela` do design system, que vira cartão no
// celular, com o selo de situação na primeira coluna e os filtros atrás do
// botão "Filtros" no celular.

import type { ReactNode } from "react";
import { Loader2 } from "lucide-react";

import { Botao } from "@/components/ui/Botao";
import { larguraEnxuta } from "@/components/ui/ListaDeLinhas";
import { SeloDeSituacao, type NivelDoPrazo } from "@/components/ui/SeloDeSituacao";
import { Tabela, type ColunaDaTabela, type TipoDaColuna } from "@/components/ui/Tabela";
import { useVisualNovo } from "@/hooks/useVisualNovo";

import { DataTable, type Column, type DataTablePagination } from "./DataTable";
import { FiltrosNoCelular } from "./FiltrosNoCelular";

/** O que o selo da linha diz e o Nível do prazo que o servidor mandou, quando o módulo tem prazo. */
export interface SituacaoDaLinha {
  rotulo: string;
  nivel_do_prazo?: NivelDoPrazo | null;
}

interface TabelaDoAdminProps<T> {
  /** O nome da tabela, lido pelo leitor de tela. */
  legenda: string;
  columns: Column<T>[];
  data: T[];
  loading?: boolean;
  emptyState?: { title: string; hint?: string };
  onRowClick?: (row: T) => void;
  rowActions?: (row: T) => ReactNode;
  toolbar?: ReactNode;
  pagination?: DataTablePagination;
  getRowKey?: (row: T, index: number) => string;
  /** O selo da linha, um por linha, à esquerda. Sem ele, a linha não tem selo. */
  situacao?: (row: T) => SituacaoDaLinha;
}

const TIPO_PELO_ALINHAMENTO: Record<NonNullable<Column<unknown>["align"]>, TipoDaColuna> = {
  left: "texto",
  center: "elementos",
  right: "numero",
};

/**
 * A largura do selo, igual em toda a tela: a do rótulo mais longo, estimada em
 * 8 px por letra e 4 por espaço, com o respiro do selo (`PLATAFORMA.md` 4.3).
 */
function larguraDoSelo(rotulos: readonly string[]): number {
  const texto = Math.max(0, ...rotulos.map((r) => [...r].reduce((soma, letra) => soma + (letra === " " ? 4 : 8), 0)));
  return larguraEnxuta(texto);
}

/** Cinza quando o módulo não tem prazo: o nível 0, "sem prazo". */
function nivelDaLinha(situacao: SituacaoDaLinha): NivelDoPrazo {
  return situacao.nivel_do_prazo ?? 0;
}

function TabelaDoDesignSystem<T>({
  legenda,
  columns,
  data,
  loading,
  emptyState,
  onRowClick,
  rowActions,
  toolbar,
  pagination,
  getRowKey,
  situacao,
}: TabelaDoAdminProps<T>) {
  const chaves = new Map(data.map((linha, i) => [linha, getRowKey ? getRowKey(linha, i) : String(i)]));
  const largura = situacao ? larguraDoSelo(data.map((linha) => situacao(linha).rotulo)) : 0;

  const colunas: ColunaDaTabela<T>[] = [
    ...(situacao
      ? [
          {
            chave: "__situacao",
            titulo: "Situação",
            tipo: "elementos" as const,
            celula: (linha: T) => {
              const s = situacao(linha);
              return <SeloDeSituacao nivel={nivelDaLinha(s)} rotulo={s.rotulo} largura={largura} />;
            },
          },
        ]
      : []),
    ...columns.map((c) => ({
      chave: c.key,
      titulo: c.header,
      tipo: TIPO_PELO_ALINHAMENTO[c.align ?? "left"],
      celula: (linha: T) =>
        c.render ? c.render(linha) : String((linha as Record<string, unknown>)[c.key] ?? "-"),
    })),
    ...(rowActions
      ? [
          {
            chave: "__acoes",
            titulo: "Ações",
            tipo: "acao" as const,
            celula: (linha: T) => (
              <div className="flex flex-wrap items-center justify-end" style={{ gap: "var(--espaco-2)" }}>
                {rowActions(linha)}
              </div>
            ),
          },
        ]
      : onRowClick
        ? [
            {
              chave: "__abrir",
              titulo: "Ações",
              tipo: "acao" as const,
              celula: (linha: T) => (
                <Botao variante="contorno" tamanho="linha" onClick={() => onRowClick(linha)}>
                  Abrir
                </Botao>
              ),
            },
          ]
        : []),
  ];

  return (
    <div className="flex flex-col" style={{ gap: "var(--espaco-4)", minWidth: 0 }}>
      {toolbar ? <FiltrosNoCelular>{toolbar}</FiltrosNoCelular> : null}
      {loading ? (
        <p
          className="flex items-center justify-center"
          style={{ gap: "var(--espaco-2)", padding: "var(--espaco-10) 0", color: "var(--cor-texto-secundario)" }}
        >
          <Loader2 aria-hidden className="animate-spin" size={20} />
          Carregando…
        </p>
      ) : data.length === 0 && emptyState ? (
        <div style={{ padding: "var(--espaco-10) var(--espaco-4)", textAlign: "center" }}>
          <p style={{ font: "var(--texto-corpo)", color: "var(--cor-texto)" }}>{emptyState.title}</p>
          {emptyState.hint ? (
            <p style={{ font: "var(--texto-legenda)", color: "var(--cor-texto-secundario)" }}>{emptyState.hint}</p>
          ) : null}
        </div>
      ) : (
        <Tabela legenda={legenda} colunas={colunas} linhas={data} chaveDaLinha={(linha) => chaves.get(linha) ?? ""} />
      )}
      {pagination ? <Paginacao pagination={pagination} quantos={data.length} /> : null}
    </div>
  );
}

function Paginacao({ pagination, quantos }: { pagination: DataTablePagination; quantos: number }) {
  const { page, pageSize, total, onPageChange } = pagination;
  const ultima = quantos < pageSize || (total !== undefined && page * pageSize >= total);
  return (
    <div className="flex flex-wrap items-center justify-between" style={{ gap: "var(--espaco-3)" }}>
      <span style={{ font: "var(--texto-legenda)", color: "var(--cor-texto-secundario)" }}>
        {total !== undefined ? `Página ${page} de ${Math.max(1, Math.ceil(total / pageSize))}` : `Página ${page}`}
      </span>
      <div className="flex" style={{ gap: "var(--espaco-2)" }}>
        <Botao variante="contorno" tamanho="linha" desabilitado={page <= 1} onClick={() => onPageChange(page - 1)}>
          Anterior
        </Botao>
        <Botao variante="contorno" tamanho="linha" desabilitado={ultima} onClick={() => onPageChange(page + 1)}>
          Próxima
        </Botao>
      </div>
    </div>
  );
}

interface AcaoDeIconeProps {
  /** O nome da ação, no `title` e para o leitor de tela. */
  titulo: string;
  onClick: () => void;
  /** Excluir, revogar: o vermelho só aparece ao passar o ponteiro. */
  destrutiva?: boolean;
  children: ReactNode;
}

/**
 * As ações de apoio da linha, ao lado do botão de contorno: só o ícone, com
 * 32 px no computador e 44 px de toque no celular (`PLATAFORMA.md` 2.2).
 */
export function AcaoDeIcone({ titulo, onClick, destrutiva, children }: AcaoDeIconeProps) {
  return (
    <button
      type="button"
      title={titulo}
      aria-label={titulo}
      onClick={onClick}
      className={
        "inline-flex shrink-0 items-center justify-center size-(--altura-botao-linha) max-md:size-(--altura-toque-min) " +
        "rounded-(--raio) text-(--cor-texto-secundario) hover:bg-(--cor-superficie-rebaixada) " +
        (destrutiva ? "hover:text-(--cor-critico-texto) " : "hover:text-(--cor-acao) ") +
        "transition-colors duration-(--tempo-hover) motion-reduce:transition-none"
      }
    >
      {children}
    </button>
  );
}

/**
 * A tabela do Admin. Com a chave desligada, o `DataTable` de hoje, igual; com
 * a chave ligada, a tabela do design system.
 */
export function TabelaDoAdmin<T>(props: TabelaDoAdminProps<T>) {
  const visualNovo = useVisualNovo();
  if (!visualNovo) {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { legenda, situacao, ...deHoje } = props;
    return <DataTable {...deHoje} />;
  }
  return <TabelaDoDesignSystem {...props} />;
}
