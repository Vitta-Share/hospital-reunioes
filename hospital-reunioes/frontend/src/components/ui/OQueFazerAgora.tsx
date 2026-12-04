"use client";

import Link from "next/link";
import { useId, type CSSProperties, type ReactNode } from "react";

import { Botao, classeDoBotao, type VarianteDoBotao } from "./Botao";

/**
 * Uma ação do quadro. A primeira que não é de contorno nem destrutiva é a
 * cheia, e só ela: o resto fica de contorno. Com `href`, é link.
 */
export interface AcaoDoQuadro {
  rotulo: string;
  aoClicar?: () => void;
  href?: string;
  icone?: ReactNode;
  /** Apagar, desmarcar, declarar impedimento: contorno com texto vermelho. */
  destrutiva?: boolean;
  /** Força o contorno, quando o passo não pede ação cheia (o caso encerrado). */
  contorno?: boolean;
  desabilitado?: boolean;
  carregando?: boolean;
}

/** A variante de cada ação, pela ordem: uma cheia, no máximo. */
function variantes(acoes: readonly AcaoDoQuadro[]): VarianteDoBotao[] {
  const cheia = acoes.findIndex((a) => !a.destrutiva && !a.contorno);
  return acoes.map((a, i) => (a.destrutiva ? "destrutivo" : i === cheia ? "cheio" : "contorno"));
}

/** Os botões em coluna, em largura total (`.agora-card` do site de referência). */
export function AcoesEmColuna({ acoes }: { acoes: readonly AcaoDoQuadro[] }) {
  const pintura = variantes(acoes);
  if (acoes.length === 0) return null;
  return (
    <div className="flex flex-col gap-(--espaco-2)" style={{ marginTop: "var(--espaco-4)" }}>
      {acoes.map((acao, i) =>
        acao.href && !acao.desabilitado ? (
          <Link
            key={acao.rotulo}
            href={acao.href}
            data-variante={pintura[i]}
            className={classeDoBotao({ variante: pintura[i], className: "w-full" })}
          >
            {acao.icone}
            {acao.rotulo}
          </Link>
        ) : (
          <Botao
            key={acao.rotulo}
            variante={pintura[i]}
            className="w-full"
            desabilitado={acao.desabilitado}
            carregando={acao.carregando}
            onClick={acao.aoClicar}
          >
            {acao.icone}
            {acao.rotulo}
          </Botao>
        ),
      )}
    </div>
  );
}

interface OQueFazerAgoraProps {
  /** O próximo passo, numa frase: "A área estourou o prazo há 4 dias". */
  titulo: ReactNode;
  texto?: ReactNode;
  acoes: readonly AcaoDoQuadro[];
  /** O que vem antes dos botões: a etapa e o prazo, no Comitê. */
  antes?: ReactNode;
  /** O que vem depois dos botões: o motivo do bloqueio e o Como fazer. */
  children?: ReactNode;
}

/**
 * O quadro "O que fazer agora" da lateral do caso (issue #2408, `PLATAFORMA.md`
 * 4.16): cartão com a borda na cor de ação, o rótulo, o título, o texto e os
 * botões em coluna, um só cheio. No celular ele vem depois do conteúdo, pela
 * ordem do `LeiauteDoCaso`.
 */
export function OQueFazerAgora({ titulo, texto, acoes, antes, children }: OQueFazerAgoraProps) {
  const id = useId();
  return (
    <section aria-labelledby={id} data-o-que-fazer-agora="" style={{ ...CARTAO, borderColor: "var(--cor-acao)" }}>
      <h2 id={id} style={ROTULO}>
        O que fazer agora
      </h2>
      <p style={TITULO}>{titulo}</p>
      {texto ? <p style={TEXTO}>{texto}</p> : null}
      {antes}
      <AcoesEmColuna acoes={acoes} />
      {children}
    </section>
  );
}

interface CartaoDeApoioProps {
  /** O rótulo pequeno do alto: "Prorrogação pedida", "Segurança do paciente". */
  rotulo: string;
  texto?: ReactNode;
  /** Os botões, lado a lado. */
  children?: ReactNode;
  /** O título grande, no lugar do rótulo pequeno ("Prazos", "Sobre a Reunião"). */
  titulo?: boolean;
}

/** Um cartão da lateral abaixo do quadro: rótulo, texto e botões. */
export function CartaoDeApoio({ rotulo, texto, children, titulo = false }: CartaoDeApoioProps) {
  const id = useId();
  return (
    <section aria-labelledby={id} data-cartao-de-apoio="" style={CARTAO}>
      <h2 id={id} style={titulo ? TITULO_DE_SECAO : ROTULO}>
        {rotulo}
      </h2>
      {texto ? <div style={{ ...TEXTO, color: "var(--cor-texto)" }}>{texto}</div> : null}
      {children ? <div style={{ marginTop: "var(--espaco-4)", minWidth: 0 }}>{children}</div> : null}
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

const ROTULO: CSSProperties = {
  margin: 0,
  font: "var(--texto-rotulo)",
  textTransform: "uppercase",
  letterSpacing: "var(--entreletra-caixa-alta)",
  color: "var(--cor-texto-secundario)",
};

const TITULO_DE_SECAO: CSSProperties = {
  margin: 0,
  font: "var(--texto-titulo-secao)",
  textTransform: "uppercase",
  letterSpacing: "var(--entreletra-caixa-alta)",
  color: "var(--cor-texto-titulo)",
};

const TITULO: CSSProperties = {
  margin: "var(--espaco-2) 0 0",
  font: "var(--texto-titulo-bloco)",
  color: "var(--cor-texto-titulo)",
};

const TEXTO: CSSProperties = {
  margin: "var(--espaco-2) 0 0",
  font: "var(--texto-legenda)",
  color: "var(--cor-texto-secundario)",
};
