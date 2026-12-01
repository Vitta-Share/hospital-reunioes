import type { CSSProperties, ReactNode } from "react";

/**
 * A altura de todo cartão de número (`PLATAFORMA.md` 4.16). Fixa, não mínima:
 * o rótulo comprido corta em vez de esticar o cartão, então os quatro ficam
 * iguais e o topo do módulo não pula ao trocar de aba.
 */
export const ALTURA_DO_CARTAO_DE_NUMERO = "104px";

interface CartaoDeNumeroProps {
  /** O que o número conta, em maiúsculas e minúsculas. Até duas linhas. */
  rotulo: string;
  /** O número já formatado ("12", "87%"). */
  valor: ReactNode;
  /** Ícone de traço à direita, decorativo. */
  icone?: ReactNode;
}

/**
 * Um número do módulo (issue #2402): o rótulo em cima, reservando duas linhas,
 * e o número grande embaixo. Fica sobre a passagem da faixa do topo para a
 * parte clara, por isso leva a sombra elevada.
 */
export function CartaoDeNumero({ rotulo, valor, icone }: CartaoDeNumeroProps) {
  return (
    <div data-cartao-de-numero="" style={CARTAO}>
      <span style={{ display: "flex", flexDirection: "column", minWidth: 0, flex: "1 1 auto" }}>
        <span style={ROTULO}>{rotulo}</span>
        <span style={VALOR}>{valor}</span>
      </span>
      {icone ? (
        <span aria-hidden style={ICONE}>
          {icone}
        </span>
      ) : null}
    </div>
  );
}

const CARTAO: CSSProperties = {
  display: "flex",
  alignItems: "flex-start",
  gap: "var(--espaco-4)",
  height: ALTURA_DO_CARTAO_DE_NUMERO,
  boxSizing: "border-box",
  padding: "var(--espaco-4) var(--espaco-5)",
  overflow: "hidden",
  background: "var(--cor-superficie)",
  borderRadius: "var(--raio)",
  boxShadow: "var(--sombra-elevada)",
  color: "var(--cor-texto)",
};

/** Duas linhas de 16 px: o rótulo de uma linha guarda o lugar da segunda. */
const ROTULO: CSSProperties = {
  display: "-webkit-box",
  WebkitBoxOrient: "vertical",
  WebkitLineClamp: 2,
  height: "32px",
  overflow: "hidden",
  font: "var(--texto-rotulo)",
  color: "var(--cor-texto-secundario)",
};

const VALOR: CSSProperties = {
  marginTop: "var(--espaco-1)",
  font: "var(--texto-numero)",
  fontVariantNumeric: "tabular-nums",
  color: "var(--cor-texto-titulo)",
  whiteSpace: "nowrap",
};

const ICONE: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  flex: "none",
  width: "var(--espaco-8)",
  height: "var(--espaco-8)",
  borderRadius: "var(--raio)",
  background: "var(--cor-superficie-selecionada)",
  color: "var(--cor-acao)",
};
