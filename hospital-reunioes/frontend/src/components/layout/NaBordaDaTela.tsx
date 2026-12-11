import type { ReactNode } from "react";

/**
 * Leva a faixa do topo até a borda da área de conteúdo (issue #2415): o
 * `main` do `AppShell` tem 16 px de respiro no celular e 32 px do tablet para
 * cima, e a faixa é de ponta a ponta, com a própria margem da grade.
 */
export function NaBordaDaTela({ children }: { children: ReactNode }) {
  return <div className="-mx-4 -mt-4 md:-mx-8 md:-mt-8">{children}</div>;
}
