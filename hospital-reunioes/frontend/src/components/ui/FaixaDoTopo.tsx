import type { CSSProperties, ReactNode } from "react";

import { PROPOSITO_DO_MODULO, type ModuloDaFaixa } from "@/lib/design-system/proposito";

interface FaixaDoTopoProps {
  /** O módulo da tela: dá a frase do propósito, uma por tela. */
  modulo: ModuloDaFaixa;
  /** Diz o conteúdo, não a tarefa. A caixa alta vem do estilo. */
  titulo: string;
  /** Uma linha com a situação e o prazo mais antigo; o lugar de duas fica reservado. */
  situacao: ReactNode;
  /** A ação principal, uma só: à direita no desktop, em largura total no celular. */
  acao?: ReactNode;
  /** O nível do título. A tela usa 1; a vitrine, que já tem o seu, usa 2. */
  nivel?: 1 | 2;
}

/**
 * A faixa que abre cada tela (issue #2402, `PLATAFORMA.md` 3.4): superfície de
 * marca em azul-escuro, sem foto, com o título, a frase de situação e, abaixo
 * dela, a frase do propósito do módulo em dourado (5.7).
 */
export function FaixaDoTopo({ modulo, titulo, situacao, acao, nivel = 1 }: FaixaDoTopoProps) {
  const Titulo = nivel === 1 ? "h1" : "h2";
  return (
    <header data-faixa-do-topo="" style={FAIXA}>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4" style={DENTRO}>
        <div style={{ minWidth: 0, flex: "1 1 320px" }}>
          <Titulo style={TITULO}>{titulo}</Titulo>
          <p style={SITUACAO}>{situacao}</p>
          <p style={PROPOSITO}>{PROPOSITO_DO_MODULO[modulo]}</p>
        </div>
        {acao ? <div className="flex gap-2 max-md:w-full">{acao}</div> : null}
      </div>
    </header>
  );
}

const FAIXA: CSSProperties = {
  background: "var(--degrade-marca)",
  color: "var(--cor-texto-sobre-marca)",
};

const DENTRO: CSSProperties = {
  padding: "var(--espaco-6) var(--grade-margem-desktop)",
};

const TITULO: CSSProperties = {
  margin: 0,
  font: "var(--texto-titulo-pagina)",
  textTransform: "uppercase",
  letterSpacing: "var(--entreletra-caixa-alta)",
  color: "var(--cor-texto-sobre-marca)",
};

/** Duas linhas de 24 px reservadas: a frase curta não puxa o resto para cima. */
const SITUACAO: CSSProperties = {
  margin: "var(--espaco-1) 0 0",
  minHeight: "48px",
  font: "var(--texto-corpo)",
  color: "var(--cor-texto-sobre-marca-secundario)",
};

const PROPOSITO: CSSProperties = {
  margin: "var(--espaco-4) 0 0",
  font: "var(--texto-titulo-secao)",
  textTransform: "none",
  letterSpacing: 0,
  color: "var(--cor-dourado-vivo)",
};
