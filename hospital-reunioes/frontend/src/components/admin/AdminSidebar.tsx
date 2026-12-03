"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "@/components/ui/Logo";
import { useCurrentParticipante } from "@/hooks/useCurrentParticipante";
import { isSuperAdmin, type AuthUser } from "@/lib/auth";
import { BotaoRecolherMenu } from "@/components/layout/BotaoRecolherMenu";
import { ItemManual } from "@/components/layout/ItemManual";
import { useMenuRecolhido } from "@/hooks/useMenuRecolhido";
import { visualNovoLigado } from "@/lib/visual-novo";
import {
  Users,
  ArrowLeft,
  Building2,
  BadgeCheck,
  CalendarRange,
  Camera,
  ChartLine,
  ClipboardCheck,
  ExternalLink,
  NotebookPen,
  PenLine,
  Cpu,
  HeartPulse,
  LayoutDashboard,
  LucideIcon,
  MapPinned,
  Palette,
  Target,
} from "lucide-react";

// PROTÓTIPO (#2480): `externo` abre fora do app, numa aba nova (o atalho Blog).
type Item = { href: string; label: string; icon: LucideIcon; externo?: boolean };
type Section = {
  label: string;
  items: Item[];
  /** A seção só aparece com a chave do visual novo ligada (ADR 0118). */
  soComVisualNovo?: boolean;
};

const SECTIONS: Section[] = [
  {
    label: "Pessoas",
    items: [{ href: "/admin/usuarios", label: "Usuários", icon: Users }],
  },
  {
    label: "Taxonomia",
    items: [
      { href: "/admin/setores", label: "Setores", icon: Building2 },
      // Reuniões e responsáveis sem setor (issue #1861).
      { href: "/admin/acertos-de-setor", label: "Acertos de setor", icon: MapPinned },
      { href: "/admin/cargos", label: "Cargos", icon: BadgeCheck },
      {
        href: "/admin/tipos-reuniao",
        label: "Tipos de Reunião",
        icon: CalendarRange,
      },
    ],
  },
  {
    // A vitrine dos valores e dos componentes do design system do hospital,
    // antes de entrarem nas telas (issue #2384, ADR 0118). Só com a chave do
    // visual novo ligada: em produção ninguém vê antes da virada.
    label: "Design system",
    items: [{ href: "/admin/componentes", label: "Componentes", icon: Palette }],
    soComVisualNovo: true,
  },
  {
    label: "Atendimento",
    items: [
      {
        href: "/admin/dados-atendimento",
        label: "Dados do Atendimento",
        icon: HeartPulse,
      },
    ],
  },
  {
    // Os numeros do Site e do Instagram (ADR 0058). Cada tela no seu endereco:
    // a Visao Geral tem caminho proprio, e nao a raiz da secao, porque o item
    // ativo e decidido por prefixo e a raiz acenderia em todas as telas.
    label: "Central de Comando",
    items: [
      {
        href: "/admin/central-de-comando/visao-geral",
        label: "Visão Geral",
        icon: LayoutDashboard,
      },
      {
        href: "/admin/central-de-comando/objetivos",
        label: "Objetivos",
        icon: Target,
      },
      {
        href: "/admin/central-de-comando/dados-do-google",
        label: "Dados do Google",
        icon: ChartLine,
      },
      {
        href: "/admin/central-de-comando/instagram",
        label: "Instagram",
        icon: Camera,
      },
      // PROTÓTIPO (#2480, #2481): as telas da agência e o atalho para o Sanity.
      {
        href: "/admin/central-de-comando/fila-de-aprovacao",
        label: "Fila de aprovação",
        icon: ClipboardCheck,
      },
      {
        href: "/admin/central-de-comando/pauta-do-mes",
        label: "Pauta do mês",
        icon: NotebookPen,
      },
      {
        href: "https://site-do-hospital.com.br/studio",
        label: "Blog",
        icon: PenLine,
        externo: true,
      },
    ],
  },
  {
    label: "Tecnologia",
    items: [{ href: "/admin/tecnologia", label: "Tecnologia", icon: Cpu }],
  },
];

/**
 * As seções do menu do Admin que a pessoa vê: o corte de acesso do menu, que o
 * manual também lê (issue #1718, ADR 0094, decisão 2). O Admin inteiro é só do
 * Super admin (ADR 0101); o backend segue sendo o gate real, com 403.
 */
export function secoesDoMenuAdmin(participante: AuthUser | null): Section[] {
  if (!isSuperAdmin(participante)) return [];
  const ligado = visualNovoLigado();
  return SECTIONS.filter((secao) => ligado || !secao.soComVisualNovo);
}

interface AdminSidebarProps {
  variant?: "desktop" | "drawer";
  onNavigate?: () => void;
}

export function AdminSidebar({
  variant = "desktop",
  onNavigate,
}: AdminSidebarProps) {
  const pathname = usePathname();
  const { participante } = useCurrentParticipante();
  const sections = secoesDoMenuAdmin(participante);
  // A mesma preferência da barra do app (issue #1550); a gaveta do celular
  // ignora e segue sempre aberta.
  const [preferenciaRecolhido, alternarRecolhido] = useMenuRecolhido();
  const recolhido = variant === "desktop" && preferenciaRecolhido;

  const content = (
    <>
      {!recolhido && (
        <>
          <div className="px-4 py-3 border-b border-border flex justify-center">
            <Link
              href="/dashboard"
              onClick={onNavigate}
              className="block hover:opacity-80 transition-opacity"
            >
              <Logo layout="vertical" size="md" />
            </Link>
          </div>

          <div className="px-4 pt-4 pb-2">
            <span className="text-[11px] font-semibold text-text-secondary uppercase tracking-wider">
              Administração
            </span>
          </div>
        </>
      )}

      <nav
        className={`flex-1 space-y-3 overflow-y-auto ${recolhido ? "p-2" : "px-4 pb-4"}`}
      >
        {sections.map((section) => (
          <div key={section.label} className="space-y-1">
            {recolhido ? (
              <div className="mx-2 border-t border-border/50" />
            ) : (
              <div className="px-3 pt-2 pb-1 text-[10px] font-semibold text-text-secondary/70 uppercase tracking-wider">
                {section.label}
              </div>
            )}
            {section.items.map((item) => {
              const Icon = item.icon;
              const isActive = pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  target={item.externo ? "_blank" : undefined}
                  rel={item.externo ? "noreferrer" : undefined}
                  onClick={onNavigate}
                  title={recolhido ? item.label : undefined}
                  aria-current={isActive ? "page" : undefined}
                  className={`flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium transition-all duration-200 cursor-pointer ${
                    recolhido ? "justify-center" : ""
                  } ${
                    isActive
                      ? recolhido
                        ? "bg-primary/10 text-primary"
                        : "bg-primary/10 text-primary border-l-[3px] border-primary pl-2.5"
                      : "text-text-secondary hover:bg-primary/5 hover:text-text"
                  }`}
                >
                  <Icon
                    className="w-[18px] h-[18px] shrink-0"
                    strokeWidth={isActive ? 2 : 1.5}
                  />
                  <span className={recolhido ? "sr-only" : undefined}>
                    {item.label}
                  </span>
                  {item.externo && !recolhido && (
                    <ExternalLink className="w-3.5 h-3.5 ml-auto" strokeWidth={1.5} aria-label="abre fora do app" />
                  )}
                </Link>
              );
            })}
          </div>
        ))}

      </nav>

      <div
        data-rodape-do-menu
        className={`border-t border-border space-y-1 ${recolhido ? "p-2" : "p-4"}`}
      >
        <Link
          href="/dashboard"
          onClick={onNavigate}
          title={recolhido ? "Voltar ao app" : undefined}
          className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-text-secondary hover:bg-primary/5 hover:text-text transition-colors ${
            recolhido ? "justify-center" : ""
          }`}
        >
          <ArrowLeft className="w-4 h-4 shrink-0" strokeWidth={1.5} />
          <span className={recolhido ? "sr-only" : undefined}>
            Voltar ao app
          </span>
        </Link>
        <ItemManual recolhido={recolhido} onNavigate={onNavigate} />
        {variant === "desktop" && (
          <BotaoRecolherMenu
            recolhido={recolhido}
            onAlternar={alternarRecolhido}
          />
        )}
      </div>
    </>
  );

  if (variant === "desktop") {
    return (
      <aside
        className={`hidden md:flex ${recolhido ? "w-16" : "w-64"} min-h-screen bg-gradient-to-b from-surface to-bg border-r border-border flex-col`}
      >
        {content}
      </aside>
    );
  }

  return (
    <div className="flex flex-col h-full bg-gradient-to-b from-surface to-bg">
      {content}
    </div>
  );
}
