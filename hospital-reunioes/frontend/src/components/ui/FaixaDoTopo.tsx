import type { CSSProperties, ReactNode } from "react";

import { PROPOSITO_DO_MODULO, type ModuloDaFaixa } from "@/lib/design-system/proposito";

import { CartaoDeNumero } from "./CartaoDeNumero";

/** Um número do módulo, para a fileira de cartões da faixa. */
export interface NumeroDoModulo {
  rotulo: string;
  valor: ReactNode;
  icone?: ReactNode;
}

interface FaixaDoTopoProps {
  /** O módulo da tela: dá a frase do propósito, uma por tela. */
  modulo: ModuloDaFaixa;
  /** Diz o conteúdo, não a tarefa. A caixa alta vem do estilo. */
  titulo: string;
  /** Uma linha com a situação e o prazo mais antigo; o lugar de duas fica reservado. */
  situacao: ReactNode;
  /**
   * Os números do módulo, até quatro. São do módulo, não da aba: a tela passa
   * os mesmos em todas as abas, e a faixa não muda de altura nem de lugar.
   */
  cartoes?: readonly NumeroDoModulo[];
  /** A ação principal, uma só: à direita no desktop, em largura total no celular. */
  acao?: ReactNode;
  /** O nível do título. A tela usa 1; a vitrine, que já tem o seu, usa 2. */
  nivel?: 1 | 2;
}

/** A margem da grade: 20 px no celular, 24 no tablet e 32 no computador. */
const MARGEM_DA_GRADE = "px-5 md:px-6 lg:px-8";

/**
 * A faixa que abre cada tela (issue #2402, `PLATAFORMA.md` 3.4): superfície de
 * marca em azul-escuro, sem foto, com o título, a frase de situação e, abaixo
 * dela, a frase do propósito do módulo em dourado (5.7). Os cartões de número
 * ficam na passagem do azul para a parte clara, metade sobre cada uma.
 */
export function FaixaDoTopo({ modulo, titulo, situacao, cartoes, acao, nivel = 1 }: FaixaDoTopoProps) {
  const Titulo = nivel === 1 ? "h1" : "h2";
  const comCartoes = Boolean(cartoes?.length);
  return (
    <div data-topo-do-modulo="" style={{ minWidth: 0 }}>
      <header
        data-faixa-do-topo=""
        className={MARGEM_DA_GRADE}
        style={{ ...FAIXA, paddingBottom: comCartoes ? "var(--espaco-10)" : "var(--espaco-6)" }}
      >
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
          <div style={{ minWidth: 0, flex: "1 1 320px" }}>
            <Titulo style={TITULO}>{titulo}</Titulo>
            <p style={SITUACAO}>{situacao}</p>
            <p style={PROPOSITO}>{PROPOSITO_DO_MODULO[modulo]}</p>
          </div>
          {acao ? <div className="flex gap-2 max-md:w-full">{acao}</div> : null}
        </div>
      </header>
      {comCartoes ? (
        <div
          data-cartoes-do-modulo=""
          className={`grid gap-4 md:grid-cols-2 lg:grid-cols-4 max-md:flex max-md:gap-3 max-md:overflow-x-auto max-md:overscroll-x-contain max-md:[scrollbar-width:none] max-md:pb-2 ${MARGEM_DA_GRADE}`}
          style={FILEIRA}
        >
          {cartoes?.map((cartao) => (
            <div key={cartao.rotulo} className="min-w-0 max-md:flex-[0_0_40%] max-md:min-w-36">
              <CartaoDeNumero rotulo={cartao.rotulo} valor={cartao.valor} icone={cartao.icone} />
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

const FAIXA: CSSProperties = {
  paddingTop: "var(--espaco-6)",
  background: "var(--degrade-marca)",
  color: "var(--cor-texto-sobre-marca)",
};

/**
 * Sobe 40 px para dentro dos 64 px de respiro da faixa. Nada de margem
 * negativa dos lados: a fileira não passa da largura do pai e, no celular,
 * quem rola de lado é ela, não a tela.
 */
const FILEIRA: CSSProperties = {
  position: "relative",
  marginTop: "-40px",
  maxWidth: "100%",
  boxSizing: "border-box",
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
