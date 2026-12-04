import type { ReactNode } from "react";

interface LeiauteDoCasoProps {
  principal: ReactNode;
  /** O quadro "O que fazer agora" e os cartões de apoio. */
  lateral?: ReactNode;
}

/**
 * O leiaute da página de caso (issue #2408), abaixo do cartão do caso: a
 * coluna principal e a lateral de 340 px, presa no alto ao rolar, com 16 px
 * entre elas. Abaixo de 1100 px vira uma coluna só, e a lateral vem depois da
 * principal.
 */
export function LeiauteDoCaso({ principal, lateral }: LeiauteDoCasoProps) {
  return (
    <div
      data-leiaute-do-caso=""
      className="grid grid-cols-1 items-start gap-(--espaco-4) min-[1100px]:grid-cols-[minmax(0,1fr)_340px]"
      style={{ marginTop: "var(--espaco-4)", minWidth: 0 }}
    >
      <div data-coluna-principal="" className="flex min-w-0 flex-col gap-(--espaco-4)">
        {principal}
      </div>
      {lateral ? (
        <aside
          data-coluna-lateral=""
          aria-label="Ações do caso"
          className="flex min-w-0 flex-col gap-(--espaco-4) min-[1100px]:sticky min-[1100px]:top-(--espaco-4)"
        >
          {lateral}
        </aside>
      ) : null}
    </div>
  );
}

/** Um cartão da coluna principal: branco, borda, raio, 20 px de respiro. */
export function CartaoDoCaso({ children, rotulo }: { children: ReactNode; rotulo?: string }) {
  return (
    <section
      aria-label={rotulo}
      data-cartao-da-coluna=""
      className="min-w-0 p-(--espaco-5)"
      style={{
        background: "var(--cor-superficie)",
        border: "var(--espessura-borda) solid var(--cor-borda)",
        borderRadius: "var(--raio)",
      }}
    >
      {children}
    </section>
  );
}
