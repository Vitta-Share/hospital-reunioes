"use client";

// O menu que desce de um botão, comum ao filtro em pílula e ao "⋮ Mais
// opções" (issue #2464, PRD #2342). Os dois são o `.pop` do site do diretor:
// a caixa branca com sombra elevada e itens de 40 px. Fecha ao clicar fora e
// com Esc, que devolve o foco ao botão; as setas andam entre os itens.

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";

import { ANEL_NO_FOCO } from "./anelDeFoco";

const SELETOR_DOS_ITENS = '[role="menuitem"], [role="menuitemradio"], [role="menuitemcheckbox"]';

export interface MenuSuspenso {
  aberto: boolean;
  abrir: () => void;
  fechar: (devolverFoco?: boolean) => void;
  alternar: () => void;
  /** Envolve o botão e a caixa: clicar dentro dele não fecha o menu. */
  raiz: RefObject<HTMLDivElement | null>;
  botao: RefObject<HTMLButtonElement | null>;
  idDoMenu: string;
}

/** O estado do menu e os ouvidos dele: clique fora e Esc. */
export function useMenuSuspenso(): MenuSuspenso {
  const [aberto, setAberto] = useState(false);
  const raiz = useRef<HTMLDivElement>(null);
  const botao = useRef<HTMLButtonElement>(null);
  const idDoMenu = useId();

  const fechar = useCallback((devolverFoco = false) => {
    setAberto(false);
    if (devolverFoco) botao.current?.focus();
  }, []);

  useEffect(() => {
    if (!aberto) return;
    function aoApertarFora(evento: PointerEvent | MouseEvent) {
      if (raiz.current && !raiz.current.contains(evento.target as Node)) setAberto(false);
    }
    document.addEventListener("pointerdown", aoApertarFora);
    return () => document.removeEventListener("pointerdown", aoApertarFora);
  }, [aberto]);

  return {
    aberto,
    abrir: () => setAberto(true),
    fechar,
    alternar: () => setAberto((valor) => !valor),
    raiz,
    botao,
    idDoMenu,
  };
}

/** Para onde a seta leva, a partir do item em foco, dando a volta nas pontas. */
function proximo(tecla: string, atual: number, total: number): number | null {
  if (tecla === "ArrowDown") return (atual + 1) % total;
  if (tecla === "ArrowUp") return (atual - 1 + total) % total;
  if (tecla === "Home") return 0;
  if (tecla === "End") return total - 1;
  return null;
}

interface CaixaDoMenuProps {
  menu: MenuSuspenso;
  /** O nome do menu para o leitor de tela. */
  rotulo: string;
  /** De que lado do botão a caixa se alinha. */
  lado?: "esquerda" | "direita";
  children: ReactNode;
}

/**
 * A caixa do menu aberto. Ao abrir, o foco vai ao item marcado (ou ao
 * primeiro), como no padrão de menu do WAI-ARIA.
 */
export function CaixaDoMenu({ menu, rotulo, lado = "esquerda", children }: CaixaDoMenuProps) {
  const caixa = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const itens = caixa.current?.querySelectorAll<HTMLElement>(SELETOR_DOS_ITENS);
    if (!itens?.length) return;
    const marcado = Array.from(itens).find((item) => item.getAttribute("aria-checked") === "true");
    (marcado ?? itens[0]).focus();
  }, []);

  function aoApertar(evento: KeyboardEvent<HTMLDivElement>) {
    if (evento.key === "Escape" || evento.key === "Tab") {
      if (evento.key === "Escape") evento.preventDefault();
      menu.fechar(evento.key === "Escape");
      return;
    }
    const itens = Array.from(caixa.current?.querySelectorAll<HTMLElement>(SELETOR_DOS_ITENS) ?? []);
    const destino = proximo(evento.key, itens.indexOf(document.activeElement as HTMLElement), itens.length);
    if (destino === null || itens.length === 0) return;
    evento.preventDefault();
    itens[destino].focus();
  }

  return (
    <div
      ref={caixa}
      id={menu.idDoMenu}
      role="menu"
      aria-label={rotulo}
      onKeyDown={aoApertar}
      style={{ ...CAIXA, ...(lado === "direita" ? { right: 0 } : { left: 0 }) }}
    >
      {children}
    </div>
  );
}

const CAIXA: CSSProperties = {
  position: "absolute",
  top: "calc(100% + var(--espaco-1))",
  zIndex: 30,
  minWidth: "220px",
  maxWidth: "min(320px, calc(100vw - 32px))",
  padding: "var(--espaco-1)",
  display: "flex",
  flexDirection: "column",
  gap: "2px",
  background: "var(--cor-superficie)",
  border: "var(--espessura-borda) solid var(--cor-borda)",
  borderRadius: "var(--raio)",
  boxShadow: "var(--sombra-elevada)",
};

/** O item do menu: 40 px (44 no celular), rótulo 12/16 em caixa alta. */
export const CLASSE_DO_ITEM =
  "flex w-full cursor-pointer items-center gap-(--espaco-2) rounded-(--raio) border-0 bg-transparent px-(--espaco-3) text-left " +
  "min-h-(--altura-botao) max-md:min-h-(--altura-aba-celular) hover:bg-(--cor-superficie-rebaixada) focus-visible:bg-(--cor-superficie-rebaixada) " +
  "transition-colors duration-(--tempo-hover) motion-reduce:transition-none " +
  ANEL_NO_FOCO;

export const TEXTO_DO_ITEM: CSSProperties = {
  font: "var(--texto-rotulo)",
  letterSpacing: "var(--entreletra-caixa-alta)",
  textTransform: "uppercase",
  color: "var(--cor-texto)",
};
