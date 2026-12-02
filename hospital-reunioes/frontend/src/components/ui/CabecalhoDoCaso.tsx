"use client";

import Link from "next/link";
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, CSSProperties, ReactNode } from "react";

import { ANEL_NO_FOCO } from "./anelDeFoco";
import { SeloDeSituacao, type NivelDoPrazo } from "./SeloDeSituacao";

/** O estado de uma etapa do caso (`PLATAFORMA.md` 4.16). */
export type EstadoDaEtapa = "feita" | "atual" | "pendente";

export interface EtapaDoCaso {
  rotulo: string;
  estado: EstadoDaEtapa;
}

/**
 * As etapas do caso pela posição da atual: antes dela, feitas; depois,
 * pendentes. Posição igual ao tamanho da lista é o caso que já passou por
 * todas (encerrado), e aí não há etapa atual.
 */
export function etapasPelaPosicao(rotulos: readonly string[], atual: number): EtapaDoCaso[] {
  return rotulos.map((rotulo, i) => ({
    rotulo,
    estado: i < atual ? "feita" : i === atual ? "atual" : "pendente",
  }));
}

interface CabecalhoDoCasoProps {
  /** A volta, "‹ Nome da tela anterior" (`PLATAFORMA.md` 3.4). */
  voltar: { href: string; texto: string };
  titulo: string;
  /**
   * O título que é conteúdo (nome de pessoa, texto digitado, título de
   * reunião) fica como foi escrito, sem a caixa alta (`PLATAFORMA.md` 4.16).
   */
  tituloEhConteudo?: boolean;
  /**
   * O selo de situação, pelo Nível do prazo que o servidor calculou. Fica de
   * fora só enquanto o caso ainda não chegou (abrindo ou com erro).
   */
  selo?: { nivel: NivelDoPrazo; rotulo: string };
  /** Uma linha com a situação do caso, abaixo do título. */
  detalhe?: ReactNode;
  /** Uma `AcaoDaFaixa` principal e, se houver, as de apoio. */
  acoes?: ReactNode;
  /** A linha de etapas, abaixo da faixa. Sem ela, a linha não aparece. */
  etapas?: readonly EtapaDoCaso[];
}

/** A margem da grade: 20 px no celular, 24 no tablet e 32 no computador. */
const MARGEM_DA_GRADE = "px-5 md:px-6 lg:px-8";

/**
 * O cabeçalho da página de caso (issue #2408, `PLATAFORMA.md` 5.3, 3.4 e
 * 4.16): a faixa azul-escura com a volta, o selo, o título e as ações, e
 * abaixo dela a linha de etapas num cartão claro. O mesmo na Ouvidoria, no
 * NSP, no Comitê e na Reunião.
 */
export function CabecalhoDoCaso({
  voltar,
  titulo,
  tituloEhConteudo = false,
  selo,
  detalhe,
  acoes,
  etapas,
}: CabecalhoDoCasoProps) {
  return (
    <div data-cabecalho-do-caso="" style={{ minWidth: 0 }}>
      <header data-faixa-do-caso="" className={MARGEM_DA_GRADE} style={FAIXA}>
        <Link href={voltar.href} className={`inline-flex items-center max-md:min-h-11 ${ANEL_NO_FOCO}`} style={VOLTA}>
          <span aria-hidden="true">‹&nbsp;</span>
          {voltar.texto}
        </Link>
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4" style={{ marginTop: "var(--espaco-3)" }}>
          <div style={{ minWidth: 0, flex: "1 1 320px" }}>
            {selo ? <SeloDeSituacao nivel={selo.nivel} rotulo={selo.rotulo} /> : null}
            <h1 style={{ ...TITULO, textTransform: tituloEhConteudo ? "none" : "uppercase", letterSpacing: tituloEhConteudo ? 0 : "var(--entreletra-caixa-alta)" }}>
              {titulo}
            </h1>
            {detalhe ? <p style={DETALHE}>{detalhe}</p> : null}
          </div>
          {acoes ? <div className="flex flex-wrap gap-2 max-md:w-full max-md:flex-col">{acoes}</div> : null}
        </div>
      </header>
      {etapas?.length ? (
        <div className={MARGEM_DA_GRADE} style={{ marginTop: "var(--espaco-4)" }}>
          <ol
            aria-label="Etapas do caso"
            className="flex overflow-x-auto overscroll-x-contain"
            style={CARTAO_DAS_ETAPAS}
          >
            {etapas.map((etapa, i) => (
              <li
                key={etapa.rotulo}
                data-etapa={etapa.estado}
                aria-current={etapa.estado === "atual" ? "step" : undefined}
                className="flex shrink-0 items-center"
                style={{ gap: "var(--espaco-2)", color: COR_DO_TEXTO[etapa.estado], font: "var(--texto-legenda)" }}
              >
                <span aria-hidden="true" style={{ ...MARCA, ...COR_DA_MARCA[etapa.estado] }}>
                  {i + 1}
                </span>
                <span className="whitespace-nowrap">{etapa.rotulo}</span>
                {etapa.estado === "feita" ? <span className="sr-only">, feita</span> : null}
              </li>
            ))}
          </ol>
        </div>
      ) : null}
    </div>
  );
}

type VarianteDaAcao = "principal" | "apoio";

type AcaoDaFaixaProps = {
  variante: VarianteDaAcao;
  children: ReactNode;
} & (
  | ({ href: string } & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href">)
  | ({ href?: undefined } & ButtonHTMLAttributes<HTMLButtonElement>)
);

/**
 * Sobre a faixa, o botão principal é branco com texto em azul-escuro e o de
 * apoio é branco translúcido (`PLATAFORMA.md` 3.4). Uma principal por tela.
 * No celular, em largura total e com 48 px.
 */
const PINTURA_DA_ACAO: Record<VarianteDaAcao, string> = {
  principal:
    "bg-[var(--cor-superficie)] border-[color:var(--cor-superficie)] text-[color:var(--cor-texto-titulo)] " +
    "hover:bg-[var(--cor-superficie-selecionada)] hover:border-[color:var(--cor-superficie-selecionada)]",
  apoio:
    "bg-[var(--cor-realce-sobre-marca)] border-[color:var(--cor-borda-sobre-marca)] text-[color:var(--cor-texto-sobre-marca)] " +
    "hover:border-[color:var(--cor-texto-sobre-marca)]",
};

const BASE_DA_ACAO =
  "inline-flex items-center justify-center gap-[var(--espaco-2)] min-w-[96px] whitespace-nowrap " +
  "h-[var(--altura-botao)] px-[var(--espaco-5)] max-md:h-[var(--altura-botao-celular)] max-md:w-full " +
  "rounded-[var(--raio)] border-[length:var(--espessura-borda)] border-solid " +
  "[font:var(--texto-botao)] uppercase tracking-[var(--entreletra-caixa-alta)] cursor-pointer " +
  "transition-colors duration-[var(--tempo-hover)] motion-reduce:transition-none " +
  "disabled:cursor-not-allowed disabled:opacity-60";

/** Uma ação do caso sobre a faixa: botão, ou link quando tem endereço. */
export function AcaoDaFaixa(props: AcaoDaFaixaProps) {
  const { variante, children, className = "", ...resto } = props;
  const classe = [BASE_DA_ACAO, PINTURA_DA_ACAO[variante], ANEL_NO_FOCO, className].filter(Boolean).join(" ");

  if (resto.href !== undefined) {
    const { href, target, rel, ...doLink } = resto as AnchorHTMLAttributes<HTMLAnchorElement> & { href: string };
    return (
      <a
        href={href}
        target={target}
        rel={target === "_blank" ? (rel ?? "noopener noreferrer") : rel}
        data-acao-da-faixa={variante}
        className={classe}
        {...doLink}
      >
        {children}
      </a>
    );
  }
  const { type = "button", ...doBotao } = resto as ButtonHTMLAttributes<HTMLButtonElement>;
  return (
    <button type={type} data-acao-da-faixa={variante} className={classe} {...doBotao}>
      {children}
    </button>
  );
}

/** 24 px de respiro em cima e embaixo, como a faixa do topo sem cartões. */
const FAIXA: CSSProperties = {
  paddingTop: "var(--espaco-6)",
  paddingBottom: "var(--espaco-6)",
  background: "var(--degrade-marca)",
  color: "var(--cor-texto-sobre-marca)",
};

const VOLTA: CSSProperties = {
  font: "var(--texto-legenda)",
  color: "var(--cor-texto-sobre-marca-secundario)",
  textDecoration: "none",
};

const TITULO: CSSProperties = {
  margin: "var(--espaco-3) 0 0",
  font: "var(--texto-titulo-pagina)",
  color: "var(--cor-texto-sobre-marca)",
  overflowWrap: "anywhere",
};

const DETALHE: CSSProperties = {
  margin: "var(--espaco-1) 0 0",
  font: "var(--texto-corpo)",
  color: "var(--cor-texto-sobre-marca-secundario)",
};

/** O cartão claro da linha de etapas: no celular, rola de lado dentro dele. */
const CARTAO_DAS_ETAPAS: CSSProperties = {
  gap: "var(--espaco-6)",
  margin: 0,
  padding: "var(--espaco-3) var(--espaco-4)",
  listStyle: "none",
  maxWidth: "100%",
  boxSizing: "border-box",
  background: "var(--cor-superficie)",
  border: "var(--espessura-borda) solid var(--cor-borda-sutil)",
  borderRadius: "var(--raio)",
};

/** 24 px de marca com raio de 8 px: nenhuma ponta totalmente redonda. */
const MARCA: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  flex: "none",
  width: "24px",
  height: "24px",
  borderRadius: "var(--raio-pequeno)",
  font: "var(--texto-rotulo)",
};

/** Feita em verde, a atual na cor de ação, as demais em cinza (`PLATAFORMA.md` 4.16). */
const COR_DA_MARCA: Record<EstadoDaEtapa, CSSProperties> = {
  feita: { background: "var(--cor-sucesso-solido)", color: "var(--cor-sucesso-sobre-solido)" },
  atual: { background: "var(--cor-acao)", color: "var(--cor-texto-sobre-cor)" },
  pendente: { background: "var(--cor-superficie-rebaixada)", color: "var(--cor-texto-secundario)" },
};

const COR_DO_TEXTO: Record<EstadoDaEtapa, string> = {
  feita: "var(--cor-texto)",
  atual: "var(--cor-acao)",
  pendente: "var(--cor-texto-secundario)",
};
