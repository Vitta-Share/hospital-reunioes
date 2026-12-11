"use client";

// O paginador do design system (issue #2405, PRD #2342, `PLATAFORMA.md`
// 4.16): o `.paginador` do site do diretor. À esquerda, "Mostrar [10] por
// página · N itens"; à direita, "Página X de Y" com os botões de voltar e de
// avançar. Controles de 32 px, como na linha; 44 px no celular, o alvo de
// toque. Em tela estreita os dois lados quebram em duas linhas. O "por
// página" é um menu de escolha única do kit (`MenuSuspenso`), não o <select>
// nativo (ADR 0012).

import type { CSSProperties } from "react";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";

import { ANEL_NO_FOCO } from "./anelDeFoco";
import { CaixaDoMenu, CLASSE_DO_ITEM, TEXTO_DO_ITEM, useMenuSuspenso } from "./MenuSuspenso";

/** As opções de "por página" da referência. */
export const OPCOES_POR_PAGINA = [5, 10, 20, 50] as const;

interface PaginadorProps {
  /** Quantos itens a lista tem, em todas as páginas. */
  total: number;
  /** A página aberta, a partir de 1. */
  pagina: number;
  porPagina: number;
  aoMudarPagina: (pagina: number) => void;
  aoMudarPorPagina: (porPagina: number) => void;
  /** O nome do item no singular e no plural ("pendência", "pendências"). */
  nomeDoItem?: readonly [singular: string, plural: string];
}

/** Quantas páginas a lista tem: ao menos uma, mesmo vazia. */
export function totalDePaginas(total: number, porPagina: number): number {
  return Math.max(1, Math.ceil(total / porPagina));
}

const TEXTO: CSSProperties = {
  font: "var(--texto-legenda)",
  color: "var(--cor-texto-secundario)",
  fontVariantNumeric: "tabular-nums",
};

const CONTROLE =
  "h-(--altura-botao-linha) max-md:h-(--altura-toque-min) rounded-(--raio) border-solid cursor-pointer " +
  "bg-(--cor-superficie) hover:bg-(--cor-superficie-rebaixada) transition-colors duration-(--tempo-hover) motion-reduce:transition-none " +
  ANEL_NO_FOCO;

const BORDA: CSSProperties = {
  borderWidth: "var(--espessura-borda)",
  borderColor: "var(--cor-borda-controle)",
  color: "var(--cor-texto-titulo)",
};

function BotaoDePagina({
  rotulo,
  desabilitado,
  aoClicar,
  direcao,
}: {
  rotulo: string;
  desabilitado: boolean;
  aoClicar: () => void;
  direcao: "anterior" | "proxima";
}) {
  const Icone = direcao === "anterior" ? ChevronLeft : ChevronRight;
  return (
    <button
      type="button"
      aria-label={rotulo}
      disabled={desabilitado}
      onClick={aoClicar}
      className={`${CONTROLE} inline-flex w-(--altura-botao-linha) max-md:w-(--altura-toque-min) shrink-0 items-center justify-center p-0 disabled:cursor-not-allowed disabled:hover:bg-(--cor-superficie)`}
      style={{ ...BORDA, color: desabilitado ? "var(--cor-texto-desabilitado)" : BORDA.color }}
    >
      <Icone aria-hidden size={16} strokeWidth={2.2} />
    </button>
  );
}

export function Paginador({
  total,
  pagina,
  porPagina,
  aoMudarPagina,
  aoMudarPorPagina,
  nomeDoItem = ["item", "itens"],
}: PaginadorProps) {
  const menu = useMenuSuspenso();
  const paginas = totalDePaginas(total, porPagina);
  return (
    <nav
      aria-label="Páginas"
      data-paginador=""
      className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3"
      style={TEXTO}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span aria-hidden>Mostrar</span>
        <div ref={menu.raiz} style={{ position: "relative", display: "inline-flex" }}>
          <button
            ref={menu.botao}
            type="button"
            aria-label={`Mostrar por página: ${porPagina}`}
            aria-haspopup="menu"
            aria-expanded={menu.aberto}
            aria-controls={menu.aberto ? menu.idDoMenu : undefined}
            onClick={menu.alternar}
            className={`${CONTROLE} inline-flex items-center gap-(--espaco-2) px-(--espaco-2)`}
            style={{ ...BORDA, font: "var(--texto-legenda)", fontVariantNumeric: "tabular-nums" }}
          >
            {porPagina}
            <ChevronDown aria-hidden size={14} strokeWidth={2.2} />
          </button>
          {menu.aberto ? (
            <CaixaDoMenu menu={menu} rotulo="Mostrar por página">
              {OPCOES_POR_PAGINA.map((opcao) => (
                <button
                  key={opcao}
                  type="button"
                  role="menuitemradio"
                  aria-checked={opcao === porPagina}
                  onClick={() => {
                    aoMudarPorPagina(opcao);
                    menu.fechar(true);
                  }}
                  className={CLASSE_DO_ITEM}
                  style={{ ...TEXTO_DO_ITEM, color: opcao === porPagina ? "var(--cor-acao)" : TEXTO_DO_ITEM.color }}
                >
                  {opcao}
                </button>
              ))}
            </CaixaDoMenu>
          ) : null}
        </div>
        <span aria-hidden>por página</span>
        <span>{`· ${total} ${total === 1 ? nomeDoItem[0] : nomeDoItem[1]}`}</span>
      </div>
      <div className="flex items-center gap-2">
        <span aria-live="polite">{`Página ${pagina} de ${paginas}`}</span>
        <BotaoDePagina
          rotulo="Página anterior"
          direcao="anterior"
          desabilitado={pagina <= 1}
          aoClicar={() => aoMudarPagina(pagina - 1)}
        />
        <BotaoDePagina
          rotulo="Próxima página"
          direcao="proxima"
          desabilitado={pagina >= paginas}
          aoClicar={() => aoMudarPagina(pagina + 1)}
        />
      </div>
    </nav>
  );
}
