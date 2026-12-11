import type { ReactNode } from "react";

/**
 * A faixa do topo encostada nas bordas da área da tela (issue #2406): o
 * `main` da casca tem respiro de 16 px no celular e 32 px a partir do tablet,
 * e a faixa azul sai dele para ir de lado a lado, como no site do diretor. O
 * conteúdo abaixo volta para a grade, alinhado ao título da faixa.
 */
export function MolduraDoModulo({ faixa, children }: { faixa: ReactNode; children?: ReactNode }) {
  return (
    <div data-moldura-do-modulo="" className="flex flex-col gap-(--espaco-4)" style={{ minWidth: 0 }}>
      <div className="-mx-4 -mt-4 md:-mx-8 md:-mt-8">{faixa}</div>
      {children}
    </div>
  );
}
