"use client";

import type { ComponentProps, ReactNode } from "react";

import { useVisualNovo } from "@/hooks/useVisualNovo";
import { NOME_DO_HOSPITAL } from "@/lib/aba-da-tela-publica";

/**
 * A casca de toda tela aberta sem login (issue #2404, PLATAFORMA.md 5.6).
 *
 * Com a chave do visual novo ligada, a tela abre com a superfície de marca no
 * topo: o azul-escuro com degradê discreto, o logotipo todo branco com 64 px
 * de altura alinhado à esquerda com o texto, o nome da tela, a frase do
 * propósito (PLATAFORMA.md 5.7) e uma linha de apoio. Sem foto e sem
 * navegação. O conteúdo da tela vem embaixo, no fundo claro, onde os
 * cartões e os formulários de hoje continuam legíveis. A aba do navegador
 * diz o nome da tela e o do hospital pelo layout da rota
 * (`lib/aba-da-tela-publica.ts`).
 *
 * Com a chave desligada, a casca devolve o `<main>` de hoje com a mesma
 * classe e o mesmo conteúdo: a tela fica como está.
 */

/** As colunas de hoje das telas públicas: a de formulário, a de caso e a de ata. */
export type LarguraDaColuna = "estreita" | "media" | "larga";

const COLUNA: Record<LarguraDaColuna, string> = {
  estreita: "max-w-lg",
  media: "max-w-2xl",
  larga: "max-w-3xl",
};

export interface CascaPublicaProps {
  /** A classe do `<main>` que a tela tem hoje, usada com a chave desligada. */
  classeDeHoje: string;
  /** O nome da tela, na faixa. */
  titulo: string;
  /** A frase do propósito do assunto: "Cuidar bem.", "Agir certo." ou "Crescer juntos.". */
  proposito?: string;
  /** Uma linha que liga a frase à ação da tela. */
  apoio?: string;
  /** A largura da coluna da tela, para o texto da faixa alinhar à esquerda com o conteúdo. */
  largura?: LarguraDaColuna;
  /** A classe do que vem abaixo da faixa, no visual novo (a tela que centraliza um cartão, por exemplo). */
  classeDoConteudo?: string;
  children: ReactNode;
}

export function CascaPublica({
  classeDeHoje,
  titulo,
  proposito,
  apoio,
  largura = "estreita",
  classeDoConteudo = "min-w-0",
  children,
}: CascaPublicaProps) {
  const visualNovo = useVisualNovo();

  if (!visualNovo) return <main className={classeDeHoje}>{children}</main>;

  return (
    <main
      data-tela-publica
      className="min-h-screen min-w-0 overflow-x-clip bg-[var(--cor-fundo-tela)] text-[color:var(--cor-texto)]"
    >
      <FaixaDeMarca titulo={titulo} proposito={proposito} apoio={apoio} largura={largura} />
      <div className={classeDoConteudo}>{children}</div>
    </main>
  );
}

/** O topo de marca de uma tela pública, sem o conteúdo dela. */
export function FaixaDeMarca({
  titulo,
  proposito,
  apoio,
  largura = "estreita",
}: Pick<CascaPublicaProps, "titulo" | "proposito" | "apoio" | "largura">) {
  return (
    <header
      data-faixa-de-marca
      className="[background:var(--degrade-marca)] text-[color:var(--cor-texto-sobre-marca)]"
    >
      <div className={`mx-auto w-full min-w-0 ${COLUNA[largura]} px-[var(--espaco-4)] pt-[var(--espaco-7)] pb-[var(--espaco-8)]`}>
        {/* O arquivo do logotipo tem fundo branco: cinza, invertido e com
            contraste, o desenho fica branco e o fundo preto, que o modo
            "screen" apaga sobre o azul. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/logo-hsm.png"
          alt={NOME_DO_HOSPITAL}
          data-logo="branco"
          draggable={false}
          className="block h-[64px] w-auto max-w-full select-none mix-blend-screen [filter:grayscale(1)_invert(1)_contrast(3)]"
        />
        <h1 className="mt-[var(--espaco-6)] break-words [font:var(--texto-titulo-pagina)] uppercase tracking-[var(--entreletra-caixa-alta)]">
          {titulo}
        </h1>
        {proposito && (
          <p className="mt-[var(--espaco-3)] [font:var(--texto-titulo-secao)] text-[color:var(--cor-dourado-claro)]">
            {proposito}
          </p>
        )}
        {apoio && (
          <p className="mt-[var(--espaco-2)] max-w-[52ch] [font:var(--texto-leitura)] text-[color:var(--cor-texto-sobre-marca-secundario)]">
            {apoio}
          </p>
        )}
      </div>
    </header>
  );
}

/**
 * O cartão branco do formulário de uma tela pública, no fundo claro abaixo da
 * faixa, na coluna estreita, alinhado com o texto da faixa.
 */
export function CartaoPublico({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto w-full min-w-0 max-w-lg px-[var(--espaco-4)] py-[var(--espaco-7)]">
      <div className="flex min-w-0 flex-col gap-[var(--espaco-5)] rounded-[var(--raio)] border-[length:var(--espessura-borda)] border-solid border-[color:var(--cor-borda-sutil)] bg-[var(--cor-superficie)] p-[var(--espaco-6)] shadow-[var(--sombra-elevada)] max-md:p-[var(--espaco-5)]">
        {children}
      </div>
    </div>
  );
}

/** O link de uma tela pública: sempre sublinhado, na cor de link do núcleo. */
export const CLASSE_DO_LINK =
  "[font:var(--texto-corpo)] text-[color:var(--cor-texto-link)] underline underline-offset-2";

/**
 * O título de um estado da tela (o passo, a confirmação, o caso). Hoje é o h1
 * da tela; no visual novo o h1 é o nome da tela na faixa, e este desce a h2.
 */
export function TituloDaTela({ ref, ...props }: ComponentProps<"h1">) {
  return useVisualNovo() ? <h2 ref={ref} {...props} /> : <h1 ref={ref} {...props} />;
}

/** O que só existe no visual de hoje, como o logo e o título antigos da tela. */
export function SoNoVisualDeHoje({ children }: { children: ReactNode }) {
  return useVisualNovo() ? null : <>{children}</>;
}
