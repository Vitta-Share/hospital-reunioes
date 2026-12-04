"use client";

import { useId, type InputHTMLAttributes, type ReactNode } from "react";
import { Check, CircleX } from "lucide-react";

import { ANEL_MOSTRADO, ANEL_NO_FOCO } from "./anelDeFoco";

/**
 * O campo de formulário do design system do hospital (issue #2391, ADR 0118),
 * feito à mão como o `Select` (ADR 0012). Regras na seção 4.2 do
 * `docs/design-system/PLATAFORMA.md`; a aparência de cada estado reproduz o
 * `componentes.html` do pacote do diretor.
 *
 * Cada classe de cor vem escrita por inteiro, nunca montada: o Tailwind só
 * gera a classe que encontra literal no código.
 */

/** Os cinco estados do campo; o ponteiro em cima e o foco vêm da interação. */
export type EstadoDoCampo = "inativo" | "invalido" | "confirmado" | "leitura" | "desabilitado";

/** Estado de interação mostrado parado, para a vitrine dos componentes. */
export type EstadoMostradoDoCampo = "hover" | "foco";

export interface CampoProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "disabled"> {
  /** Fixo, acima do campo, em caixa alta. O texto de exemplo nunca o substitui. */
  rotulo: string;
  /** Abaixo do campo, em legenda; no estado inválido, é a mensagem do erro. */
  ajuda?: string;
  estado?: EstadoDoCampo;
  mostrarEstado?: EstadoMostradoDoCampo;
  /** O botão que fica na mesma linha do campo, à direita (o "Mostrar" da senha). */
  aoLado?: ReactNode;
}

const INATIVO = "bg-[var(--cor-superficie-rebaixada)] border-[color:var(--cor-borda-controle)]";
const INATIVO_SOB_O_PONTEIRO =
  "bg-[var(--cor-superficie-rebaixada)] border-[color:var(--cor-borda-controle-hover)]";
const AO_PASSAR = "hover:border-[color:var(--cor-borda-controle-hover)]";

const PINTURA: Record<EstadoDoCampo, string> = {
  inativo: `${INATIVO} ${AO_PASSAR}`,
  invalido: "bg-[var(--cor-campo-invalido-fundo)] border-[color:var(--cor-critico-solido)]",
  confirmado: `${INATIVO} ${AO_PASSAR} pr-[var(--espaco-8)]`,
  leitura: "bg-transparent border-[color:var(--cor-borda)]",
  desabilitado:
    "bg-[var(--cor-acao-desabilitado)] border-[color:var(--cor-acao-desabilitado)] " +
    "text-[color:var(--cor-texto-sobre-desabilitado)] cursor-not-allowed",
};


const BASE =
  "w-full min-w-0 h-[var(--altura-campo)] max-md:h-[var(--altura-campo-celular)] px-[var(--espaco-3)] " +
  "rounded-[var(--raio)] border-[length:var(--espessura-borda)] border-solid " +
  "[font:var(--texto-corpo)] normal-case tracking-normal " +
  "placeholder:text-[color:var(--cor-texto-secundario)]";

function pinturaDoCampo(estado: EstadoDoCampo, mostrarEstado?: EstadoMostradoDoCampo): string {
  const pintura =
    mostrarEstado === "hover" && estado === "inativo" ? INATIVO_SOB_O_PONTEIRO : PINTURA[estado];
  const texto = estado === "desabilitado" ? "" : "text-[color:var(--cor-texto)]";
  return `${pintura} ${texto}`;
}

export function Campo({
  rotulo,
  ajuda,
  estado = "inativo",
  mostrarEstado,
  id,
  className = "",
  readOnly,
  aoLado,
  ...resto
}: CampoProps) {
  const gerado = useId();
  const idDoCampo = id ?? `campo-${gerado}`;
  const idDaAjuda = `${idDoCampo}-ajuda`;
  const invalido = estado === "invalido";
  const desabilitado = estado === "desabilitado";

  const classe = [
    BASE,
    pinturaDoCampo(estado, mostrarEstado),
    ANEL_NO_FOCO,
    mostrarEstado === "foco" ? ANEL_MOSTRADO : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className="flex min-w-0 flex-col gap-[var(--espaco-2)]">
      <label
        htmlFor={idDoCampo}
        className="[font:var(--texto-rotulo)] uppercase tracking-[var(--entreletra-caixa-alta)] text-[color:var(--cor-texto-titulo)]"
      >
        {rotulo}
      </label>
      <div className={aoLado ? "relative flex gap-[var(--espaco-2)]" : "relative flex"}>
        <input
          id={idDoCampo}
          className={classe}
          aria-describedby={ajuda ? idDaAjuda : undefined}
          aria-invalid={invalido || undefined}
          aria-disabled={desabilitado || undefined}
          readOnly={readOnly || estado === "leitura" || desabilitado}
          {...resto}
        />
        {estado === "confirmado" && (
          <Check
            aria-hidden
            data-visto="true"
            size={18}
            strokeWidth={1.75}
            className="pointer-events-none absolute right-[var(--espaco-3)] top-1/2 -translate-y-1/2 text-[color:var(--cor-sucesso-solido)]"
          />
        )}
        {aoLado}
      </div>
      {ajuda && (
        <span
          id={idDaAjuda}
          className={`-mt-[var(--espaco-1)] flex items-center gap-[var(--espaco-1)] [font:var(--texto-legenda)] ${
            invalido ? "text-[color:var(--cor-critico-texto)]" : "text-[color:var(--cor-texto-secundario)]"
          }`}
        >
          {invalido && <CircleX aria-hidden size={16} strokeWidth={1.75} className="shrink-0" />}
          {ajuda}
        </span>
      )}
    </div>
  );
}
