"use client";

// O filtro em pílula do design system (issue #2464, PRD #2342,
// `PLATAFORMA.md` 4.13 e 4.16): "Rótulo: valor ▾", com 40 px e raio de 12
// px, como os controles da barra de ferramentas. Desenhado a partir do
// `N.filtro` do site do diretor: escolha única (fecha ao escolher) ou várias
// (fica aberto; "todos" tem texto próprio e limpa a escolha).

import type { CSSProperties } from "react";
import { Check, ChevronDown } from "lucide-react";

import { ANEL_NO_FOCO } from "./anelDeFoco";
import { CaixaDoMenu, CLASSE_DO_ITEM, TEXTO_DO_ITEM, useMenuSuspenso } from "./MenuSuspenso";

export interface OpcaoDoFiltro {
  valor: string;
  texto: string;
}

interface Comum {
  /** O que o filtro escolhe ("Estado", "Setor"). Aparece antes do valor, com dois-pontos. */
  rotulo: string;
  opcoes: readonly OpcaoDoFiltro[];
}

interface DeEscolhaUnica extends Comum {
  multiplo?: false;
  valor: string;
  aoEscolher: (valor: string) => void;
}

interface DeVariasEscolhas extends Comum {
  multiplo: true;
  /** As escolhas; vazia quer dizer todos. */
  valores: readonly string[];
  aoMudar: (valores: string[]) => void;
  /** O texto do "todos" ("Todos os setores", "Qualquer acesso"). */
  todos: string;
}

export type FiltroEmPilulaProps = DeEscolhaUnica | DeVariasEscolhas;

/** O texto do valor: o da escolha única, ou até dois nomes, ou quantos são. */
function textoDoValor(props: FiltroEmPilulaProps): string {
  if (!props.multiplo) {
    return props.opcoes.find((opcao) => opcao.valor === props.valor)?.texto ?? props.opcoes[0]?.texto ?? "";
  }
  const nomes = props.opcoes.filter((opcao) => props.valores.includes(opcao.valor)).map((opcao) => opcao.texto);
  if (nomes.length === 0) return props.todos;
  return nomes.length <= 2 ? nomes.join(", ") : `${nomes.length} selecionados`;
}

const CLASSE_DA_PILULA =
  "inline-flex max-w-full cursor-pointer items-center gap-(--espaco-2) whitespace-nowrap border-solid px-(--espaco-3) " +
  "h-(--altura-campo) max-md:h-(--altura-aba-celular) rounded-(--raio) " +
  "hover:bg-(--cor-superficie-rebaixada) transition-colors duration-(--tempo-hover) motion-reduce:transition-none " +
  ANEL_NO_FOCO;

/** A pílula com escolha feita fica marcada: contorno e fundo da ação suave. */
function estiloDaPilula(ativa: boolean): CSSProperties {
  return {
    font: "var(--texto-rotulo)",
    letterSpacing: "var(--entreletra-caixa-alta)",
    textTransform: "uppercase",
    borderWidth: "var(--espessura-borda)",
    borderColor: ativa ? "var(--cor-acao)" : "var(--cor-borda-controle)",
    background: ativa ? "var(--cor-acao-suave-hover)" : "var(--cor-superficie)",
    color: "var(--cor-texto-titulo)",
  };
}

/** A caixa de marcar do item: a escolha não depende só da cor. */
function Marca({ marcada, quadrada }: { marcada: boolean; quadrada: boolean }) {
  return (
    <span
      aria-hidden
      data-marca={marcada ? "marcada" : "vazia"}
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        flex: "none",
        width: "var(--espaco-4)",
        height: "var(--espaco-4)",
        borderRadius: "var(--raio-caixa-selecao)",
        border: quadrada ? "var(--espessura-borda) solid var(--cor-borda-controle)" : "0",
        background: quadrada && marcada ? "var(--cor-acao)" : "transparent",
        color: quadrada ? "var(--cor-texto-sobre-cor)" : "var(--cor-acao)",
      }}
    >
      {marcada ? <Check size={14} strokeWidth={2.6} /> : null}
    </span>
  );
}

export function FiltroEmPilula(props: FiltroEmPilulaProps) {
  const menu = useMenuSuspenso();
  const { rotulo, opcoes } = props;
  const texto = textoDoValor(props);
  const ativa = props.multiplo ? props.valores.length > 0 : false;

  function escolherUma(valor: string) {
    if (props.multiplo) return;
    props.aoEscolher(valor);
    menu.fechar(true);
  }

  function alternar(valor: string) {
    if (!props.multiplo) return;
    const atuais = props.valores;
    props.aoMudar(atuais.includes(valor) ? atuais.filter((v) => v !== valor) : [...atuais, valor]);
  }

  return (
    <div ref={menu.raiz} data-filtro-em-pilula="" style={{ position: "relative", display: "inline-flex", maxWidth: "100%" }}>
      <button
        ref={menu.botao}
        type="button"
        aria-haspopup="menu"
        aria-expanded={menu.aberto}
        aria-controls={menu.aberto ? menu.idDoMenu : undefined}
        data-ativa={ativa || undefined}
        onClick={menu.alternar}
        className={CLASSE_DA_PILULA}
        style={estiloDaPilula(ativa)}
      >
        <span style={{ color: "var(--cor-texto-secundario)" }}>{rotulo}:</span>{" "}
        <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{texto}</span>
        <ChevronDown aria-hidden size={14} strokeWidth={2.6} style={{ flex: "none" }} />
      </button>
      {menu.aberto ? (
        <CaixaDoMenu menu={menu} rotulo={rotulo}>
          {props.multiplo ? (
            <>
              <button
                type="button"
                role="menuitemcheckbox"
                aria-checked={props.valores.length === 0}
                onClick={() => props.aoMudar([])}
                className={CLASSE_DO_ITEM}
                style={TEXTO_DO_ITEM}
              >
                <Marca marcada={props.valores.length === 0} quadrada />
                {props.todos}
              </button>
              {opcoes.map((opcao) => {
                const marcada = props.valores.includes(opcao.valor);
                return (
                  <button
                    key={opcao.valor}
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={marcada}
                    onClick={() => alternar(opcao.valor)}
                    className={CLASSE_DO_ITEM}
                    style={TEXTO_DO_ITEM}
                  >
                    <Marca marcada={marcada} quadrada />
                    {opcao.texto}
                  </button>
                );
              })}
            </>
          ) : (
            opcoes.map((opcao) => {
              const marcada = opcao.valor === props.valor;
              return (
                <button
                  key={opcao.valor}
                  type="button"
                  role="menuitemradio"
                  aria-checked={marcada}
                  onClick={() => escolherUma(opcao.valor)}
                  className={CLASSE_DO_ITEM}
                  style={{ ...TEXTO_DO_ITEM, color: marcada ? "var(--cor-acao)" : TEXTO_DO_ITEM.color }}
                >
                  <Marca marcada={marcada} quadrada={false} />
                  {opcao.texto}
                </button>
              );
            })
          )}
        </CaixaDoMenu>
      ) : null}
    </div>
  );
}
