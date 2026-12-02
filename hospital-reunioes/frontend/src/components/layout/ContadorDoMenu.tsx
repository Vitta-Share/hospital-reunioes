import type { ContadoresDoMenu } from "@/hooks/useContadoresDoMenu";
import type { NavItem } from "./itensDoMenu";

type Chave = NonNullable<NavItem["contador"]>;

/** O número de cada contador, pela resposta de `GET /api/inicio/contadores-do-menu`. */
const NUMERO: Record<Chave, (c: ContadoresDoMenu) => number> = {
  pendencias: (c) => c.pendencias_atrasadas,
  rotinas: (c) => c.rotinas,
  pops: (c) => c.pops,
  ouvidoria: (c) => c.ouvidoria,
  nsp: (c) => c.nsp,
};

interface Props {
  chave: Chave;
  contadores: ContadoresDoMenu | null | undefined;
}

/**
 * O contador ao lado do item do menu (issue #2462, PLATAFORMA.md 3.2): 24 px,
 * só preenchimento. Pendências conta o que passou do prazo, em vermelho; os
 * outros contam o que espera a pessoa. A frase vai no `aria-label` e na dica,
 * porque um "3" sozinho não diz nada. Sem número, ou zero, não aparece.
 */
export function ContadorDoMenu({ chave, contadores }: Props) {
  const n = contadores ? NUMERO[chave](contadores) : 0;
  if (!n) return null;
  const vermelho = chave === "pendencias";
  const dica = vermelho ? `${n} ${n === 1 ? "atrasada" : "atrasadas"}` : `${n} esperando você`;
  return (
    <span
      data-contador-do-menu={vermelho ? "vermelho" : ""}
      aria-label={dica}
      title={dica}
      className="ml-auto inline-flex shrink-0 items-center justify-center"
    >
      {n}
    </span>
  );
}
