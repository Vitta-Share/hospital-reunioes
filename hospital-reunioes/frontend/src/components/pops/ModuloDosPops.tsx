import type { ReactNode } from "react";

/**
 * A marca das telas de POPs (issue #2412, ADR 0118): o `data-modulo` que a
 * regra do módulo no `globals.css` procura. Ela só vale sob o
 * `data-visual="hsm"` do `<html>`; sem a chave, a marca não muda nada. O
 * `contents` deixa a caixa fora do layout: os filhos continuam filhos diretos
 * de quem envolve o módulo.
 */
export const MODULO_DOS_POPS = "pops";

export function ModuloDosPops({ children }: { children: ReactNode }) {
  return (
    <div data-modulo={MODULO_DOS_POPS} className="contents">
      {children}
    </div>
  );
}
