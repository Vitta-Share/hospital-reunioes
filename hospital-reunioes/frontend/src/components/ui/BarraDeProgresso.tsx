import type { CSSProperties } from "react";

// A barra de progresso do design system (issue #2464, PRD #2342): o `prog`
// do site do diretor. Fina, de 8 px e raio de 4 px (menos de 24 px de
// altura, `hsm.css` 3), com o preenchimento na proporção do
// valor. O número fica no texto ao lado; a barra só mostra a proporção e diz
// o valor ao leitor de tela.

/** `acao` é o padrão; `critico` (perda, atraso) e `sucesso` (meta) só quando o texto ao lado diz o mesmo. */
export type TomDaBarra = "acao" | "critico" | "sucesso";

interface BarraDeProgressoProps {
  /** O que a barra mede, para o leitor de tela: "Itens feitos". */
  rotulo: string;
  valor: number;
  /** O valor da barra cheia. */
  maximo?: number;
  tom?: TomDaBarra;
}

const PREENCHIMENTO: Record<TomDaBarra, string> = {
  acao: "var(--cor-acao)",
  critico: "var(--cor-critico-solido)",
  sucesso: "var(--cor-sucesso-solido)",
};

/** A parte cheia em porcentagem, de 0 a 100. */
function proporcao(valor: number, maximo: number): number {
  if (maximo <= 0) return 0;
  return Math.min(100, Math.max(0, (valor / maximo) * 100));
}

export function BarraDeProgresso({ rotulo, valor, maximo = 100, tom = "acao" }: BarraDeProgressoProps) {
  return (
    <div
      role="progressbar"
      aria-label={rotulo}
      aria-valuenow={valor}
      aria-valuemin={0}
      aria-valuemax={maximo}
      data-tom={tom}
      style={TRILHO}
    >
      <span
        style={{
          display: "block",
          height: "100%",
          width: `${proporcao(valor, maximo)}%`,
          background: PREENCHIMENTO[tom],
          borderRadius: "var(--raio-caixa-selecao)",
        }}
      />
    </div>
  );
}

const TRILHO: CSSProperties = {
  height: "var(--espaco-2)",
  overflow: "hidden",
  borderRadius: "var(--raio-caixa-selecao)",
  background: "var(--cor-superficie-rebaixada)",
};
