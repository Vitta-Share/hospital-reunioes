"use client";

// A busca do design system (issue #2464, PRD #2342, `PLATAFORMA.md` 4.13 e
// 4.16): o campo com a lupa, 40 px e raio de 12 px, no topo da lista e acima
// das abas. É o `.busca-lista` do site do diretor; o anel de foco fica na
// caixa inteira, não só no texto.

import { useRef } from "react";
import { Search, X } from "lucide-react";

interface BuscaProps {
  /** O nome do campo e a dica dentro dele: "Buscar por nome, código ou setor". */
  rotulo: string;
  valor: string;
  aoMudar: (texto: string) => void;
}

const CLASSE_DA_CAIXA =
  "flex min-w-0 items-center gap-(--espaco-2) px-(--espaco-3) h-(--altura-campo) max-md:h-(--altura-campo-celular) " +
  "rounded-(--raio) border-solid border-(length:--espessura-borda) border-(--cor-borda-controle) bg-(--cor-superficie) " +
  "text-(--cor-texto-secundario) hover:border-(--cor-borda-controle-hover) " +
  "focus-within:outline-2 focus-within:outline-solid focus-within:outline-offset-2 focus-within:outline-(--cor-foco)";

export function Busca({ rotulo, valor, aoMudar }: BuscaProps) {
  const campo = useRef<HTMLInputElement>(null);
  return (
    <div data-busca="" className={CLASSE_DA_CAIXA}>
      <Search aria-hidden size={16} style={{ flex: "none" }} />
      <input
        ref={campo}
        type="search"
        aria-label={rotulo}
        placeholder={rotulo}
        value={valor}
        onChange={(evento) => aoMudar(evento.target.value)}
        className="min-w-0 flex-1 border-0 bg-transparent outline-none! [&::-webkit-search-cancel-button]:hidden"
        style={{ font: "var(--texto-corpo)", color: "var(--cor-texto)" }}
      />
      {valor ? (
        <button
          type="button"
          aria-label="Limpar a busca"
          title="Limpar a busca"
          onClick={() => {
            aoMudar("");
            campo.current?.focus();
          }}
          className="inline-flex size-(--altura-botao-linha) shrink-0 cursor-pointer items-center justify-center rounded-(--raio-pequeno) border-0 bg-transparent text-(--cor-texto-secundario) hover:bg-(--cor-superficie-rebaixada)"
        >
          <X aria-hidden size={16} />
        </button>
      ) : null}
    </div>
  );
}
