"use client";

// O "⋮ Mais opções" do design system (issue #2464, PRD #2342,
// `PLATAFORMA.md` 4.7): o botão de três pontos com as outras ações de uma
// linha, na `ListaDeLinhas` e na `Tabela`. É o `.mais` com o `.pop` do site
// do diretor. A ação destrutiva fica no fim, depois de um separador, em
// vermelho: chega por último e não se confunde com as outras.

import Link from "next/link";
import { EllipsisVertical } from "lucide-react";

import { ANEL_NO_FOCO } from "./anelDeFoco";
import { CaixaDoMenu, CLASSE_DO_ITEM, TEXTO_DO_ITEM, useMenuSuspenso } from "./MenuSuspenso";

export interface ItemDoMenu {
  /** Um verbo ou um destino: "Abrir", "Ver a Reunião de origem", "Excluir". */
  rotulo: string;
  /** Leva a outra tela: vira link, que abre em outra aba com Ctrl ou Cmd. */
  href?: string;
  aoEscolher?: () => void;
  destrutivo?: boolean;
}

/** `linha`: 32 px, dentro da linha ou da tabela; `celular`: 44 px, o alvo de toque do cartão. */
export type TamanhoDoMenu = "linha" | "celular";

interface MenuDeMaisOpcoesProps {
  /** O nome do botão para o leitor de tela: "Mais opções: <título da linha>". */
  rotulo: string;
  itens: readonly ItemDoMenu[];
  tamanho?: TamanhoDoMenu;
}

function Item({ item, aoSair }: { item: ItemDoMenu; aoSair: () => void }) {
  const estilo = { ...TEXTO_DO_ITEM, color: item.destrutivo ? "var(--cor-critico-texto)" : TEXTO_DO_ITEM.color };
  const marca = { "data-destrutivo": item.destrutivo ? "" : undefined };
  if (item.href) {
    return (
      <Link role="menuitem" href={item.href} onClick={aoSair} className={CLASSE_DO_ITEM} style={estilo} {...marca}>
        {item.rotulo}
      </Link>
    );
  }
  return (
    <button
      type="button"
      role="menuitem"
      onClick={() => {
        aoSair();
        item.aoEscolher?.();
      }}
      className={CLASSE_DO_ITEM}
      style={estilo}
      {...marca}
    >
      {item.rotulo}
    </button>
  );
}

export function MenuDeMaisOpcoes({ rotulo, itens, tamanho = "linha" }: MenuDeMaisOpcoesProps) {
  const menu = useMenuSuspenso();
  const comuns = itens.filter((item) => !item.destrutivo);
  const destrutivos = itens.filter((item) => item.destrutivo);
  const medida = tamanho === "celular" ? "var(--altura-toque-min)" : "var(--altura-botao-linha)";
  const sair = () => menu.fechar(true);

  return (
    <div ref={menu.raiz} data-menu-de-mais-opcoes="" style={{ position: "relative", display: "inline-flex", flex: "none" }}>
      <button
        ref={menu.botao}
        type="button"
        aria-label={rotulo}
        title="Mais opções"
        aria-haspopup="menu"
        aria-expanded={menu.aberto}
        aria-controls={menu.aberto ? menu.idDoMenu : undefined}
        onClick={menu.alternar}
        className={
          "inline-flex shrink-0 cursor-pointer items-center justify-center rounded-(--raio) border-0 bg-transparent " +
          "text-(--cor-texto-secundario) hover:bg-(--cor-superficie-rebaixada) aria-expanded:bg-(--cor-superficie-rebaixada) " +
          ANEL_NO_FOCO
        }
        style={{ width: medida, height: medida }}
      >
        <EllipsisVertical aria-hidden size={20} />
      </button>
      {menu.aberto ? (
        <CaixaDoMenu menu={menu} rotulo={rotulo} lado="direita">
          {comuns.map((item) => (
            <Item key={item.rotulo} item={item} aoSair={sair} />
          ))}
          {destrutivos.length > 0 && comuns.length > 0 ? (
            <div
              role="separator"
              style={{ height: "var(--espessura-borda)", margin: "var(--espaco-1) 0", background: "var(--cor-borda)" }}
            />
          ) : null}
          {destrutivos.map((item) => (
            <Item key={item.rotulo} item={item} aoSair={sair} />
          ))}
        </CaixaDoMenu>
      ) : null}
    </div>
  );
}
