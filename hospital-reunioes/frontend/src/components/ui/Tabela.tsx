"use client";

// A tabela do design system do hospital (issue #2394, PRD #2342, ADR 0118,
// PLATAFORMA 4.8). Feita à mão, como o `Select` da ADR 0012: a tela passa a
// definição das colunas e as linhas, e a tabela cuida do resto. A partir do
// tablet (768 px) é tabela; abaixo dele cada linha vira um cartão com o nome
// da coluna à esquerda de cada valor, e nada rola de lado.

import type { CSSProperties, ReactNode } from "react";

import { useTelaEstreita } from "@/hooks/useTelaEstreita";

/**
 * O que a coluna guarda, que decide o alinhamento dela e do cabeçalho:
 *
 * * `texto` (o padrão): à esquerda.
 * * `numero`: à direita, com algarismos de largura fixa.
 * * `elementos`: cada célula tem só um elemento (selo, etiqueta, atributo,
 *   interruptor). A coluna fica centralizada com o cabeçalho junto, porque
 *   os elementos não têm todos a mesma largura (decisão do diretor, 29/11).
 * * `acao`: à direita; no celular, em largura total, sem nome ao lado.
 */
export type TipoDaColuna = "texto" | "numero" | "elementos" | "acao";

/** O que a tabela diz à célula sobre a linha dela (issue #2406). */
export interface ContextoDaCelula {
  /** A linha leva a única ação cheia da tela: a da primeira linha vencida. */
  acaoCheia: boolean;
}

export interface ColunaDaTabela<L> {
  chave: string;
  titulo: string;
  celula: (linha: L, contexto: ContextoDaCelula) => ReactNode;
  tipo?: TipoDaColuna;
}

interface TabelaProps<L> {
  /** O nome da tabela, lido pelo leitor de tela (a `caption`, ou o nome da lista no celular). */
  legenda: string;
  colunas: readonly ColunaDaTabela<L>[];
  linhas: readonly L[];
  chaveDaLinha: (linha: L) => string;
  /**
   * Se a linha venceu (issue #2406, `PLATAFORMA.md` 4.7): a primeira, na
   * ordem dada, leva a única ação cheia da tela; as outras, de contorno.
   */
  acaoCheiaEm?: (linha: L) => boolean;
}

interface PartesDaTabela<L> extends TabelaProps<L> {
  /** A linha da ação cheia, achada uma vez para as duas formas. */
  linhaCheia: L | undefined;
}

const ALINHAMENTO: Record<TipoDaColuna, CSSProperties["textAlign"]> = {
  texto: "left",
  numero: "right",
  elementos: "center",
  acao: "right",
};

const CAIXA_ALTA: CSSProperties = {
  font: "var(--texto-rotulo)",
  textTransform: "uppercase",
  letterSpacing: "var(--entreletra-caixa-alta)",
};

function estiloDaCelula(tipo: TipoDaColuna): CSSProperties {
  return {
    textAlign: ALINHAMENTO[tipo],
    fontVariantNumeric: tipo === "numero" ? "tabular-nums" : undefined,
  };
}

function TabelaLarga<L>({ legenda, colunas, linhas, chaveDaLinha, linhaCheia }: PartesDaTabela<L>) {
  return (
    <div style={{ overflowX: "auto" }}>
      <table style={{ width: "100%", borderCollapse: "collapse" }}>
        <caption className="sr-only">{legenda}</caption>
        <thead>
          <tr>
            {colunas.map((coluna) => (
              <th
                key={coluna.chave}
                scope="col"
                style={{
                  ...CAIXA_ALTA,
                  ...estiloDaCelula(coluna.tipo ?? "texto"),
                  color: "var(--cor-texto-titulo)",
                  padding: "var(--espaco-2) var(--espaco-3)",
                  borderBottom: "var(--espessura-borda) solid var(--cor-borda-sutil)",
                }}
              >
                {coluna.titulo}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {linhas.map((linha) => (
            <tr key={chaveDaLinha(linha)} className="hover:bg-(--cor-superficie-rebaixada)">
              {colunas.map((coluna) => (
                <td
                  key={coluna.chave}
                  style={{
                    // O atalho `font` vem antes: depois, zeraria o
                    // `font-variant-numeric` da coluna de número.
                    font: "var(--texto-corpo)",
                    ...estiloDaCelula(coluna.tipo ?? "texto"),
                    padding: "var(--espaco-3)",
                  }}
                >
                  {coluna.celula(linha, { acaoCheia: linha === linhaCheia })}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TabelaEmCartoes<L>({ legenda, colunas, linhas, chaveDaLinha, linhaCheia }: PartesDaTabela<L>) {
  const comNome = colunas.filter((coluna) => coluna.tipo !== "acao");
  const acoes = colunas.filter((coluna) => coluna.tipo === "acao");
  return (
    <ul aria-label={legenda} className="flex flex-col" style={{ gap: "var(--espaco-3)" }}>
      {linhas.map((linha) => (
        <li
          key={chaveDaLinha(linha)}
          style={{
            padding: "var(--espaco-4)",
            border: "var(--espessura-borda) solid var(--cor-borda)",
            borderRadius: "var(--raio)",
            background: "var(--cor-superficie)",
          }}
        >
          <dl className="flex flex-col" style={{ gap: "var(--espaco-3)" }}>
            {comNome.map((coluna) => (
              <div
                key={coluna.chave}
                className="flex items-start justify-between"
                style={{ gap: "var(--espaco-3)" }}
              >
                <dt className="shrink-0" style={{ ...CAIXA_ALTA, color: "var(--cor-texto-secundario)" }}>
                  {coluna.titulo}
                </dt>
                <dd
                  className="min-w-0"
                  style={{
                    font: "var(--texto-corpo)",
                    textAlign: "right",
                    overflowWrap: "anywhere",
                    fontVariantNumeric: coluna.tipo === "numero" ? "tabular-nums" : undefined,
                  }}
                >
                  {coluna.celula(linha, { acaoCheia: linha === linhaCheia })}
                </dd>
              </div>
            ))}
          </dl>
          {acoes.map((coluna) => (
            <div key={coluna.chave} className="flex flex-col" style={{ marginTop: "var(--espaco-3)" }}>
              {coluna.celula(linha, { acaoCheia: linha === linhaCheia })}
            </div>
          ))}
        </li>
      ))}
    </ul>
  );
}

/**
 * A tabela que vira cartão no celular. Cada coluna diz o seu `tipo`, que
 * decide o alinhamento da célula e do cabeçalho juntos.
 */
export function Tabela<L>(props: TabelaProps<L>) {
  const estreita = useTelaEstreita();
  const linhaCheia = props.acaoCheiaEm ? props.linhas.find(props.acaoCheiaEm) : undefined;
  return estreita ? (
    <TabelaEmCartoes {...props} linhaCheia={linhaCheia} />
  ) : (
    <TabelaLarga {...props} linhaCheia={linhaCheia} />
  );
}
