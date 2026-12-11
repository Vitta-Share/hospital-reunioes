"use client";

import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { ArrowLeft } from "lucide-react";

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
  /** A volta, "← Voltar à fila", fora do cartão (`PLATAFORMA.md` 3.4). */
  voltar: { href: string; texto: string };
  /** Uma linha acima do título: o protocolo, quando o título é outro texto. */
  sobrelinha?: ReactNode;
  titulo: string;
  /**
   * O título que é conteúdo (assunto, título de reunião, tipo do incidente)
   * fica como foi escrito, sem a caixa alta (`PLATAFORMA.md` 4.16).
   */
  tituloEhConteudo?: boolean;
  /**
   * As etiquetas do caso. Com sobrelinha, vêm depois do título; sem ela,
   * tomam o lugar da sobrelinha, acima do título, como no site de referência.
   */
  etiquetas?: ReactNode;
  /** O selo de situação, à direita no alto, pelo Nível do prazo do servidor. */
  selo?: { nivel: NivelDoPrazo; rotulo: string };
  /** Uma linha de texto secundário abaixo do título. */
  detalhe?: ReactNode;
  /** As ações do caso, no lugar do selo: um `Botao` cheio ou um link de texto. */
  acoes?: ReactNode;
  /** As etapas, dentro do cartão. Sem elas, a linha não aparece. */
  etapas?: readonly EtapaDoCaso[];
}

/**
 * O cabeçalho da página de caso (issue #2408, `PLATAFORMA.md` 4.16), igual
 * ao site de referência: a volta, fora do cartão, e o cartão branco com a
 * sobrelinha, o título, as etiquetas, o selo ou as ações, o detalhe e as
 * etapas ligadas por um traço. O mesmo na Ouvidoria, no NSP, no Comitê e na
 * Reunião.
 *
 * No computador o selo ou as ações ficam à direita, no alto. No celular a
 * ordem é a sobrelinha, o título, as etiquetas, o selo ou a ação (largura
 * total), o detalhe e as etapas, que rolam de lado dentro do cartão.
 */
export function CabecalhoDoCaso({
  voltar,
  sobrelinha,
  titulo,
  tituloEhConteudo = false,
  etiquetas,
  selo,
  detalhe,
  acoes,
  etapas,
}: CabecalhoDoCasoProps) {
  const etiquetasNoAlto = !sobrelinha;
  const linhaDeEtiquetas = etiquetas ? (
    <div className="flex flex-wrap items-center gap-(--espaco-2)">{etiquetas}</div>
  ) : null;
  const direita = acoes ? (
    <div
      data-acoes-do-caso=""
      className="flex flex-wrap items-center gap-(--espaco-2) md:col-start-2 md:row-start-1 md:row-span-3 md:self-start md:justify-end max-md:mt-(--espaco-3) max-md:w-full max-md:flex-col max-md:items-stretch"
    >
      {acoes}
    </div>
  ) : selo ? (
    <div className="md:col-start-2 md:row-start-1 md:row-span-3 md:self-center max-md:mt-(--espaco-3)">
      <SeloDeSituacao nivel={selo.nivel} rotulo={selo.rotulo} />
    </div>
  ) : null;

  return (
    <div data-cabecalho-do-caso="" style={{ minWidth: 0 }}>
      <Link
        href={voltar.href}
        className={`inline-flex items-center gap-(--espaco-2) max-md:min-h-11 ${ANEL_NO_FOCO}`}
        style={VOLTA}
      >
        <ArrowLeft aria-hidden="true" className="size-4 shrink-0" />
        {voltar.texto}
      </Link>
      <section data-cartao-do-caso="" aria-label="Caso" style={CARTAO}>
        <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_auto] md:gap-x-(--espaco-6)">
          {sobrelinha ? (
            <p className="md:col-start-1 md:row-start-1" style={SOBRELINHA}>
              {sobrelinha}
            </p>
          ) : etiquetasNoAlto && linhaDeEtiquetas ? (
            <div className="md:col-start-1 md:row-start-1" style={{ marginBottom: "var(--espaco-3)" }}>
              {linhaDeEtiquetas}
            </div>
          ) : null}
          <h1
            className="md:col-start-1 md:row-start-2"
            style={{
              ...TITULO,
              textTransform: tituloEhConteudo ? "none" : "uppercase",
              letterSpacing: tituloEhConteudo ? 0 : "var(--entreletra-caixa-alta)",
            }}
          >
            {titulo}
          </h1>
          {!etiquetasNoAlto && linhaDeEtiquetas ? (
            <div className="md:col-start-1 md:row-start-3" style={{ marginTop: "var(--espaco-2)" }}>
              {linhaDeEtiquetas}
            </div>
          ) : null}
          {direita}
          {detalhe ? (
            <p className="md:col-start-1 md:row-start-4" style={DETALHE}>
              {detalhe}
            </p>
          ) : null}
        </div>
        {etapas?.length ? <LinhaDeEtapas etapas={etapas} /> : null}
      </section>
    </div>
  );
}

/**
 * As etapas do caso (`.etapas` do `hsm.css`): a marca redonda de 24 px no
 * alto, o rótulo em caixa alta embaixo e o traço que liga uma marca à
 * próxima. A largura se divide igual; no celular cada etapa tem 88 px e a
 * lista rola de lado dentro do cartão.
 */
function LinhaDeEtapas({ etapas }: { etapas: readonly EtapaDoCaso[] }) {
  return (
    <ol
      aria-label="Etapas do caso"
      className="flex flex-wrap overflow-hidden max-md:flex-nowrap max-md:overflow-x-auto max-md:overscroll-x-contain"
      style={LISTA_DE_ETAPAS}
    >
      {etapas.map((etapa, i) => {
        const ultima = i === etapas.length - 1;
        return (
          <li
            key={etapa.rotulo}
            data-etapa={etapa.estado}
            aria-current={etapa.estado === "atual" ? "step" : undefined}
            className="relative min-w-0 flex-[1_1_120px] max-md:flex-[0_0_88px]"
            style={{ ...ETAPA, color: COR_DO_TEXTO[etapa.estado] }}
          >
            {ultima ? null : (
              <span
                aria-hidden="true"
                data-traco-da-etapa={etapa.estado === "feita" ? "feito" : "pendente"}
                style={{ ...TRACO, background: etapa.estado === "feita" ? COR_FEITA : COR_PENDENTE }}
              />
            )}
            <span aria-hidden="true" data-marca-da-etapa="" style={{ ...MARCA, ...COR_DA_MARCA[etapa.estado] }}>
              {etapa.estado === "feita" ? "✓" : i + 1}
            </span>
            {etapa.rotulo}
            {etapa.estado === "feita" ? <span className="sr-only">, feita</span> : null}
          </li>
        );
      })}
    </ol>
  );
}

const VOLTA: CSSProperties = {
  font: "var(--texto-botao)",
  textTransform: "uppercase",
  letterSpacing: "var(--entreletra-caixa-alta)",
  color: "var(--cor-acao)",
  textDecoration: "none",
};

/** O cartão do caso: branco, borda sutil, raio de 12 px (`PLATAFORMA.md` 2.4). */
const CARTAO: CSSProperties = {
  minWidth: 0,
  marginTop: "var(--espaco-5)",
  padding: "var(--espaco-5) var(--espaco-6)",
  background: "var(--cor-superficie)",
  border: "var(--espessura-borda) solid var(--cor-borda)",
  borderRadius: "var(--raio)",
};

const SOBRELINHA: CSSProperties = {
  margin: "0 0 var(--espaco-2)",
  font: "var(--texto-legenda)",
  color: "var(--cor-texto-secundario)",
};

const TITULO: CSSProperties = {
  margin: 0,
  font: "var(--texto-titulo-pagina)",
  color: "var(--cor-texto-titulo)",
  overflowWrap: "anywhere",
  minWidth: 0,
};

const DETALHE: CSSProperties = {
  margin: "var(--espaco-2) 0 0",
  font: "var(--texto-corpo)",
  color: "var(--cor-texto-secundario)",
};

const LISTA_DE_ETAPAS: CSSProperties = {
  margin: "var(--espaco-4) 0 0",
  padding: 0,
  listStyle: "none",
  maxWidth: "100%",
};

const ETAPA: CSSProperties = {
  listStyle: "none",
  padding: "32px var(--espaco-1) 0",
  textAlign: "center",
  font: "var(--texto-rotulo)",
  textTransform: "uppercase",
  letterSpacing: "var(--entreletra-caixa-alta)",
};

const COR_FEITA = "var(--cor-sucesso-solido)";
const COR_PENDENTE = "var(--cinza-200)";

/** O traço sai do centro da marca e vai até o centro da próxima. */
const TRACO: CSSProperties = {
  position: "absolute",
  top: "11px",
  left: "50%",
  width: "100%",
  height: "2px",
};

/** 24 px, redonda (`hsm.css`, `.etapas li::before`). */
const MARCA: CSSProperties = {
  position: "absolute",
  top: 0,
  left: "50%",
  transform: "translateX(-50%)",
  zIndex: 1,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  width: "24px",
  height: "24px",
  borderRadius: "50%",
  font: "var(--texto-rotulo)",
  letterSpacing: 0,
};

/** Feita em verde com o visto, a atual na cor de ação, a pendente em cinza. */
const COR_DA_MARCA: Record<EstadoDaEtapa, CSSProperties> = {
  feita: { background: COR_FEITA, color: "var(--cor-sucesso-sobre-solido)" },
  atual: { background: "var(--cor-acao)", color: "var(--cor-texto-sobre-cor)" },
  pendente: { background: COR_PENDENTE, color: "var(--cinza-800)" },
};

const COR_DO_TEXTO: Record<EstadoDaEtapa, string> = {
  feita: "var(--cor-texto-secundario)",
  atual: "var(--cor-acao)",
  pendente: "var(--cor-texto-secundario)",
};
