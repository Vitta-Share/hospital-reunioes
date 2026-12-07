"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "@/components/ui/Logo";
import { ChevronDown, ChevronRight } from "lucide-react";
import { useCurrentParticipante } from "@/hooks/useCurrentParticipante";
import { isSecretaria } from "@/lib/auth";
import { DistintivoDeNovidades } from "@/components/layout/DistintivoDeNovidades";
import { BotaoRecolherMenu } from "@/components/layout/BotaoRecolherMenu";
import { ItemManual } from "@/components/layout/ItemManual";
import { MenuDoVisualNovo } from "@/components/layout/MenuDoVisualNovo";
import { useMenuRecolhido } from "@/hooks/useMenuRecolhido";
import { useVisualNovo } from "@/hooks/useVisualNovo";
import type { ContagemDeNovidades } from "@/lib/ouvidoria/novidades";
import type { ContadoresDoMenu } from "@/hooks/useContadoresDoMenu";
import { rotaSobOLink } from "@/lib/rota-sob-o-link";
import {
  GRUPO_DA_SEGURANCA_DO_PACIENTE,
  GRUPO_DO_NUCLEO,
  HREF_DA_OUVIDORIA,
  HREF_DA_SEGURANCA_DO_PACIENTE,
  HREF_DE_NOTIFICAR,
  folhas,
  itensDoMenu,
  type NavItem,
} from "@/components/layout/itensDoMenu";

// Quem já lia a lista do menu daqui (o manual, os testes) continua lendo.
export { ITENS_EM_BREVE_DO_NSP, folhaAtivaDoMenu, itensDoMenu, type NavItem } from "@/components/layout/itensDoMenu";

export interface SidebarProps {
  variant?: "desktop" | "drawer";
  onNavigate?: () => void;
  /** O contador de novidades da Ouvidoria (issue #487), o mesmo que a barra
   * inferior recebe. Vem pronto de quem monta a casca. */
  novidadesOuvidoria?: ContagemDeNovidades;
  /** Os contadores do menu do visual novo (issue #2462), buscados uma vez
   * pela casca. O menu de hoje não os mostra. */
  contadores?: ContadoresDoMenu | null;
  /** Abre o Assistente do app pelo rodapé da gaveta (issue #2462). */
  onAbrirAssistente?: () => void;
}

/**
 * O menu lateral. Com a chave do visual novo (ADR 0118, decisão 10) é o menu
 * em seções do design system (issue #2462, PLATAFORMA.md 3.2); sem ela, o
 * menu de hoje, sem nenhuma mudança.
 */
export function Sidebar(props: SidebarProps) {
  return useVisualNovo() ? <MenuDoVisualNovo {...props} /> : <MenuDeHoje {...props} />;
}

function MenuDeHoje({
  variant = "desktop",
  onNavigate,
  novidadesOuvidoria = { estado: "sem_contagem" },
}: SidebarProps) {
  const pathname = usePathname();
  const { participante } = useCurrentParticipante();
  // Só a barra do computador recolhe (issue #1550); a gaveta do celular
  // ignora a preferência e segue sempre aberta.
  const [preferenciaRecolhido, alternarRecolhido] = useMenuRecolhido();
  const isSec = isSecretaria(participante);
  const recolhido = variant === "desktop" && preferenciaRecolhido;
  const dentroDaSegurancaDoPaciente =
    pathname.startsWith(HREF_DA_SEGURANCA_DO_PACIENTE) || pathname.startsWith(HREF_DE_NOTIFICAR);
  const [expandedItems, setExpandedItems] = useState<Record<string, boolean>>({
    "/reunioes-metas": true,
    "/pendencias": pathname.startsWith("/pendencias"),
    [GRUPO_DA_SEGURANCA_DO_PACIENTE]: dentroDaSegurancaDoPaciente,
    [GRUPO_DO_NUCLEO]: dentroDaSegurancaDoPaciente,
  });
  // A explicação do item "Em breve" aberta no toque (o celular não tem hover).
  const [emBreveAberto, setEmBreveAberto] = useState<string | null>(null);
  const idDoMenu = useId();

  const toggleExpand = (href: string) => {
    setExpandedItems((prev) => ({ ...prev, [href]: !prev[href] }));
  };

  const navItems = itensDoMenu(participante);
  const ehAtiva = (item: NavItem, depth: number) => folhaAtiva(item, depth, pathname);

  // Renderiza um nó de navegação. `depth` controla o estilo do submenu:
  // 0 = topo, >= 1 = submenu aninhado (reaproveita a indentação e o border-left
  // do submenu de Pendências em todos os níveis).
  const renderItem = (item: NavItem, depth: number) => {
    const hasSubItems = Boolean(item.subItems && item.subItems.length > 0);
    const isExpanded = expandedItems[item.href];
    const Icon = item.icon;

    if (item.emBreve) {
      const aberto = emBreveAberto === item.href;
      const idDaExplicacao = `${idDoMenu}-${item.href}`;
      return (
        <div key={item.href} className="flex flex-col">
          <button
            type="button"
            aria-disabled="true"
            aria-expanded={aberto}
            aria-describedby={idDaExplicacao}
            onClick={() => setEmBreveAberto(aberto ? null : item.href)}
            className="flex items-center gap-3 w-full px-3 py-2 rounded-lg text-sm font-medium text-text-secondary/60 cursor-default text-left"
          >
            <Icon className="w-4 h-4 shrink-0" strokeWidth={1.5} />
            <span className="flex-1">{item.label}</span>
            <span className="etiqueta shrink-0 rounded-full bg-primary/10 text-primary px-2 py-0.5 text-[10px] font-semibold">
              Em breve
            </span>
          </button>
          <p id={idDaExplicacao} hidden={!aberto} className="px-3 pb-2 text-xs leading-relaxed text-text-secondary">
            {item.emBreve}
          </p>
        </div>
      );
    }

    if (hasSubItems) {
      // Um grupo está "ativo" quando a rota atual está sob algum dos seus
      // filhos navegáveis. O destaque forte (border-left) fica reservado ao
      // link folha de fato ativo; o grupo recebe só o realce suave.
      const isWithinGroup = subtreeMatchesPath(item, pathname);

      const buttonBase = depth === 0 ? "px-3 py-2.5 rounded-xl" : "px-3 py-2 rounded-lg";

      return (
        <div key={item.href} className="flex flex-col">
          <button
            onClick={() => toggleExpand(item.href)}
            title={item.nomeCompleto}
            aria-label={item.nomeCompleto}
            className={`flex items-center justify-between w-full ${buttonBase} text-sm font-medium transition-all duration-200 cursor-pointer ${
              isWithinGroup ? "bg-primary/5 text-primary" : "text-text-secondary hover:bg-primary/5 hover:text-text"
            }`}
          >
            <div className="flex items-center gap-3">
              <Icon className={depth === 0 ? "w-[18px] h-[18px]" : "w-4 h-4"} strokeWidth={isWithinGroup ? 2 : 1.5} />
              {item.label}
            </div>
            {isExpanded ? (
              <ChevronDown className="w-4 h-4 opacity-50" />
            ) : (
              <ChevronRight className="w-4 h-4 opacity-50" />
            )}
          </button>

          {isExpanded && (
            <div className="mt-1 ml-4 pl-3 border-l-2 border-border/50 space-y-1">
              {item.subItems!.map((sub) => renderItem(sub, depth + 1))}
            </div>
          )}
        </div>
      );
    }

    // Item folha (link navegável). No topo (depth 0) usa o estilo cheio; em
    // submenu usa o estilo compacto do antigo Lista/Kanban.
    const isLeafActive = ehAtiva(item, depth);

    if (depth === 0) {
      return (
        <div key={item.href} className="flex flex-col">
          <Link
            href={item.href}
            onClick={onNavigate}
            aria-current={isLeafActive ? "page" : undefined}
            className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 cursor-pointer ${
              isLeafActive
                ? "bg-primary/10 text-primary border-l-[3px] border-primary pl-2.5"
                : "text-text-secondary hover:bg-primary/5 hover:text-text"
            }`}
          >
            <Icon className="w-[18px] h-[18px]" strokeWidth={isLeafActive ? 2 : 1.5} />
            {item.label}
            {item.href === HREF_DA_OUVIDORIA && (
              <DistintivoDeNovidades contagem={novidadesOuvidoria} className="ml-auto" />
            )}
          </Link>
        </div>
      );
    }

    return (
      <Link
        key={item.href}
        href={item.href}
        onClick={onNavigate}
        aria-current={isLeafActive ? "page" : undefined}
        className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-all duration-200 cursor-pointer ${
          isLeafActive ? "bg-primary/10 text-primary" : "text-text-secondary hover:bg-primary/5 hover:text-text"
        }`}
      >
        <Icon className="w-4 h-4" strokeWidth={isLeafActive ? 2 : 1.5} />
        {item.label}
      </Link>
    );
  };

  // Recolhida, a barra mostra só o ícone de cada link folha, sem os grupos:
  // um grupo não navega e o submenu indentado não cabe na largura dos ícones.
  // O nome vai no `title` (o hover) e no texto só para leitor de tela.
  const renderIcone = ({ item, depth }: { item: NavItem; depth: number }) => {
    const ativo = ehAtiva(item, depth);
    const Icon = item.icon;
    return (
      <Link
        key={item.href}
        href={item.href}
        title={item.label}
        aria-current={ativo ? "page" : undefined}
        className={`relative flex items-center justify-center px-3 py-2.5 rounded-xl transition-all duration-200 cursor-pointer ${
          ativo ? "bg-primary/10 text-primary" : "text-text-secondary hover:bg-primary/5 hover:text-text"
        }`}
      >
        <Icon className="w-[18px] h-[18px]" strokeWidth={ativo ? 2 : 1.5} />
        <span className="sr-only">{item.label}</span>
        {item.href === HREF_DA_OUVIDORIA && (
          <DistintivoDeNovidades contagem={novidadesOuvidoria} className="absolute -top-1 -right-1" />
        )}
      </Link>
    );
  };

  const content = (
    <>
      {!recolhido && (
        <div className="px-4 py-3 border-b border-border flex justify-center">
          <Link
            href={isSec ? "/secretaria" : "/inicio"}
            onClick={onNavigate}
            className="block hover:opacity-80 transition-opacity"
          >
            <Logo layout="vertical" size="md" variant="default" />
          </Link>
        </div>
      )}

      <nav className={`flex-1 space-y-1 overflow-y-auto ${recolhido ? "p-2" : "p-4"}`}>
        {recolhido
          ? navItems.flatMap((item) => folhas(item, 0)).map(renderIcone)
          : navItems.map((item) => renderItem(item, 0))}
      </nav>
    </>
  );

  if (variant === "desktop") {
    return (
      <aside
        className={`hidden md:flex ${recolhido ? "w-16" : "w-64"} min-h-screen bg-gradient-to-b from-surface to-bg border-r border-border flex-col`}
      >
        {content}
        <div data-rodape-do-menu className={`border-t border-border space-y-1 ${recolhido ? "p-2" : "p-4"}`}>
          <ItemManual recolhido={recolhido} />
          <BotaoRecolherMenu recolhido={recolhido} onAlternar={alternarRecolhido} />
        </div>
      </aside>
    );
  }

  return (
    <div className="flex flex-col h-full bg-gradient-to-b from-surface to-bg">
      {content}
      <div data-rodape-do-menu className="border-t border-border p-4">
        <ItemManual recolhido={false} onNavigate={onNavigate} />
      </div>
    </div>
  );
}

// O critério de "ativo" de um link folha: match exato para Dashboard e para
// os itens de submenu, prefixo para os demais do topo.
function folhaAtiva(item: NavItem, depth: number, pathname: string): boolean {
  if (item.href === "/dashboard") return pathname === "/dashboard";
  return depth === 0 ? pathname.startsWith(item.href) : pathname === item.href;
}

// True se a rota atual cai sob algum link folha (recursivamente) da subárvore
// deste grupo. Usa o mesmo critério de "ativo" dos links folha: match exato
// para Dashboard, prefixo para os demais.
function subtreeMatchesPath(item: NavItem, pathname: string): boolean {
  if (!item.subItems || item.subItems.length === 0) {
    return rotaSobOLink(item.href, pathname);
  }
  return item.subItems.some((sub) => subtreeMatchesPath(sub, pathname));
}
