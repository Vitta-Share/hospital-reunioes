import type { ReactNode } from "react";

/**
 * A marca das telas da Tecnologia e da Central de Comando (issue #2414, ADR
 * 0118): o `data-modulo` que as regras do módulo no `globals.css` procuram.
 * Elas só valem sob o `data-visual="hsm"` do `<html>`; sem a chave, a marca
 * não muda nada. O `contents` deixa a caixa fora do layout: os filhos
 * continuam filhos diretos de quem envolve o módulo.
 */
export const MODULO_DA_TECNOLOGIA = "tecnologia";

export function ModuloDaTecnologia({ children }: { children: ReactNode }) {
  return (
    <div data-modulo={MODULO_DA_TECNOLOGIA} className="contents">
      {children}
    </div>
  );
}
