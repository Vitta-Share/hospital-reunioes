import type { CSSProperties, ReactNode } from "react";

import { PROPOSITO_DO_MODULO, type ModuloDaFaixa } from "@/lib/design-system/proposito";

import { CartaoDeNumero, type CartaoDeNumeroProps } from "./CartaoDeNumero";

/**
 * Um número do módulo, para a fileira de cartões da faixa: o rótulo, o valor
 * e o ícone, e (issue #2464) o link ou o clique, o destaque e o tom.
 */
export type NumeroDoModulo = CartaoDeNumeroProps;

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
  /**
   * A ação de apoio, depois da principal (issue #2464): o `Botao` "vidro",
   * branco translúcido. Com ela, a faixa tem no máximo duas ações.
   */
  acaoDeApoio?: ReactNode;
  /** A linha do módulo acima do título: "Segurança do Paciente" (issue #2464). */
  sobre?: string;
  /** O nível do título. A tela usa 1; a vitrine, que já tem o seu, usa 2. */
  nivel?: 1 | 2;
  /**
   * O título é uma saudação ("Bom dia, Aurora!", issue #2405): maiúsculas e
   * minúsculas, no tamanho da saudação (`.heroi h1` do `hsm.css`).
   */
  saudacao?: boolean;
  /**
   * A caixa de apoio à direita (issue #2405): a próxima Reunião do Início.
   * Fica no lugar das ações; no celular desce para baixo do texto, em
   * largura total.
   */
  apoio?: ReactNode;
}

/** A margem da grade: 20 px no celular, 24 no tablet e 32 no computador. */
const MARGEM_DA_GRADE = "px-5 md:px-6 lg:px-8";

/**
 * A faixa que abre cada tela (issue #2402, `PLATAFORMA.md` 3.4): superfície de
 * marca em azul-escuro, sem foto, com o título, a frase de situação e, abaixo
 * dela, a frase do propósito do módulo em dourado (5.7). Os cartões de número
 * ficam na passagem do azul para a parte clara, metade sobre cada uma.
 */
export function FaixaDoTopo({
  modulo,
  titulo,
  situacao,
  cartoes,
  acao,
  acaoDeApoio,
  sobre,
  nivel = 1,
  saudacao = false,
  apoio,
}: FaixaDoTopoProps) {
  const Titulo = nivel === 1 ? "h1" : "h2";
  const comCartoes = Boolean(cartoes?.length);
  const comAcao = Boolean(acao || acaoDeApoio);
  return (
    <div data-topo-do-modulo="" style={{ minWidth: 0 }}>
      <header
        data-faixa-do-topo=""
        className={MARGEM_DA_GRADE}
        style={{ ...FAIXA, paddingBottom: comCartoes ? "var(--espaco-10)" : "var(--espaco-6)" }}
      >
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
          <div style={{ minWidth: 0, flex: "1 1 320px" }}>
            {sobre ? (
              <p data-sobre="" style={SOBRE}>
                {sobre}
              </p>
            ) : null}
            <Titulo style={saudacao ? TITULO_EM_SAUDACAO : TITULO}>{titulo}</Titulo>
            <p style={SITUACAO}>{situacao}</p>
            <p style={PROPOSITO}>{PROPOSITO_DO_MODULO[modulo]}</p>
          </div>
          {comAcao ? (
            <div
              data-acoes-da-faixa=""
              className={
                // Com as duas, no celular uma fica embaixo da outra, cada uma
                // em largura total; com uma só, a faixa fica como era.
                acaoDeApoio ? "flex gap-2 max-md:w-full max-md:flex-col max-md:*:w-full" : "flex gap-2 max-md:w-full"
              }
            >
              {acao}
              {acaoDeApoio}
            </div>
          ) : null}
          {apoio ? (
            <div data-apoio-da-faixa="" className="min-w-0 max-md:w-full" style={{ flex: "0 1 340px" }}>
              {apoio}
            </div>
          ) : null}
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
              <CartaoDeNumero {...cartao} />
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

/** A linha do módulo: rótulo 12/16 em caixa alta, no branco secundário (`hsm.css`, `.cab-modulo .sobre`). */
const SOBRE: CSSProperties = {
  margin: "0 0 var(--espaco-1)",
  font: "var(--texto-rotulo)",
  textTransform: "uppercase",
  letterSpacing: "var(--entreletra-caixa-alta)",
  color: "var(--cor-texto-sobre-marca-secundario)",
};

const TITULO: CSSProperties = {
  margin: 0,
  font: "var(--texto-titulo-pagina)",
  textTransform: "uppercase",
  letterSpacing: "var(--entreletra-caixa-alta)",
  color: "var(--cor-texto-sobre-marca)",
};

/** A saudação: sem caixa alta e no tamanho dela, a exceção do `hsm.css`. */
const TITULO_EM_SAUDACAO: CSSProperties = {
  ...TITULO,
  font: "var(--texto-saudacao)",
  textTransform: "none",
  letterSpacing: 0,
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
