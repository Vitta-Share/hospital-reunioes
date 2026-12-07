import type { CSSProperties } from "react";

/**
 * O texto do selo, da etiqueta e da letra de gravidade: rótulo 12/16 em caixa
 * alta, com o espaço entre letras do núcleo e numa linha só
 * (`PLATAFORMA.md` 2.1 e 4.3).
 */
export const ROTULO_EM_CAIXA_ALTA: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  boxSizing: "border-box",
  font: "var(--texto-rotulo)",
  letterSpacing: "var(--entreletra-caixa-alta)",
  textTransform: "uppercase",
  whiteSpace: "nowrap",
};
