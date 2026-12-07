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

/**
 * A coluna única das telas públicas (issue #2463, `telas.css` `.publica`):
 * até 760 px, centrada, para a faixa e o conteúdo. O texto da faixa alinha à
 * esquerda com o cartão.
 */
export const COLUNA = "mx-auto w-full min-w-0 max-w-[760px]";

/** O lugar do hospital, no rodapé de toda tela pública. */
export const LUGAR_DO_HOSPITAL = "Hospital São Matheus, Bangu, Rio de Janeiro";

export interface CascaPublicaProps {
  /** A classe do `<main>` que a tela tem hoje, usada com a chave desligada. */
  classeDeHoje: string;
  /** O nome da tela, na faixa. */
  titulo: string;
  /** A frase do propósito do assunto: "Cuidar bem.", "Agir certo." ou "Crescer juntos.". */
  proposito?: string;
  /** Uma linha que liga a frase à ação da tela. */
  apoio?: string;
  /** A classe do que vem dentro da coluna, no visual novo (a tela que centraliza um cartão, por exemplo). */
  classeDoConteudo?: string;
  /** O que vem abaixo do cartão, fora dele (as portas do Canal de Conduta). */
  depois?: ReactNode;
  children: ReactNode;
}

export function CascaPublica({
  classeDeHoje,
  titulo,
  proposito,
  apoio,
  classeDoConteudo = "min-w-0",
  depois,
  children,
}: CascaPublicaProps) {
  const visualNovo = useVisualNovo();

  if (!visualNovo) return <main className={classeDeHoje}>{children}</main>;

  return (
    <MoldeDaTelaPublica faixa={<FaixaDeMarca titulo={titulo} proposito={proposito} apoio={apoio} />} depois={depois}>
      <div className={classeDoConteudo}>{children}</div>
    </MoldeDaTelaPublica>
  );
}

/**
 * O molde de toda tela pública no visual novo: a faixa, a coluna que sobe 60
 * px sobre ela, o que vem depois do cartão e o rodapé. A faixa é opcional para
 * o Canal de Conduta, que a tira quando a abertura responde fechada.
 */
export function MoldeDaTelaPublica({
  faixa,
  depois,
  rodape = true,
  children,
}: {
  faixa?: ReactNode;
  depois?: ReactNode;
  rodape?: boolean;
  children: ReactNode;
}) {
  return (
    <main
      data-tela-publica
      className="min-h-screen min-w-0 overflow-x-clip bg-[var(--cor-fundo-tela)] text-[color:var(--cor-texto)]"
    >
      {faixa}
      <div
        data-miolo-publico
        className={`relative ${COLUNA} ${faixa ? "-mt-[60px]" : "pt-[var(--espaco-7)]"} px-[var(--espaco-4)] pb-[var(--espaco-9)]`}
      >
        {children}
      </div>
      {depois}
      {rodape && <RodapePublico />}
    </main>
  );
}

/** O rodapé de toda tela pública: o lugar do hospital, centrado, em legenda. */
export function RodapePublico() {
  return (
    <footer
      data-rodape-publico
      className="px-[var(--espaco-4)] pb-[var(--espaco-7)] text-center [font:var(--texto-legenda)] text-[color:var(--cor-texto-secundario)]"
    >
      {LUGAR_DO_HOSPITAL}
    </footer>
  );
}

/**
 * O topo de marca de uma tela pública, sem o conteúdo dela, na ordem da
 * referência: logotipo, título, apoio e, por último, o propósito em dourado.
 */
export function FaixaDeMarca({
  titulo,
  proposito,
  apoio,
}: Pick<CascaPublicaProps, "titulo" | "proposito" | "apoio">) {
  return (
    <header
      data-faixa-de-marca
      className="[background:var(--degrade-marca)] text-[color:var(--cor-texto-sobre-marca)]"
    >
      <div className={`${COLUNA} px-[var(--espaco-5)] pt-[var(--espaco-7)] pb-[88px]`}>
        {/* O arquivo transparente do logotipo branco: nada de filtro. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/logo-hsm-branco.png"
          alt={NOME_DO_HOSPITAL}
          data-logo="branco"
          draggable={false}
          className="block h-[64px] w-auto max-w-full select-none"
        />
        <h1 className="mt-[var(--espaco-7)] break-words [font:var(--texto-saudacao)] uppercase tracking-[var(--entreletra-caixa-alta)] max-sm:[font:20px/24px_var(--fonte)]">
          {titulo}
        </h1>
        {apoio && (
          <p className="mt-[10px] max-w-[52ch] [font:var(--texto-corpo)] text-[color:var(--cor-texto-sobre-marca-secundario)]">
            {apoio}
          </p>
        )}
        {proposito && (
          <p className="mt-[var(--espaco-4)] [font:var(--texto-titulo-pagina)] text-[color:var(--cor-dourado-vivo)]">
            {proposito}
          </p>
        )}
      </div>
    </header>
  );
}

/**
 * O cartão branco de uma tela pública, na coluna que sobe sobre a faixa.
 */
export function CartaoPublico({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <section
      data-cartao-publico
      className={`flex min-w-0 flex-col gap-[var(--espaco-5)] rounded-[var(--raio)] border-[length:var(--espessura-borda)] border-solid border-[color:var(--cor-borda-sutil)] bg-[var(--cor-superficie)] p-[26px] shadow-[var(--sombra-elevada)] max-sm:px-[var(--espaco-4)] max-sm:py-[18px] ${className}`}
    >
      {children}
    </section>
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
