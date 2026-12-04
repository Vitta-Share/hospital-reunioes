"use client";

import type { ReactNode, Ref } from "react";

import { CartaoPublico } from "./CascaPublica";

/**
 * O cartão de um passo das telas públicas (issue #2463, `passo` do protótipo
 * `telas/publicas.js`): a barra de progresso em segmentos, um por passo, com
 * os feitos na cor de ação; a linha "Passo 2 de 5 · Sobre o quê" em rótulo; a
 * pergunta do passo; o texto de apoio; os campos; e o pé separado por uma
 * linha, com "Voltar" à esquerda e a ação principal à direita. No celular (até
 * 640 px) o pé empilha, a principal em cima, as duas em largura total.
 *
 * Sem `passo`, é o cartão da abertura, da tela final ou de uma tela sem
 * passos (entrar, acompanhar): sem progresso e sem a linha do passo.
 */

export interface PassoDoCartao {
  n: number;
  total: number;
  rotulo: string;
}

export interface CartaoDePassoProps {
  passo?: PassoDoCartao;
  /** O rótulo acima do título, quando não há passo (o módulo do protocolo no Acompanhar). */
  sobretitulo?: ReactNode;
  titulo: ReactNode;
  texto?: ReactNode;
  /** A ação da esquerda: "Voltar", um link ("Esqueci minha senha") ou nada. */
  voltar?: ReactNode;
  /** A ação principal, à direita. */
  principal?: ReactNode;
  /** O título recebe o foco a cada passo novo, para o leitor de tela dizer onde a pessoa está. */
  tituloRef?: Ref<HTMLHeadingElement>;
  children?: ReactNode;
}

/** A linha do passo e o rótulo de um grupo: 12 px, caixa alta, cor secundária. */
export const CLASSE_DO_ROTULO_PUBLICO =
  "[font:var(--texto-rotulo)] font-bold uppercase tracking-[var(--entreletra-caixa-alta)] text-[color:var(--cor-texto-secundario)]";

/** O link do pé (Esqueci minha senha, Já fiz uma: acompanhar), sem sublinhado, como o do protótipo. */
export const CLASSE_DO_LINK_DO_PE =
  "inline-flex min-h-[44px] items-center [font:var(--texto-corpo)] font-bold text-[color:var(--cor-texto-link)] no-underline hover:underline max-sm:justify-center";

export function CartaoDePasso({ passo, sobretitulo, titulo, texto, voltar, principal, tituloRef, children }: CartaoDePassoProps) {
  return (
    <CartaoPublico className="!gap-0">
      {passo && (
        <>
          <div
            data-progresso
            role="progressbar"
            aria-label="Progresso"
            aria-valuemin={1}
            aria-valuemax={passo.total}
            aria-valuenow={passo.n}
            className="mb-[var(--espaco-4)] flex gap-[6px]"
          >
            {Array.from({ length: passo.total }, (_, i) => (
              <span
                key={i}
                data-feito={i < passo.n ? "" : undefined}
                className={`h-[5px] flex-1 rounded-full ${
                  i < passo.n ? "bg-[var(--cor-acao)]" : "bg-[var(--cor-borda-sutil)]"
                }`}
              />
            ))}
          </div>
          <p data-linha-do-passo className={`mb-[var(--espaco-1)] ${CLASSE_DO_ROTULO_PUBLICO}`}>
            Passo {passo.n} de {passo.total} · {passo.rotulo}
          </p>
        </>
      )}
      {sobretitulo}
      <h2
        ref={tituloRef}
        tabIndex={tituloRef ? -1 : undefined}
        className="mb-[6px] break-words text-[22px] leading-[28px] uppercase tracking-[var(--entreletra-caixa-alta)] text-[color:var(--cor-texto-titulo)] focus:outline-none max-sm:text-[20px] max-sm:leading-[24px]"
      >
        {titulo}
      </h2>
      {texto && (
        <p className="mb-[18px] max-w-[60ch] [font:var(--texto-corpo)] text-[color:var(--cor-texto-secundario)]">
          {texto}
        </p>
      )}
      <div data-campos-do-passo className="flex min-w-0 flex-col gap-[var(--espaco-4)]">
        {children}
      </div>
      {(voltar || principal) && <PeDoPasso voltar={voltar} principal={principal} />}
    </CartaoPublico>
  );
}

/** O pé do cartão: a linha, a ação da esquerda e a principal à direita. */
export function PeDoPasso({ voltar, principal }: { voltar?: ReactNode; principal?: ReactNode }) {
  return (
    <div
      data-pe-do-passo
      className="mt-[var(--espaco-6)] flex flex-wrap items-center justify-between gap-[10px] border-t border-solid border-[color:var(--cor-borda-sutil)] pt-[18px] max-sm:flex-col-reverse max-sm:items-stretch max-sm:[&>*]:w-full"
    >
      {voltar ?? <span aria-hidden />}
      {principal && <span className="flex min-w-[150px] max-sm:[&>*]:w-full [&>*]:w-full">{principal}</span>}
    </div>
  );
}

/** Um bloco de leitura dentro do cartão (`pub-bloco`): título em rótulo e o texto. */
export function BlocoPublico({
  titulo,
  tom = "neutro",
  children,
}: {
  titulo?: string;
  tom?: "neutro" | "alerta" | "critico";
  children: ReactNode;
}) {
  const fundo =
    tom === "alerta"
      ? "bg-[var(--cor-alerta-fundo)]"
      : tom === "critico"
        ? "bg-[var(--cor-critico-fundo)]"
        : "bg-[var(--cor-superficie-rebaixada)]";
  const corDoTitulo =
    tom === "alerta"
      ? "text-[color:var(--cor-alerta-texto)]"
      : tom === "critico"
        ? "text-[color:var(--cor-critico-texto)]"
        : "text-[color:var(--cor-texto-secundario)]";
  return (
    <div data-bloco-publico={tom} className={`rounded-[var(--raio)] px-[var(--espaco-4)] py-[14px] ${fundo}`}>
      {titulo && (
        <h3
          className={`mb-[6px] [font:var(--texto-rotulo)] font-bold uppercase tracking-[var(--entreletra-caixa-alta)] ${corDoTitulo}`}
        >
          {titulo}
        </h3>
      )}
      <div className="[font:var(--texto-corpo)] text-[color:var(--cor-texto)]">{children}</div>
    </div>
  );
}

/** A lista de três itens da abertura. */
export function ItensDaAbertura({ itens }: { itens: string[] }) {
  return (
    <ul className="m-0 flex list-disc flex-col gap-[6px] pl-[20px] [font:var(--texto-corpo)] text-[color:var(--cor-texto)]">
      {itens.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}
