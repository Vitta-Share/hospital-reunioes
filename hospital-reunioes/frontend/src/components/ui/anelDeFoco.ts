/**
 * O anel do foco dos controles do design system (issue #2391, ADR 0118):
 * 2 px em `cor-foco`, afastado 2 px (seção 4.1 do
 * `docs/design-system/PLATAFORMA.md`).
 *
 * O `*:focus-visible` do `globals.css` fica fora de camada e venceria as
 * utilidades do Tailwind (3 px e canto de 4 px): o `!` segura o anel de 2 px
 * e o canto do controle.
 */
export const ANEL_NO_FOCO =
  "focus-visible:outline-2! focus-visible:outline-solid! focus-visible:outline-offset-2! " +
  "focus-visible:outline-[color:var(--cor-foco)]! focus-visible:rounded-[var(--raio)]!";

/** O mesmo anel, desenhado parado, para a vitrine dos componentes. */
export const ANEL_MOSTRADO = "outline-2 outline-solid outline-offset-2 outline-[color:var(--cor-foco)]";

/**
 * O anel sobre a faixa azul (issue #2464): o mesmo desenho em
 * `cor-foco-sobre-marca`, que aparece sobre o azul-escuro (`hsm.css`,
 * `.cab-modulo :focus-visible`).
 */
export const ANEL_NO_FOCO_SOBRE_A_MARCA =
  "focus-visible:outline-2! focus-visible:outline-solid! focus-visible:outline-offset-2! " +
  "focus-visible:outline-[color:var(--cor-foco-sobre-marca)]! focus-visible:rounded-[var(--raio)]!";

export const ANEL_MOSTRADO_SOBRE_A_MARCA =
  "outline-2 outline-solid outline-offset-2 outline-[color:var(--cor-foco-sobre-marca)]";
