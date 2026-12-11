import type { ReactNode } from "react";

/**
 * A marca das telas do Comitê de Conduta (issue #2410, ADR 0118): o
 * `data-modulo` que as regras do módulo no `globals.css` procuram. Elas só
 * valem sob o `data-visual="hsm"` do `<html>`; sem a chave, a marca não muda
 * nada. O `contents` deixa a caixa fora do layout: os filhos continuam
 * filhos diretos de quem envolve o módulo.
 */
export const MODULO_DA_CONDUTA = "conduta";

export function ModuloDaConduta({ children }: { children: ReactNode }) {
  return (
    <div data-modulo={MODULO_DA_CONDUTA} className="contents">
      {children}
    </div>
  );
}
