import type { CSSProperties } from "react";

import { ROTULO_EM_CAIXA_ALTA } from "./rotulo";

/** A faixa do NSP, da mais grave (A) à mais leve (E). */
export type LetraDaGravidade = "A" | "B" | "C" | "D" | "E";

/**
 * A escala de gravidade do núcleo (`PLATAFORMA.md` 4.4): A `gravidade-5`,
 * B `gravidade-4`, C no laranja `#C25200` com branco (o sólido do alerta),
 * D `gravidade-2`, E `gravidade-1`.
 */
const COR_DA_LETRA: Record<LetraDaGravidade, { fundo: string; texto: string }> = {
  A: { fundo: "var(--cor-gravidade-5-fundo)", texto: "var(--cor-gravidade-5-texto)" },
  B: { fundo: "var(--cor-gravidade-4-fundo)", texto: "var(--cor-gravidade-4-texto)" },
  C: { fundo: "var(--cor-alerta-solido)", texto: "var(--cor-alerta-sobre-solido)" },
  D: { fundo: "var(--cor-gravidade-2-fundo)", texto: "var(--cor-gravidade-2-texto)" },
  E: { fundo: "var(--cor-gravidade-1-fundo)", texto: "var(--cor-gravidade-1-texto)" },
};

interface GravidadeProps {
  letra: LetraDaGravidade;
}

/**
 * A gravidade em letra (issue #2392, `PLATAFORMA.md` 4.4): quadrado de 24 px,
 * raio de 8 px, a letra no meio. Quem lê a tela ouve "Gravidade A".
 */
export function Gravidade({ letra }: GravidadeProps) {
  const { fundo, texto } = COR_DA_LETRA[letra];
  const estilo: CSSProperties = {
    ...ROTULO_EM_CAIXA_ALTA,
    justifyContent: "center",
    flex: "none",
    width: "var(--altura-etiqueta)",
    height: "var(--altura-etiqueta)",
    borderRadius: "var(--raio-pequeno)",
    letterSpacing: 0,
    background: fundo,
    color: texto,
  };

  return (
    <span role="img" aria-label={`Gravidade ${letra}`} data-letra={letra} style={estilo}>
      {letra}
    </span>
  );
}
