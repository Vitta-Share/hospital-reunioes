import { useId, type CSSProperties, type ReactNode } from "react";

// O bloco do design system (issue #2464, PRD #2342): o `cartao bloco` do
// site do diretor. Cartão branco com borda e sem sombra (`PLATAFORMA.md`
// 2.4), o título em caixa alta à esquerda, as ações à direita dele e o corpo
// embaixo. É uma região com o título como nome.

interface BlocoProps {
  /** O conteúdo, não a tarefa: "Minhas pendências". A caixa alta vem do estilo. */
  titulo: string;
  /** Filtro, link "Ver todas" ou botão de contorno, à direita do título. */
  acoes?: ReactNode;
  /** O nível do título: 2 na tela; 3 no bloco dentro de outro. */
  nivel?: 2 | 3;
  children: ReactNode;
}

export function Bloco({ titulo, acoes, nivel = 2, children }: BlocoProps) {
  const id = useId();
  const Titulo = nivel === 2 ? "h2" : "h3";
  return (
    <section aria-labelledby={id} data-bloco="" style={CARTAO}>
      <div className="flex flex-wrap items-center justify-between gap-(--espaco-3)">
        <Titulo id={id} style={TITULO}>
          {titulo}
        </Titulo>
        {acoes ? <div className="flex flex-wrap items-center gap-(--espaco-2)">{acoes}</div> : null}
      </div>
      <div data-corpo-do-bloco="" style={{ marginTop: "var(--espaco-4)", minWidth: 0 }}>
        {children}
      </div>
    </section>
  );
}

const CARTAO: CSSProperties = {
  minWidth: 0,
  padding: "var(--espaco-5)",
  background: "var(--cor-superficie)",
  border: "var(--espessura-borda) solid var(--cor-borda)",
  borderRadius: "var(--raio)",
};

const TITULO: CSSProperties = {
  margin: 0,
  font: "var(--texto-titulo-secao)",
  textTransform: "uppercase",
  letterSpacing: "var(--entreletra-caixa-alta)",
  color: "var(--cor-texto-titulo)",
};
