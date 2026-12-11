import type { CSSProperties } from "react";

// Os últimos ciclos de uma Rotina (issue #2406, PRD #2342): os traços do
// `T.rotinas` do site do diretor, um por ciclo, do mais antigo ao mais novo.
// O servidor diz o que houve em cada um; a tela só pinta.

/** O que houve no ciclo: realizada, não realizada, ou fechou sem marcação. */
export type CicloDaRotina = "realizada" | "nao_realizada" | "atrasada";

const COR: Record<CicloDaRotina, string> = {
  realizada: "var(--cor-sucesso-solido)",
  nao_realizada: "var(--cor-alerta-solido)",
  atrasada: "var(--cor-critico-solido)",
};

const TEXTO: Record<CicloDaRotina, string> = {
  realizada: "realizada",
  nao_realizada: "não realizada",
  atrasada: "atrasada",
};

/** 26 por 8 px, com as pontas no raio pequeno, como no site do diretor. */
const TRACO: CSSProperties = {
  display: "inline-block",
  flex: "none",
  width: "26px",
  height: "8px",
  borderRadius: "var(--raio-pequeno)",
};

export function UltimosCiclos({ ciclos }: { ciclos: readonly CicloDaRotina[] }) {
  if (ciclos.length === 0) return null;
  return (
    <span className="inline-flex items-center" style={{ gap: "var(--espaco-2)" }}>
      <span
        role="img"
        aria-label={`Últimos ciclos: ${ciclos.map((c) => TEXTO[c]).join(", ")}`}
        className="inline-flex"
        style={{ gap: "6px" }}
      >
        {ciclos.map((ciclo, indice) => (
          <span key={indice} data-ciclo={ciclo} title={TEXTO[ciclo]} style={{ ...TRACO, background: COR[ciclo] }} />
        ))}
      </span>
      <span aria-hidden style={{ font: "var(--texto-legenda)", color: "var(--cor-texto-secundario)" }}>
        últimos ciclos
      </span>
    </span>
  );
}
