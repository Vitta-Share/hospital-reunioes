import { Fragment, type ReactNode } from "react";

// Os pares de dados do design system (issue #2464, PRD #2342): o `dl.pares`
// do site do diretor. Rótulo e valor em duas colunas a partir do tablet; no
// celular, o rótulo em cima do valor.

export interface ParDeDados {
  rotulo: string;
  valor: ReactNode;
}

interface ParesDeDadosProps {
  pares: readonly ParDeDados[];
}

export function ParesDeDados({ pares }: ParesDeDadosProps) {
  return (
    <dl
      data-pares-de-dados=""
      className="m-0 grid grid-cols-[minmax(120px,max-content)_1fr] max-md:grid-cols-1 gap-x-(--espaco-5) gap-y-(--espaco-2) max-md:gap-y-(--espaco-1)"
      style={{ font: "var(--texto-corpo)" }}
    >
      {pares.map((par) => (
        <Fragment key={par.rotulo}>
          <dt style={{ color: "var(--cor-texto-secundario)" }}>{par.rotulo}</dt>
          <dd className="max-md:mb-(--espaco-2)" style={{ margin: 0, minWidth: 0, color: "var(--cor-texto)" }}>
            {par.valor}
          </dd>
        </Fragment>
      ))}
    </dl>
  );
}
