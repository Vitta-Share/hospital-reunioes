"use client";

// A folha lateral do design system (issue #2464, PRD #2342, `PLATAFORMA.md`
// 4.14): a `gaveta` do site do diretor. O detalhe abre ao lado da lista sem
// sair dela: topo com o que é e o título, corpo que rola e pé com as ações.
// É um diálogo modal: o foco entra no "Fechar", não sai da folha pelo Tab e
// volta a quem a abriu. Fecha pelo botão, pelo Esc e ao tocar fora.

import { useEffect, useId, useRef, type CSSProperties, type ReactNode } from "react";
import { X } from "lucide-react";

import { ANEL_NO_FOCO } from "./anelDeFoco";
import { ModalPortal } from "./ModalPortal";

interface FolhaLateralProps {
  aberta: boolean;
  aoFechar: () => void;
  /** O nome da folha: o título do item aberto. */
  titulo: string;
  /** O que fica acima do título: o selo ou o tipo do item. */
  sobre?: ReactNode;
  /** As ações, no pé, com "Cancelar" antes da ação. */
  pe?: ReactNode;
  children: ReactNode;
}

const FOCAVEIS =
  'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function FolhaLateral({ aberta, aoFechar, titulo, sobre, pe, children }: FolhaLateralProps) {
  if (!aberta) return null;
  return (
    <ModalPortal>
      <FolhaAberta aoFechar={aoFechar} titulo={titulo} sobre={sobre} pe={pe}>
        {children}
      </FolhaAberta>
    </ModalPortal>
  );
}

function FolhaAberta({ aoFechar, titulo, sobre, pe, children }: Omit<FolhaLateralProps, "aberta">) {
  const id = useId();
  const folha = useRef<HTMLElement>(null);
  const fechar = useRef<HTMLButtonElement>(null);

  // O foco entra no "Fechar" e, quando a folha sai, volta a quem a abriu.
  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null;
    fechar.current?.focus();
    return () => antes?.focus?.();
  }, []);

  // O teclado é ouvido no documento, como nos modais de hoje (`AdminModal`):
  // um clique no texto da folha manda o foco para o body, e o Esc e a trava
  // do Tab precisam seguir valendo. O Esc que alguém de dentro já tratou (um
  // menu aberto na folha marca com `preventDefault`) fecha só aquilo.
  useEffect(() => {
    function aoApertar(evento: KeyboardEvent) {
      if (evento.defaultPrevented) return;
      if (evento.key === "Escape") {
        evento.preventDefault();
        aoFechar();
        return;
      }
      if (evento.key !== "Tab" || !folha.current) return;
      const focaveis = Array.from(folha.current.querySelectorAll<HTMLElement>(FOCAVEIS));
      if (focaveis.length === 0) return;
      const primeiro = focaveis[0];
      const ultimo = focaveis[focaveis.length - 1];
      const ativo = document.activeElement;
      if (!folha.current.contains(ativo)) {
        evento.preventDefault();
        (evento.shiftKey ? ultimo : primeiro).focus();
      } else if (evento.shiftKey && ativo === primeiro) {
        evento.preventDefault();
        ultimo.focus();
      } else if (!evento.shiftKey && ativo === ultimo) {
        evento.preventDefault();
        primeiro.focus();
      }
    }
    document.addEventListener("keydown", aoApertar);
    return () => document.removeEventListener("keydown", aoApertar);
  }, [aoFechar]);

  return (
    <div data-folha-lateral="" style={{ position: "fixed", inset: 0, zIndex: 100 }}>
      <div data-fundo-da-folha="" aria-hidden onClick={aoFechar} style={FUNDO} />
      <aside
        ref={folha}
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        className="max-md:w-full"
        style={FOLHA}
      >
        <div style={TOPO}>
          <div style={{ minWidth: 0 }}>
            {sobre ? <div style={{ marginBottom: "var(--espaco-1)" }}>{sobre}</div> : null}
            <h2 id={id} style={TITULO}>
              {titulo}
            </h2>
          </div>
          <button
            ref={fechar}
            type="button"
            aria-label="Fechar"
            title="Fechar"
            onClick={aoFechar}
            className={
              "inline-flex size-(--altura-botao) max-md:size-(--altura-toque-min) shrink-0 cursor-pointer items-center justify-center " +
              "rounded-(--raio) border-0 bg-transparent text-(--cor-texto-secundario) hover:bg-(--cor-superficie-rebaixada) " +
              ANEL_NO_FOCO
            }
          >
            <X aria-hidden size={20} />
          </button>
        </div>
        <div style={CORPO}>{children}</div>
        {pe ? <div style={PE}>{pe}</div> : null}
      </aside>
    </div>
  );
}

const FUNDO: CSSProperties = {
  position: "absolute",
  inset: 0,
  background: "color-mix(in srgb, var(--cor-superficie-invertida) 45%, transparent)",
};

const FOLHA: CSSProperties = {
  position: "absolute",
  top: 0,
  right: 0,
  bottom: 0,
  width: "min(560px, 100%)",
  display: "flex",
  flexDirection: "column",
  overflow: "auto",
  background: "var(--cor-superficie)",
  color: "var(--cor-texto)",
  boxShadow: "var(--sombra-elevada)",
  fontFamily: "var(--fonte)",
};

const TOPO: CSSProperties = {
  position: "sticky",
  top: 0,
  zIndex: 1,
  display: "flex",
  alignItems: "flex-start",
  justifyContent: "space-between",
  gap: "var(--espaco-3)",
  padding: "var(--espaco-5) var(--espaco-6) var(--espaco-4)",
  background: "var(--cor-superficie)",
  borderBottom: "var(--espessura-borda) solid var(--cor-borda)",
};

/** O título é o do item, conteúdo digitado: fica em maiúsculas e minúsculas (`PLATAFORMA.md` 4.16). */
const TITULO: CSSProperties = {
  margin: 0,
  font: "var(--texto-titulo-secao)",
  textTransform: "none",
  letterSpacing: 0,
  color: "var(--cor-texto-titulo)",
};

const CORPO: CSSProperties = {
  flex: 1,
  display: "flex",
  flexDirection: "column",
  gap: "var(--espaco-4)",
  padding: "var(--espaco-5) var(--espaco-6)",
};

const PE: CSSProperties = {
  position: "sticky",
  bottom: 0,
  display: "flex",
  flexWrap: "wrap",
  justifyContent: "flex-end",
  gap: "var(--espaco-2)",
  padding: "var(--espaco-4) var(--espaco-6)",
  background: "var(--cor-superficie)",
  borderTop: "var(--espessura-borda) solid var(--cor-borda)",
};
