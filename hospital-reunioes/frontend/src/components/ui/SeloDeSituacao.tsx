import type { CSSProperties } from "react";

import { ROTULO_EM_CAIXA_ALTA } from "./rotulo";

/**
 * O Nível do prazo (CONTEXT.md, ADR 0118): 5 vencido, 4 vence hoje, 3 vence
 * em até 2 dias úteis ou parado aguardando alguém, 2 no prazo, 1 concluído,
 * 0 sem prazo. Quem calcula é o servidor; a tela só passa adiante.
 */
export type NivelDoPrazo = 0 | 1 | 2 | 3 | 4 | 5;

/**
 * A cor de cada nível, da tabela do `PLATAFORMA.md` 4.3. O nível 0 usa o
 * cinza que a própria tabela nomeia: não há papel de estado para "sem prazo",
 * e a gravidade 1 tem o mesmo cinza mas não pode pintar prazo (RN-71).
 */
const COR_DO_NIVEL: Record<NivelDoPrazo, { fundo: string; texto: string }> = {
  5: { fundo: "var(--cor-critico-solido)", texto: "var(--cor-critico-sobre-solido)" },
  4: { fundo: "var(--cor-alerta-solido)", texto: "var(--cor-alerta-sobre-solido)" },
  3: { fundo: "var(--cor-atencao-solido)", texto: "var(--cor-atencao-sobre-solido)" },
  2: { fundo: "var(--cor-informacao-solido)", texto: "var(--cor-informacao-sobre-solido)" },
  1: { fundo: "var(--cor-sucesso-solido)", texto: "var(--cor-sucesso-sobre-solido)" },
  0: { fundo: "var(--cinza-200)", texto: "var(--cinza-800)" },
};

interface SeloDeSituacaoProps {
  /** O Nível do prazo que o servidor calculou. Nunca a cor. */
  nivel: NivelDoPrazo;
  /** O que o selo diz, em até 20 letras ("Vencido há 4 dias"). */
  rotulo: string;
  /**
   * A largura enxuta da tela, em px, que a lista calcula pelo rótulo mais
   * longo (`PLATAFORMA.md` 4.3). Sem ela, o selo tem a largura do texto.
   */
  largura?: number;
}

/**
 * O selo de situação (issue #2392, `PLATAFORMA.md` 4.3): a âncora da linha,
 * só preenchimento em cor viva, 32 px de altura e uma linha de texto em caixa
 * alta. A cor vem do nível; o nível fica exposto em `data-nivel`.
 */
export function SeloDeSituacao({ nivel, rotulo, largura }: SeloDeSituacaoProps) {
  const { fundo, texto } = COR_DO_NIVEL[nivel];
  const estilo: CSSProperties = {
    ...FORMA_DO_SELO,
    width: largura === undefined ? undefined : `${largura}px`,
    background: fundo,
    color: texto,
  };

  return (
    <span
      data-nivel={nivel}
      title={rotulo}
      style={estilo}
    >
      <span style={UMA_LINHA}>{rotulo}</span>
    </span>
  );
}

/**
 * 32 px de altura, raio de 12 px, texto em caixa alta 12/16 centralizado, 16 px
 * de respiro de cada lado e largura entre 96 e 152 px (`PLATAFORMA.md` 4.3).
 */
const FORMA_DO_SELO: CSSProperties = {
  ...ROTULO_EM_CAIXA_ALTA,
  justifyContent: "center",
  flex: "none",
  height: "var(--altura-selo)",
  minWidth: "var(--largura-selo-min)",
  maxWidth: "var(--largura-selo)",
  padding: "0 var(--espaco-4)",
  borderRadius: "var(--raio)",
};

/**
 * Uma linha só: o que não cabe vira reticências. O corte é pela largura, não
 * pela contagem de letras (com 120 px para o texto, um rótulo de 18 letras já
 * corta), então o selo leva o texto inteiro no `title` sempre.
 */
const UMA_LINHA: CSSProperties = {
  minWidth: 0,
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
};
