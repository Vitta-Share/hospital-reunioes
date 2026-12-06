"use client";

import type { CSSProperties } from "react";

import { Tabela, type ColunaDaTabela } from "@/components/ui/Tabela";

interface TabelaDosPopsProps<L> {
  /** O nome da tabela, lido pelo leitor de tela. */
  legenda: string;
  colunas: readonly ColunaDaTabela<L>[];
  linhas: readonly L[];
  chaveDaLinha: (linha: L) => string;
  carregando?: boolean;
  /** O que a tela diz quando não há linha: o que falta e o que fazer. */
  vazio: { titulo: string; dica?: string };
}

const CAIXA: CSSProperties = {
  padding: "var(--espaco-8) var(--espaco-4)",
  border: "var(--espessura-borda) solid var(--cor-borda)",
  borderRadius: "var(--raio)",
  background: "var(--cor-superficie)",
  textAlign: "center",
};

/**
 * A tabela das telas de POPs no visual novo (issue #2412, ADR 0118): a
 * `Tabela` do design system, que vira cartão no celular e não rola de lado,
 * com o carregando e o vazio que a tabela não desenha.
 */
export function TabelaDosPops<L>({ carregando, vazio, ...tabela }: TabelaDosPopsProps<L>) {
  if (carregando) {
    return (
      <p role="status" style={{ ...CAIXA, font: "var(--texto-corpo)", color: "var(--cor-texto-secundario)" }}>
        Carregando…
      </p>
    );
  }
  if (tabela.linhas.length === 0) {
    return (
      <div style={CAIXA}>
        <p style={{ font: "var(--texto-corpo)", color: "var(--cor-texto)" }}>{vazio.titulo}</p>
        {vazio.dica && (
          <p style={{ font: "var(--texto-legenda)", color: "var(--cor-texto-secundario)", marginTop: "var(--espaco-1)" }}>
            {vazio.dica}
          </p>
        )}
      </div>
    );
  }
  return <Tabela {...tabela} />;
}
