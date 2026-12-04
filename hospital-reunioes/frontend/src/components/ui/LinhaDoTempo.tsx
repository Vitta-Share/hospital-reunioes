import type { CSSProperties } from "react";

// A linha do tempo do design system (issue #2464, PRD #2342): o `ul.tempo`
// do site do diretor. Um marco por item, com a bolinha à esquerda ligada à
// próxima por um traço. O marco feito vem cheio, o de agora na cor de ação e
// marcado com `aria-current`, o que ainda vem só com o contorno.

export type EstadoDoMarco = "feito" | "agora" | "futuro";

export interface MarcoDoTempo {
  /** O que aconteceu ou vai acontecer: "Triagem". */
  titulo: string;
  /** Quando, já formatado: "03/11, 10:00", "Até 12/11". */
  quando: string;
  estado?: EstadoDoMarco;
}

interface LinhaDoTempoProps {
  /** O nome da lista para o leitor de tela: "Histórico do caso". */
  rotulo: string;
  marcos: readonly MarcoDoTempo[];
}

/** A bolinha de 14 px, redonda como na referência: contorno de 3 px e o miolo cheio no marco feito. */
function estiloDaBolinha(estado: EstadoDoMarco): CSSProperties {
  const cor = estado === "futuro" ? "var(--cor-borda-controle)" : "var(--cor-acao)";
  return {
    position: "absolute",
    left: 0,
    top: "5px",
    width: "14px",
    height: "14px",
    boxSizing: "border-box",
    borderRadius: "50%",
    border: `3px solid ${cor}`,
    background: estado === "feito" ? cor : "var(--cor-superficie)",
  };
}

export function LinhaDoTempo({ rotulo, marcos }: LinhaDoTempoProps) {
  return (
    <ul aria-label={rotulo} data-linha-do-tempo="" style={{ listStyle: "none", margin: 0, padding: 0 }}>
      {marcos.map((marco, indice) => {
        const estado = marco.estado ?? "futuro";
        const ultimo = indice === marcos.length - 1;
        return (
          <li
            key={`${marco.titulo}-${indice}`}
            data-estado={estado}
            aria-current={estado === "agora" ? "step" : undefined}
            style={{ position: "relative", padding: `0 0 ${ultimo ? 0 : "var(--espaco-4)"} 26px` }}
          >
            {ultimo ? null : <span aria-hidden style={TRACO} />}
            <span aria-hidden style={estiloDaBolinha(estado)} />
            <span style={{ display: "block", font: "var(--texto-corpo)", color: estado === "agora" ? "var(--cor-acao)" : "var(--cor-texto-titulo)" }}>
              {marco.titulo}
            </span>
            <span style={{ display: "block", font: "var(--texto-legenda)", color: "var(--cor-texto-secundario)" }}>
              {marco.quando}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** O traço que liga a bolinha à do marco seguinte. */
const TRACO: CSSProperties = {
  position: "absolute",
  left: "6px",
  top: "12px",
  bottom: "-5px",
  width: "2px",
  background: "var(--cor-borda)",
};
