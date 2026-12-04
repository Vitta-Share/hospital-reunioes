import type { CSSProperties, ReactNode } from "react";
import { CircleAlert, CircleCheck, Clock, Info, TriangleAlert, type LucideIcon } from "lucide-react";

/** Os estados do núcleo: erro, prazo do dia, atenção, sucesso e informação. */
export type EstadoDoAviso = "critico" | "alerta" | "atencao" | "sucesso" | "informacao";

/** Um ícone por estado: a cor nunca informa sozinha (`NUCLEO.md`, princípio 2). */
const ICONE: Record<EstadoDoAviso, LucideIcon> = {
  critico: CircleAlert,
  alerta: Clock,
  atencao: TriangleAlert,
  sucesso: CircleCheck,
  informacao: Info,
};

const TITULO: CSSProperties = {
  display: "block",
  font: "var(--texto-titulo-bloco)",
  textTransform: "uppercase",
  letterSpacing: "var(--entreletra-caixa-alta)",
  marginBottom: "var(--espaco-1)",
};

interface AvisoProps {
  estado: EstadoDoAviso;
  /**
   * O que houve, em poucas palavras ("Prazo vencido"). Sem título, o texto
   * diz tudo numa frase só (o aviso do pé das pendências, issue #2405).
   */
  titulo?: string;
  /** O que fazer agora. */
  children: ReactNode;
}

/**
 * O aviso (issue #2393, `PLATAFORMA.md` 4.5): faixa com fundo, contorno e
 * texto do estado, ícone à esquerda e raio de 12 px. Título e texto a 4 px um
 * do outro; diz o que houve e o que fazer. O erro é anunciado na hora
 * (`role="alert"`); os demais esperam a pessoa terminar o que lê.
 */
export function Aviso({ estado, titulo, children }: AvisoProps) {
  const Icone = ICONE[estado];
  const estilo: CSSProperties = {
    display: "flex",
    gap: "var(--espaco-3)",
    padding: "var(--espaco-3) var(--espaco-4)",
    borderWidth: "var(--espessura-borda)",
    borderStyle: "solid",
    borderColor: `var(--cor-${estado}-borda)`,
    borderRadius: "var(--raio)",
    background: `var(--cor-${estado}-fundo)`,
    color: `var(--cor-${estado}-texto)`,
    minWidth: 0,
  };

  return (
    <div data-estado={estado} role={estado === "critico" ? "alert" : "status"} style={estilo}>
      <Icone aria-hidden="true" size={20} strokeWidth={1.75} className="mt-0.5 shrink-0" />
      <div className="min-w-0">
        {titulo ? <span style={TITULO}>{titulo}</span> : null}
        <span style={{ display: "block", font: "var(--texto-corpo)" }}>{children}</span>
      </div>
    </div>
  );
}
