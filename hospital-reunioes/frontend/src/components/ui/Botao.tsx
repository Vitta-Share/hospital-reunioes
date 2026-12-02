"use client";

import type { ButtonHTMLAttributes, MouseEvent } from "react";

import { ANEL_MOSTRADO, ANEL_NO_FOCO } from "./anelDeFoco";

/**
 * O botão do design system do hospital (issue #2391, ADR 0118), feito à mão
 * como o `Select` (ADR 0012). Regras na seção 4.1 do
 * `docs/design-system/PLATAFORMA.md`; a aparência de cada estado reproduz o
 * `componentes.html` do pacote do diretor.
 *
 * Cada classe de cor vem escrita por inteiro, nunca montada: o Tailwind só
 * gera a classe que encontra literal no código.
 */

export type VarianteDoBotao = "cheio" | "contorno" | "texto" | "destrutivo";

/** `linha` é o botão de 32 px da linha de lista; `celular`, o de 48 px fixo. */
export type TamanhoDoBotao = "padrao" | "linha" | "celular";

/** Estado de interação mostrado parado, para a vitrine dos componentes. */
export type EstadoMostradoDoBotao = "hover" | "foco" | "pressionado";

export interface BotaoProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variante?: VarianteDoBotao;
  tamanho?: TamanhoDoBotao;
  /** Cinza, com `aria-disabled`: continua no Tab, mas não age nem reage ao ponteiro. */
  desabilitado?: boolean;
  /** Mantém as cores da variante, com giro e `aria-busy`; não aceita segundo clique. */
  carregando?: boolean;
  mostrarEstado?: EstadoMostradoDoBotao;
}

interface Pintura {
  texto: string;
  padrao: string;
  hover: string;
  pressionado: string;
  aoPassar: string;
  aoPressionar: string;
}

const PINTURA: Record<VarianteDoBotao, Pintura> = {
  cheio: {
    texto: "text-[color:var(--cor-texto-sobre-cor)]",
    padrao: "bg-[var(--cor-acao)] border-[color:var(--cor-acao)]",
    hover: "bg-[var(--cor-acao-hover)] border-[color:var(--cor-acao-hover)]",
    pressionado: "bg-[var(--cor-acao-pressionado)] border-[color:var(--cor-acao-pressionado)]",
    aoPassar: "hover:bg-[var(--cor-acao-hover)] hover:border-[color:var(--cor-acao-hover)]",
    aoPressionar: "active:bg-[var(--cor-acao-pressionado)] active:border-[color:var(--cor-acao-pressionado)]",
  },
  contorno: {
    texto: "text-[color:var(--cor-acao)]",
    padrao: "bg-[var(--cor-superficie)] border-[color:var(--cor-acao)]",
    hover: "bg-[var(--cor-acao-suave-hover)] border-[color:var(--cor-acao)]",
    pressionado: "bg-[var(--cor-acao-suave-pressionado)] border-[color:var(--cor-acao)]",
    aoPassar: "hover:bg-[var(--cor-acao-suave-hover)] hover:border-[color:var(--cor-acao)]",
    aoPressionar: "active:bg-[var(--cor-acao-suave-pressionado)] active:border-[color:var(--cor-acao)]",
  },
  texto: {
    texto: "text-[color:var(--cor-acao)]",
    padrao: "bg-transparent border-transparent",
    hover: "bg-[var(--cor-acao-suave-hover)] border-transparent",
    pressionado: "bg-[var(--cor-acao-suave-pressionado)] border-transparent",
    aoPassar: "hover:bg-[var(--cor-acao-suave-hover)] hover:border-transparent",
    aoPressionar: "active:bg-[var(--cor-acao-suave-pressionado)] active:border-transparent",
  },
  destrutivo: {
    texto: "text-[color:var(--cor-critico-texto)]",
    padrao: "bg-[var(--cor-superficie)] border-[color:var(--cor-critico-texto)]",
    hover: "bg-[var(--cor-critico-fundo)] border-[color:var(--cor-critico-texto)]",
    pressionado: "bg-[var(--cor-critico-fundo-pressionado)] border-[color:var(--cor-critico-texto)]",
    aoPassar: "hover:bg-[var(--cor-critico-fundo)] hover:border-[color:var(--cor-critico-texto)]",
    aoPressionar: "active:bg-[var(--cor-critico-fundo-pressionado)] active:border-[color:var(--cor-critico-texto)]",
  },
};

const DESABILITADO =
  "bg-[var(--cor-acao-desabilitado)] border-[color:var(--cor-acao-desabilitado)] " +
  "text-[color:var(--cor-texto-sobre-desabilitado)] cursor-not-allowed";


/** Altura e respiro lateral: 20 px, ou 16 px no botão de 32 px. Abaixo de 768 px, 48 px sempre. */
const MEDIDA: Record<TamanhoDoBotao, string> = {
  padrao: "h-[var(--altura-botao)] px-[var(--espaco-5)]",
  linha: "h-[var(--altura-botao-linha)] px-[var(--espaco-4)]",
  celular: "h-[var(--altura-botao-celular)] px-[var(--espaco-5)]",
};
const NO_CELULAR = "max-md:h-[var(--altura-botao-celular)]";

const BASE =
  "inline-flex items-center justify-center gap-[var(--espaco-2)] min-w-[96px] whitespace-nowrap " +
  "rounded-[var(--raio)] border-[length:var(--espessura-borda)] border-solid " +
  "[font:var(--texto-botao)] uppercase tracking-[var(--entreletra-caixa-alta)] " +
  "transition-colors duration-[var(--tempo-hover)] motion-reduce:transition-none";

function pinturaDoEstado(
  pintura: Pintura,
  { desabilitado, carregando, mostrarEstado }: Pick<BotaoProps, "desabilitado" | "carregando" | "mostrarEstado">,
): string {
  if (desabilitado) return DESABILITADO;
  if (carregando) return `${pintura.texto} ${pintura.padrao} cursor-progress`;
  const fundo =
    mostrarEstado === "hover" ? pintura.hover : mostrarEstado === "pressionado" ? pintura.pressionado : pintura.padrao;
  return `${pintura.texto} ${fundo} ${pintura.aoPassar} ${pintura.aoPressionar} cursor-pointer`;
}

type AparenciaDoBotao = Pick<BotaoProps, "variante" | "tamanho" | "desabilitado" | "carregando" | "mostrarEstado">;

/**
 * As classes do botão, para o link que leva a outra tela ter a mesma cara do
 * botão (a ação da linha de lista que abre a tela dona, issue #2405): o link
 * continua link, e abre em outra aba com Ctrl, Cmd ou o botão do meio.
 */
export function classeDoBotao({
  variante = "cheio",
  tamanho = "padrao",
  desabilitado = false,
  carregando = false,
  mostrarEstado,
}: AparenciaDoBotao = {}): string {
  return [
    BASE,
    MEDIDA[tamanho],
    NO_CELULAR,
    pinturaDoEstado(PINTURA[variante], { desabilitado, carregando, mostrarEstado }),
    ANEL_NO_FOCO,
    mostrarEstado === "foco" ? ANEL_MOSTRADO : "",
  ]
    .filter(Boolean)
    .join(" ");
}

export function Botao({
  variante = "cheio",
  tamanho = "padrao",
  desabilitado = false,
  carregando = false,
  mostrarEstado,
  type = "button",
  className = "",
  onClick,
  children,
  ...resto
}: BotaoProps) {
  const travado = desabilitado || carregando;
  const classe = [classeDoBotao({ variante, tamanho, desabilitado, carregando, mostrarEstado }), className]
    .filter(Boolean)
    .join(" ");

  function aoClicar(evento: MouseEvent<HTMLButtonElement>) {
    if (travado) {
      evento.preventDefault();
      return;
    }
    onClick?.(evento);
  }

  return (
    <button
      type={type}
      className={classe}
      aria-disabled={desabilitado || undefined}
      aria-busy={carregando || undefined}
      onClick={aoClicar}
      {...resto}
    >
      {carregando && (
        <span
          aria-hidden
          data-giro="true"
          className="size-[16px] shrink-0 rounded-full border-2 border-current border-r-transparent animate-spin [animation-duration:var(--tempo-giro)] motion-reduce:[animation-duration:2s]"
        />
      )}
      {children}
    </button>
  );
}
