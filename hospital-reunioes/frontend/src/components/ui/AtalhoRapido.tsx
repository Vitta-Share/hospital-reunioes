import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";

import { ANEL_NO_FOCO } from "./anelDeFoco";

// O atalho rápido do design system (issue #2464, PRD #2342): o `tile` do
// site do diretor, nas "Ações rápidas" do Início e da Tecnologia. Um bloco
// com o ícone e o rótulo, clicável por inteiro e sem botão "Ver"
// (`PLATAFORMA.md` 4.7, cartão de navegação).

type AtalhoRapidoProps = {
  /** O destino ou a ação, em maiúsculas e minúsculas: "Agendar Reunião". */
  rotulo: string;
  /** Ícone de traço, decorativo: o nome vem do rótulo. */
  icone: ReactNode;
} & ({ href: string; aoClicar?: never } | { aoClicar: () => void; href?: never });

const CLASSE =
  "flex w-full min-w-0 cursor-pointer items-center gap-(--espaco-2) px-(--espaco-3) py-(--espaco-2) text-left no-underline " +
  "min-h-(--altura-toque-min) rounded-(--raio) border-0 bg-(--cor-superficie-rebaixada) hover:bg-(--cor-superficie-selecionada) " +
  "transition-colors duration-(--tempo-hover) motion-reduce:transition-none " +
  ANEL_NO_FOCO;

const TEXTO: CSSProperties = {
  font: "var(--texto-rotulo)",
  letterSpacing: "var(--entreletra-caixa-alta)",
  textTransform: "uppercase",
  color: "var(--cor-texto-titulo)",
};

export function AtalhoRapido(props: AtalhoRapidoProps) {
  const conteudo = (
    <>
      <span aria-hidden className="inline-flex shrink-0 text-(--cor-acao)">
        {props.icone}
      </span>
      <span style={{ minWidth: 0 }}>{props.rotulo}</span>
    </>
  );
  if (props.href !== undefined) {
    return (
      <Link href={props.href} data-atalho-rapido="" className={CLASSE} style={TEXTO}>
        {conteudo}
      </Link>
    );
  }
  return (
    <button type="button" data-atalho-rapido="" onClick={props.aoClicar} className={CLASSE} style={TEXTO}>
      {conteudo}
    </button>
  );
}
