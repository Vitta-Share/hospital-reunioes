import type { CSSProperties, ReactNode } from "react";

import { ROTULO_EM_CAIXA_ALTA } from "./rotulo";

/** Os estados da classificação: alta em vermelho claro, moderada em laranja claro. */
type EstadoDaEtiqueta = "critico" | "alerta" | "atencao" | "sucesso" | "informacao";

/** As famílias de expressão, para a etiqueta do módulo (`NUCLEO.md` 3.10). */
type FamiliaDaEtiqueta =
  | "dourado"
  | "coral"
  | "magenta"
  | "violeta"
  | "turquesa"
  | "verde"
  | "azul"
  | "vermelho"
  | "laranja"
  | "amarelo";

export type TomDaEtiqueta = "neutro" | EstadoDaEtiqueta | FamiliaDaEtiqueta;

const ESTADOS: readonly string[] = ["critico", "alerta", "atencao", "sucesso", "informacao"];

/**
 * Sempre o tom claro da família: fundo 100 e texto 800. O estado tem o par
 * `fundo`/`texto`; a família de expressão, o par `suave`/`texto`. O neutro usa
 * o cinza claro do pacote, porque não há papel de cor para "sem estado".
 */
function corDoTom(tom: TomDaEtiqueta): { fundo: string; texto: string } {
  if (tom === "neutro") return { fundo: "var(--cinza-100)", texto: "var(--cinza-800)" };
  if (ESTADOS.includes(tom)) return { fundo: `var(--cor-${tom}-fundo)`, texto: `var(--cor-${tom}-texto)` };
  return { fundo: `var(--cor-${tom}-suave)`, texto: `var(--cor-${tom}-texto)` };
}

interface EtiquetaProps {
  /** O tom claro da família; sem tom, neutra. */
  tom?: TomDaEtiqueta;
  children: ReactNode;
}

/**
 * A etiqueta (issue #2392, `PLATAFORMA.md` 4.4): tipo, papel, frequência ou
 * classificação. 24 px de altura, raio de 8 px, largura do texto e caixa alta
 * 12/16. A cor cheia é do selo de situação; a etiqueta fica no tom claro.
 */
export function Etiqueta({ tom = "neutro", children }: EtiquetaProps) {
  const { fundo, texto } = corDoTom(tom);
  const estilo: CSSProperties = {
    ...ROTULO_EM_CAIXA_ALTA,
    height: "var(--altura-etiqueta)",
    padding: "0 var(--espaco-2)",
    borderRadius: "var(--raio-pequeno)",
    background: fundo,
    color: texto,
  };

  return (
    <span data-tom={tom} style={estilo}>
      {children}
    </span>
  );
}
