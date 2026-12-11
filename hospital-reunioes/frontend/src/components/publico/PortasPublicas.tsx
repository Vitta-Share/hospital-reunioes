import type { ReactNode } from "react";

/**
 * As portas das telas públicas (issue #2463): a grade de atalhos do
 * protótipo. No login, `pub-canais`, ícone e texto curtos dentro do cartão
 * "Não trabalha no hospital?"; no Canal de Conduta, `pub-portas`, título e
 * explicação abaixo do cartão. No celular, uma coluna.
 */
export interface PortaPublica {
  href: string;
  titulo: string;
  descricao?: string;
  icone?: ReactNode;
  /** Abre em outra aba (o PDF do Código de Conduta). */
  novaAba?: boolean;
}

export function PortasPublicas({ rotulo, portas }: { rotulo: string; portas: PortaPublica[] }) {
  const comDescricao = portas.some((p) => p.descricao);
  return (
    <nav aria-label={rotulo}>
      <div
        data-portas
        className={`grid grid-cols-1 ${
          comDescricao
            ? "gap-[10px] sm:grid-cols-[repeat(auto-fit,minmax(200px,1fr))]"
            : "gap-[var(--espaco-2)] sm:grid-cols-[repeat(auto-fit,minmax(160px,1fr))]"
        }`}
      >
        {portas.map((porta) => (
          <a
            key={porta.href + porta.titulo}
            href={porta.href}
            target={porta.novaAba ? "_blank" : undefined}
            rel={porta.novaAba ? "noopener" : undefined}
            className={`flex min-w-0 normal-case tracking-normal border-[length:var(--espessura-borda)] border-solid border-[color:var(--cor-borda-sutil)] bg-[var(--cor-superficie)] text-left no-underline transition-colors duration-[var(--tempo-hover)] hover:bg-[var(--cor-superficie-rebaixada)] ${
              comDescricao
                ? "flex-col gap-[2px] rounded-[var(--raio)] px-[14px] py-[var(--espaco-3)] [font:var(--texto-legenda)] text-[color:var(--cor-texto)]"
                : "min-h-[52px] items-center gap-[10px] rounded-[8px] px-[14px] py-[10px] text-[14px] leading-[18px] text-[color:var(--cor-texto-titulo)]"
            }`}
          >
            {porta.icone && (
              <span aria-hidden className="shrink-0">
                {porta.icone}
              </span>
            )}
            {comDescricao ? (
              <>
                <b className="[font:var(--texto-corpo)] text-[color:var(--cor-texto-titulo)]">{porta.titulo}</b>
                {porta.descricao}
              </>
            ) : (
              porta.titulo
            )}
          </a>
        ))}
      </div>
    </nav>
  );
}
