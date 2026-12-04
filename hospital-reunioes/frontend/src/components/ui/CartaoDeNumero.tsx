import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";

import { ANEL_NO_FOCO } from "./anelDeFoco";

/**
 * A altura de todo cartão de número (`PLATAFORMA.md` 4.16). Fixa, não mínima:
 * o rótulo comprido corta em vez de esticar o cartão, então os quatro ficam
 * iguais e o topo do módulo não pula ao trocar de aba.
 */
export const ALTURA_DO_CARTAO_DE_NUMERO = "104px";

/**
 * A altura do cartão com a linha de variação (issue #2413): também fixa, para
 * os quatro da fileira crescerem juntos. Cabem duas linhas de legenda.
 */
export const ALTURA_DO_CARTAO_COM_VARIACAO = "152px";

/** Se o número melhorou (verde), piorou (vermelho) ou ficou igual (cinza). */
export type TomDaVariacao = "melhora" | "piora" | "neutro";

export interface VariacaoDoCartao {
  /** "+3 pontos na semana", "mesmo número da semana passada". */
  texto: string;
  tom: TomDaVariacao;
}

const COR_DA_VARIACAO: Record<TomDaVariacao, string> = {
  melhora: "var(--cor-sucesso-texto)",
  piora: "var(--cor-critico-texto)",
  neutro: "var(--cor-texto-secundario)",
};

/** `critico`: o número que pede atenção ("Prazos vencidos" acima de zero). A tela decide quando. */
export type TomDoCartao = "neutro" | "critico";

export interface CartaoDeNumeroProps {
  /** O que o número conta, em maiúsculas e minúsculas. Até duas linhas. */
  rotulo: string;
  /** O número já formatado ("12", "87%"). */
  valor: ReactNode;
  /** Ícone de traço à direita, decorativo. */
  icone?: ReactNode;
  /** Leva à tela do número: o cartão vira link por inteiro (issue #2464). */
  href?: string;
  /** Escolhe a visão do número na própria tela: o cartão vira botão por inteiro. */
  aoClicar?: () => void;
  /** O cartão da visão aberta: contorno na cor de ação e `aria-current` ou `aria-pressed`. */
  destaque?: boolean;
  tom?: TomDoCartao;
  /** A linha de variação da semana, embaixo do número (issue #2413). */
  variacao?: VariacaoDoCartao;
}

/**
 * Um número do módulo (issue #2402): o rótulo em cima, reservando duas linhas,
 * e o número grande embaixo. Fica sobre a passagem da faixa do topo para a
 * parte clara, por isso leva a sombra elevada.
 *
 * Com `href` ou `aoClicar` (issue #2464), o cartão inteiro é o alvo, sem
 * botão "Ver" (`PLATAFORMA.md` 4.7, cartão de navegação).
 */
export function CartaoDeNumero({
  rotulo,
  valor,
  icone,
  href,
  aoClicar,
  destaque = false,
  tom = "neutro",
  variacao,
}: CartaoDeNumeroProps) {
  const critico = tom === "critico";
  const conteudo = (
    <>
      <span style={{ display: "flex", flexDirection: "column", minWidth: 0, flex: "1 1 auto" }}>
        <span style={ROTULO}>{rotulo}</span>{" "}
        <span style={{ ...VALOR, color: critico ? "var(--cor-critico-texto)" : VALOR.color }}>{valor}</span>
        {variacao ? (
          <span data-variacao={variacao.tom} style={{ ...VARIACAO, color: COR_DA_VARIACAO[variacao.tom] }}>
            {variacao.texto}
          </span>
        ) : null}
      </span>
      {icone ? (
        <span
          aria-hidden
          className={TAMANHO_DO_ICONE}
          style={critico ? { ...ICONE, background: "var(--cor-critico-fundo)", color: "var(--cor-critico-texto)" } : ICONE}
        >
          {icone}
        </span>
      ) : null}
    </>
  );
  const marcas = {
    "data-cartao-de-numero": "",
    "data-destaque": destaque ? "" : undefined,
    "data-tom": tom,
  };
  const comAltura: CSSProperties = variacao ? { ...CARTAO, height: ALTURA_DO_CARTAO_COM_VARIACAO } : CARTAO;
  const estilo: CSSProperties = destaque
    ? { ...comAltura, boxShadow: `${CONTORNO_DO_DESTAQUE}, ${CARTAO.boxShadow}` }
    : comAltura;

  if (href !== undefined) {
    return (
      <Link
        href={href}
        aria-current={destaque ? "page" : undefined}
        className={`${RECHEIO_DO_CARTAO} ${CLASSE_DO_ALVO}`}
        style={estilo}
        {...marcas}
      >
        {conteudo}
      </Link>
    );
  }
  if (aoClicar) {
    return (
      <button
        type="button"
        aria-pressed={destaque}
        onClick={aoClicar}
        className={`${RECHEIO_DO_CARTAO} ${CLASSE_DO_ALVO} w-full border-0 text-left`}
        style={estilo}
        {...marcas}
      >
        {conteudo}
      </button>
    );
  }
  return (
    <div className={RECHEIO_DO_CARTAO} style={estilo} {...marcas}>
      {conteudo}
    </div>
  );
}

/**
 * O cartão que age: o ponteiro de clique e o anel do foco; nada se move.
 * O `button` (e o `a` dentro de um `nav`) está na regra base da Caixa alta
 * (ADR 0080): sem o `normal-case` e o `tracking-normal`, o rótulo e o número
 * herdariam a caixa alta e a entreletra dela, e o cartão-botão sairia
 * diferente do link e do parado na mesma fileira (revisão do PR #2466).
 */
const CLASSE_DO_ALVO = `cursor-pointer no-underline normal-case tracking-normal ${ANEL_NO_FOCO}`;

/** O destaque é um contorno de 2 px por dentro: não muda a altura do cartão. */
const CONTORNO_DO_DESTAQUE = "inset 0 0 0 2px var(--cor-acao)";

/**
 * O recheio muda com a largura, por isso mora em classe e não no estilo em
 * linha. No computador: padding 16 e 20, gap 16 e ícone de 40. Abaixo de
 * 768 px o cartão tem 144 px; com o recheio do computador sobrariam 48 px e o
 * número passaria por baixo do ícone. Lá vão padding 12, gap 8 e ícone de 32
 * (o `hsm.css` do pacote do diretor), e sobram 80 px para o rótulo e o número.
 */
const RECHEIO_DO_CARTAO =
  "gap-(--espaco-4) px-(--espaco-5) py-(--espaco-4) max-md:gap-(--espaco-2) max-md:p-(--espaco-3)";
const TAMANHO_DO_ICONE = "size-(--espaco-8) max-md:size-(--espaco-7)";

const CARTAO: CSSProperties = {
  display: "flex",
  alignItems: "flex-start",
  height: ALTURA_DO_CARTAO_DE_NUMERO,
  boxSizing: "border-box",
  overflow: "hidden",
  background: "var(--cor-superficie)",
  borderRadius: "var(--raio)",
  boxShadow: "var(--sombra-elevada)",
  color: "var(--cor-texto)",
};

/** Duas linhas de 16 px: o rótulo de uma linha guarda o lugar da segunda. */
const ROTULO: CSSProperties = {
  display: "-webkit-box",
  WebkitBoxOrient: "vertical",
  WebkitLineClamp: 2,
  height: "32px",
  overflow: "hidden",
  font: "var(--texto-rotulo)",
  color: "var(--cor-texto-secundario)",
};

const VALOR: CSSProperties = {
  marginTop: "var(--espaco-1)",
  font: "var(--texto-numero)",
  fontVariantNumeric: "tabular-nums",
  color: "var(--cor-texto-titulo)",
  whiteSpace: "nowrap",
};

/** A legenda da variação, em até duas linhas: a comprida corta, o cartão não cresce. */
const VARIACAO: CSSProperties = {
  display: "-webkit-box",
  WebkitBoxOrient: "vertical",
  WebkitLineClamp: 2,
  overflow: "hidden",
  marginTop: "var(--espaco-2)",
  font: "var(--texto-legenda)",
};

const ICONE: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  flex: "none",
  borderRadius: "var(--raio)",
  background: "var(--cor-superficie-selecionada)",
  color: "var(--cor-acao)",
};
