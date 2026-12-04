"use client";

import { useId, type ReactNode } from "react";

import { CLASSE_DO_ROTULO_PUBLICO } from "./CartaoDePasso";

/**
 * As opções grandes das telas públicas (issue #2463, `.opcoes-grandes` do
 * protótipo): botões com título e explicação, em grade que vira uma coluna no
 * celular, com a escolhida marcada por `aria-pressed` e contorno escuro.
 */
export interface OpcaoGrande<T extends string> {
  valor: T;
  titulo: string;
  explicacao?: string;
}

export function OpcoesGrandes<T extends string>({
  rotulo,
  opcoes,
  escolhida,
  aoEscolher,
}: {
  rotulo: ReactNode;
  opcoes: readonly OpcaoGrande<T>[];
  escolhida: T | null;
  aoEscolher: (valor: T) => void;
}) {
  const id = useId();
  return (
    <div className="flex min-w-0 flex-col gap-[var(--espaco-2)]">
      <p id={id} className={CLASSE_DO_ROTULO_PUBLICO}>
        {rotulo}
      </p>
      <div
        role="group"
        aria-labelledby={id}
        className="grid grid-cols-1 gap-[10px] sm:grid-cols-[repeat(auto-fit,minmax(200px,1fr))]"
      >
        {opcoes.map(({ valor, titulo, explicacao }) => {
          const marcada = escolhida === valor;
          return (
            <button
              key={valor}
              type="button"
              aria-pressed={marcada}
              onClick={() => aoEscolher(valor)}
              className={`flex min-h-[48px] min-w-0 flex-col gap-[var(--espaco-1)] rounded-[var(--raio)] border-[length:var(--espessura-borda)] border-solid p-[var(--espaco-4)] text-left normal-case tracking-normal transition-colors duration-[var(--tempo-hover)] ${
                marcada
                  ? "border-[color:var(--cor-texto-titulo)] bg-[var(--cor-superficie-selecionada)] shadow-[inset_0_0_0_1px_var(--cor-texto-titulo)]"
                  : "border-[color:var(--cor-borda-controle)] bg-[var(--cor-superficie)] hover:bg-[var(--cor-acao-suave-hover)]"
              }`}
            >
              <b className="[font:var(--texto-titulo-bloco)] font-bold text-[color:var(--cor-texto-titulo)]">{titulo}</b>
              {explicacao && (
                <small className="[font:var(--texto-legenda)] text-[color:var(--cor-texto-secundario)]">
                  {explicacao}
                </small>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
