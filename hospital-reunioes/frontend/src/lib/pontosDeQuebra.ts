/**
 * Os pontos de quebra do app, em pixels (ADR 0118, decisão 6; issue #2386).
 *
 * O lugar único é o `@theme` do `globals.css`, de onde o Tailwind tira o
 * `sm:`, o `md:`, o `lg:`, o `xl:` e o `2xl:`. Este objeto é o espelho dele
 * para o código que precisa do ponto em JavaScript (`matchMedia`, conta de
 * largura); o `pontosDeQuebra.test.ts` trava os dois iguais. Nenhuma largura
 * de quebra se escreve à mão fora daqui: o mesmo teste varre o `src/`.
 *
 * * `sm` 490: acaba o celular (até 489 px).
 * * `md` 768: o tablet; abaixo dele o menu lateral some e o Kanban vira lista.
 * * `lg` 1040: começa o computador.
 * * `xl` 1280: o Quadro da Tecnologia em colunas (ADR 0090).
 * * `2xl` 1600: a página guarda o lugar do painel lateral da conversa
 *   (issue #1957).
 */
export const PONTOS_DE_QUEBRA = {
  sm: 490,
  md: 768,
  lg: 1040,
  xl: 1280,
  "2xl": 1600,
} as const;

export type PontoDeQuebra = keyof typeof PONTOS_DE_QUEBRA;

/** A consulta de mídia da tela com o ponto ou mais, a mesma do `sm:`/`lg:`. */
export function aPartirDe(ponto: PontoDeQuebra): string {
  return `(min-width: ${PONTOS_DE_QUEBRA[ponto]}px)`;
}

/** A consulta de mídia da tela mais estreita que o ponto, a do `max-md:`. */
export function abaixoDe(ponto: PontoDeQuebra): string {
  return `(max-width: ${PONTOS_DE_QUEBRA[ponto] - 1}px)`;
}
