"use client";

import { useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";

export interface AbaDoGrupo {
  id: string;
  /** Gravado em maiúsculas e minúsculas; a caixa alta vem do estilo. */
  rotulo: string;
  /** Quantos itens a aba agrupa; sem contador, não aparece. */
  contador?: number;
}

/**
 * `linha`: as abas da lista (4.6), sobre uma divisória, com a barra de 2 px
 * embaixo da ativa. `encaixada`: o controle encaixado (4.16), um grupo de
 * botões dentro de uma caixa, para as abas do módulo e "Mês · Semana · Lista".
 */
export type VarianteDasAbas = "linha" | "encaixada";

interface AbasProps {
  /** O nome do grupo para leitores de tela ("Agrupamento"). */
  rotulo: string;
  abas: readonly AbaDoGrupo[];
  /** O `id` da aba escolhida. */
  ativa: string;
  aoTrocar: (id: string) => void;
  variante?: VarianteDasAbas;
  /** O `id` do painel que as abas mostram, para o `aria-controls`. */
  idDoPainel?: string;
}

const ROTULO: CSSProperties = {
  font: "var(--texto-botao)",
  textTransform: "uppercase",
  letterSpacing: "var(--entreletra-caixa-alta)",
  whiteSpace: "nowrap",
};

/** Largura de base da barra; a medida da aba vem pela escala, que anima sem mexer no layout. */
const LARGURA_DA_BARRA = 100;

/** Para onde cada tecla leva, a partir da aba em foco; `null` é tecla que não é das abas. */
function destino(tecla: string, atual: number, total: number): number | null {
  if (tecla === "ArrowRight") return (atual + 1) % total;
  if (tecla === "ArrowLeft") return (atual - 1 + total) % total;
  if (tecla === "Home") return 0;
  if (tecla === "End") return total - 1;
  return null;
}

function estiloDaAba(variante: VarianteDasAbas, ativa: boolean): CSSProperties {
  if (variante === "encaixada") {
    return {
      ...ROTULO,
      padding: "0 var(--espaco-3)",
      borderRadius: "var(--raio)",
      background: ativa ? "var(--cor-acao)" : "transparent",
      color: ativa ? "var(--cor-texto-sobre-cor)" : "var(--cor-texto)",
    };
  }
  return {
    ...ROTULO,
    padding: "0 var(--espaco-4)",
    background: "transparent",
    color: ativa ? "var(--cor-acao)" : "var(--cor-texto-secundario)",
    // A caixa da linha rola de lado e corta o que passa da borda; o anel de foco
    // do app (3 px afastado 2 px, globals.css) vem 5 px para dentro e aparece inteiro.
    outlineOffset: "-5px",
  };
}

function estiloDoContador(variante: VarianteDasAbas, ativa: boolean): CSSProperties {
  const base: CSSProperties = {
    minWidth: "var(--espaco-5)",
    height: "var(--espaco-5)",
    padding: "0 var(--espaco-1)",
    borderRadius: "var(--raio-caixa-selecao)",
    font: "var(--texto-rotulo)",
    letterSpacing: 0,
    fontVariantNumeric: "tabular-nums",
  };
  if (!ativa) return { ...base, background: "var(--cor-superficie-rebaixada)", color: "var(--cor-texto)" };
  if (variante === "encaixada") {
    return { ...base, background: "var(--cor-realce-sobre-marca)", color: "var(--cor-texto-sobre-cor)" };
  }
  return { ...base, background: "var(--cor-acao-suave-pressionado)", color: "var(--cor-acao-suave-texto)" };
}

function estiloDaCaixa(variante: VarianteDasAbas): CSSProperties {
  if (variante === "encaixada") {
    return {
      display: "inline-flex",
      gap: "var(--espaco-1)",
      padding: "var(--espaco-1)",
      borderRadius: "calc(var(--raio) + var(--espaco-1))",
      border: "var(--espessura-borda) solid var(--cor-borda)",
      background: "var(--cor-superficie)",
      maxWidth: "100%",
      overflowX: "auto",
    };
  }
  return {
    position: "relative",
    display: "flex",
    gap: "var(--espaco-1)",
    borderBottom: "var(--espessura-borda) solid var(--cor-borda)",
    overflowX: "auto",
    overflowY: "hidden",
  };
}

/**
 * As abas do design system (issue #2393, `PLATAFORMA.md` 4.6 e 4.16).
 * Controladas: a tela guarda a aba ativa e recebe a troca por `aoTrocar`.
 *
 * Teclado no padrão de abas do WAI-ARIA, com ativação automática: só a ativa
 * entra na ordem do Tab; as setas para os lados andam e escolhem, dando a
 * volta nas pontas; Home e End vão às pontas.
 */
export function Abas({ rotulo, abas, ativa, aoTrocar, variante = "linha", idDoPainel }: AbasProps) {
  const botoes = useRef<(HTMLButtonElement | null)[]>([]);
  const [barra, setBarra] = useState({ x: 0, largura: 0 });
  const indiceAtivo = Math.max(
    0,
    abas.findIndex((aba) => aba.id === ativa),
  );

  // A barra mede a aba ativa a cada troca e desliza até ela.
  useLayoutEffect(() => {
    const botao = botoes.current[indiceAtivo];
    if (!botao) return;
    setBarra({ x: botao.offsetLeft, largura: botao.offsetWidth });
  }, [indiceAtivo, abas]);

  function aoApertar(evento: KeyboardEvent<HTMLButtonElement>, indice: number) {
    const proximo = destino(evento.key, indice, abas.length);
    if (proximo === null) return;
    evento.preventDefault();
    botoes.current[proximo]?.focus();
    aoTrocar(abas[proximo].id);
  }

  return (
    <div role="tablist" aria-label={rotulo} style={estiloDaCaixa(variante)}>
      {abas.map((aba, indice) => {
        const escolhida = indice === indiceAtivo;
        return (
          <button
            key={aba.id}
            ref={(elemento) => {
              botoes.current[indice] = elemento;
            }}
            type="button"
            role="tab"
            id={`aba-${aba.id}`}
            aria-selected={escolhida}
            aria-controls={idDoPainel}
            tabIndex={escolhida ? 0 : -1}
            onClick={() => aoTrocar(aba.id)}
            onKeyDown={(evento) => aoApertar(evento, indice)}
            className="inline-flex h-(--altura-aba-celular) shrink-0 cursor-pointer items-center gap-2 border-0 md:h-(--altura-aba)"
            style={estiloDaAba(variante, escolhida)}
          >
            {aba.rotulo}
            {aba.contador !== undefined && (
              <span data-contador className="inline-flex items-center justify-center" style={estiloDoContador(variante, escolhida)}>
                {aba.contador}
              </span>
            )}
          </button>
        );
      })}
      {variante === "linha" && (
        <span
          data-indicador
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 left-0 motion-reduce:transition-none!"
          style={{
            width: `${LARGURA_DA_BARRA}px`,
            height: "2px",
            background: "var(--cor-acao)",
            transformOrigin: "left",
            transform: `translateX(${barra.x}px) scaleX(${barra.largura / LARGURA_DA_BARRA})`,
            transition: "transform var(--tempo-transicao) var(--curva)",
          }}
        />
      )}
    </div>
  );
}
