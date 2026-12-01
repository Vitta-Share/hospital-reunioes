"use client";

import type { ButtonHTMLAttributes } from "react";

/**
 * O botão do design system do hospital (issue #2391, ADR 0118), feito à mão
 * como o `Select` (ADR 0012). Regras na seção 4.1 do
 * `docs/design-system/PLATAFORMA.md`.
 */
export function Botao({ children, type = "button", ...resto }: ButtonHTMLAttributes<HTMLButtonElement>) {
  const classe = [
    "inline-flex items-center justify-center",
    "h-[var(--altura-botao)]",
    "rounded-[var(--raio)]",
    "[font:var(--texto-botao)]",
    "bg-[var(--cor-acao)] border-[color:var(--cor-acao)]",
    "text-[color:var(--cor-texto-sobre-cor)]",
  ].join(" ");
  return (
    <button type={type} className={classe} {...resto}>
      {children}
    </button>
  );
}
