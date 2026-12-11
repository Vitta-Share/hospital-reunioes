"use client";

import { useRouter } from "next/navigation";
import { LogOut, Settings, User } from "lucide-react";

import { Avatar } from "@/components/ui/Avatar";
import { CaixaDoMenu, CLASSE_DO_ITEM, TEXTO_DO_ITEM, useMenuSuspenso } from "@/components/ui/MenuSuspenso";
import { invalidateCurrentParticipante } from "@/hooks/useCurrentParticipante";
import { createClient } from "@/lib/supabase/client";

interface Props {
  nome: string;
  cargo?: string | null;
  /** Menu recolhido: só o avatar. */
  recolhido: boolean;
  onNavigate?: () => void;
}

/**
 * O cartão da pessoa no pé do menu (issue #2462, o `.quem` do site de
 * referência): avatar, nome e cargo. Abre o menu que era do
 * `UserProfileDropdown` do topo (Meu perfil, Configurações, Sair), para o
 * Sair não sumir junto com o topo de hoje. A caixa abre para cima: o cartão
 * mora no fim da tela.
 */
export function CartaoDaPessoa({ nome, cargo, recolhido, onNavigate }: Props) {
  const menu = useMenuSuspenso();
  const router = useRouter();

  const ir = (destino: string) => {
    menu.fechar();
    onNavigate?.();
    router.push(destino);
  };

  const sair = async () => {
    menu.fechar();
    await createClient().auth.signOut();
    invalidateCurrentParticipante();
    router.refresh();
    router.push("/login");
  };

  return (
    <div ref={menu.raiz} data-cartao-da-pessoa="" data-abre-para-cima="" className="relative">
      <button
        ref={menu.botao}
        type="button"
        aria-haspopup="menu"
        aria-expanded={menu.aberto}
        aria-controls={menu.aberto ? menu.idDoMenu : undefined}
        aria-label={`${nome}: Meu perfil, Configurações e Sair`}
        title={recolhido ? nome : undefined}
        onClick={menu.alternar}
        className={`flex w-full cursor-pointer items-center gap-3 text-left ${recolhido ? "justify-center" : ""}`}
      >
        <Avatar nome={nome} tamanho="linha" />
        {!recolhido && (
          <span className="flex min-w-0 flex-col">
            <span data-nome-da-pessoa="" className="truncate normal-case">
              {nome}
            </span>
            {cargo && (
              <span data-cargo-da-pessoa="" className="truncate normal-case">
                {cargo}
              </span>
            )}
          </span>
        )}
      </button>
      {menu.aberto && (
        <CaixaDoMenu menu={menu} rotulo="Sua conta">
          <button type="button" role="menuitem" className={CLASSE_DO_ITEM} style={TEXTO_DO_ITEM} onClick={() => ir("/perfil")}>
            <User className="w-4 h-4" aria-hidden="true" />
            Meu perfil
          </button>
          <button
            type="button"
            role="menuitem"
            className={CLASSE_DO_ITEM}
            style={TEXTO_DO_ITEM}
            onClick={() => ir("/configuracoes")}
          >
            <Settings className="w-4 h-4" aria-hidden="true" />
            Configurações
          </button>
          <div
            role="separator"
            style={{ height: "var(--espessura-borda)", margin: "var(--espaco-1) 0", background: "var(--cor-borda)" }}
          />
          <button
            type="button"
            role="menuitem"
            className={CLASSE_DO_ITEM}
            style={{ ...TEXTO_DO_ITEM, color: "var(--cor-critico-texto)" }}
            onClick={sair}
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            Sair
          </button>
        </CaixaDoMenu>
      )}
    </div>
  );
}
