import React from "react";

interface LogoProps {
  className?: string;
  variant?: "default" | "white";
  layout?: "horizontal" | "vertical";
  size?: "sm" | "md" | "lg";
}

/**
 * O arquivo de cada variante. A branca é um arquivo próprio, com fundo
 * transparente (issue #2462): o filtro que pintava de branco o logotipo de
 * fundo branco opaco pintava o retângulo inteiro, e o menu mostrava um
 * quadrado branco no lugar da marca.
 */
const ARQUIVO = { default: "/logo-hsm.png", white: "/logo-hsm-branco.png" } as const;

export function Logo({
  className = "",
  variant = "default",
  layout = "vertical",
  size = "md",
}: LogoProps) {
  const isHorizontal = layout === "horizontal";

  const containerSize = {
    sm: isHorizontal ? "w-44" : "w-32",
    md: isHorizontal ? "w-56" : "w-44",
    lg: isHorizontal ? "w-72" : "w-64",
  }[size];

  return (
    <div
      data-logo={variant}
      className={`flex items-center justify-center ${containerSize} ${className}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={ARQUIVO[variant]}
        alt="Hospital São Matheus"
        className="w-full h-auto transition-all duration-300 hover:scale-105 pointer-events-none select-none"
        draggable={false}
      />
    </div>
  );
}
