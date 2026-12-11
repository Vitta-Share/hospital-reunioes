"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Home,
  FileText,
  Clock,
  User,
  ShieldCheck,
  Megaphone,
  Menu,
  CalendarPlus,
  CalendarDays,
  BookOpenCheck,
  Library,
  ReceiptText,
  Users,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import {
  useCurrentParticipante,
  type CurrentParticipante,
} from "@/hooks/useCurrentParticipante";
import { useVisualNovo } from "@/hooks/useVisualNovo";
import {
  isSecretaria,
  isSuperAdmin,
  papelNaOuvidoria,
  temAcessoContasMedicas,
  temAcessoReunioes,
  temPapelNaOuvidoria,
  temPerfilPop,
} from "@/lib/auth";
import { DistintivoDeNovidades } from "@/components/layout/DistintivoDeNovidades";
import type { ContagemDeNovidades } from "@/lib/ouvidoria/novidades";
import { rotaSobOLink } from "@/lib/rota-sob-o-link";

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  match: (pathname: string) => boolean;
}

// O Início é o primeiro item, como no menu lateral (issue #1935, ADR 0104).
const baseItems: NavItem[] = [
  {
    href: "/inicio",
    label: "Início",
    icon: Home,
    match: (p) => p === "/inicio",
  },
  {
    href: "/reunioes/calendario",
    label: "Reuniões",
    icon: FileText,
    match: (p) => p.startsWith("/reunioes"),
  },
  {
    href: "/pendencias",
    label: "Pendências",
    icon: Clock,
    match: (p) => p.startsWith("/pendencias"),
  },
  {
    href: "/perfil",
    label: "Perfil",
    icon: User,
    match: (p) => p.startsWith("/perfil"),
  },
];

const adminItem: NavItem = {
  href: "/admin",
  label: "Admin",
  icon: ShieldCheck,
  match: (p) => p.startsWith("/admin"),
};

const ouvidoriaItem: NavItem = {
  href: "/ouvidoria",
  label: "Ouvidoria",
  icon: Megaphone,
  match: (p) => p.startsWith("/ouvidoria"),
};

interface BottomNavProps {
  /** O contador de novidades da Ouvidoria (issue #487). Chega pronto de quem
   * monta a casca: a barra e o menu lateral mostram o MESMO número, e cada um
   * buscando por conta seriam duas idas ao servidor pela mesma resposta. */
  novidadesOuvidoria?: ContagemDeNovidades;
  /** Abre o menu completo (a gaveta do celular). É o item "Menu" da barra
   * do visual novo (issue #2403); a barra de hoje não tem o item. */
  onAbrirMenu?: () => void;
}

export function BottomNav({
  novidadesOuvidoria = { estado: "sem_contagem" },
  onAbrirMenu,
}: BottomNavProps) {
  const visualNovo = useVisualNovo();
  const pathname = usePathname();
  const { participante } = useCurrentParticipante();

  if (visualNovo) {
    return (
      <BarraDoVisualNovo
        destinos={destinosDaBarra(participante)}
        pathname={pathname}
        novidadesOuvidoria={novidadesOuvidoria}
        onAbrirMenu={onAbrirMenu}
      />
    );
  }

  // O Admin é só do Super admin (ADR 0101).
  const showAdmin = isSuperAdmin(participante);
  // Quem é da Ouvidoria alcança a fila pelo celular (issue #478, PRD #468), e
  // o responsável do setor também (issue #1884, ADR 0099): a fila dele não tem
  // outro atalho aqui embaixo. A Secretária e o Super admin seguem com o Admin
  // na vaga, como antes, e chegam à Ouvidoria pelo menu lateral.
  const papel = papelNaOuvidoria(participante);
  const showOuvidoria = papel === "perfil_ouvidoria" || papel === "responsavel";

  // Sobra uma vaga depois dos quatro itens fixos, e o Admin e a Ouvidoria
  // disputam essa vaga. Quem leva é a Ouvidoria: o Admin continua no menu
  // lateral (a gaveta do celular), e a fila da Ouvidoria não tem outro
  // atalho aqui embaixo.
  const items = showOuvidoria
    ? [...baseItems, ouvidoriaItem]
    : showAdmin
    ? [...baseItems, adminItem]
    : baseItems;

  return (
    <nav
      aria-label="Navegação principal"
      className="md:hidden fixed bottom-0 inset-x-0 z-[150] bg-surface/95 backdrop-blur-md border-t border-border"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <ul className="flex items-stretch justify-around h-16">
        {items.map((item) => {
          const isActive = item.match(pathname);
          const Icon = item.icon;
          return (
            <li key={item.href} className="flex-1">
              <Link
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={`relative flex flex-col items-center justify-center gap-0.5 h-full transition-colors duration-150 ${
                  isActive
                    ? "text-primary"
                    : "text-text-secondary active:text-primary"
                }`}
              >
                <Icon
                  className="w-6 h-6"
                  strokeWidth={isActive ? 2.25 : 1.75}
                />
                <span className="text-[10px] font-medium leading-none">
                  {item.label}
                </span>
                {item.href === ouvidoriaItem.href && (
                  <DistintivoDeNovidades
                    contagem={novidadesOuvidoria}
                    className="absolute top-1.5 left-1/2 ml-2"
                  />
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Um destino da barra do visual novo. `raiz` é o trecho da rota que acende o
 * item quando ele é diferente do próprio link (Reuniões leva ao calendário e
 * acende em toda a área de reuniões). */
interface Destino {
  href: string;
  label: string;
  icon: LucideIcon;
  raiz?: string;
}

/** Quantos destinos a barra do visual novo tem, além do Menu (PLATAFORMA.md
 * 3.3): sempre quatro, em todo perfil. */
export const DESTINOS_NA_BARRA = 4;

const inicio: Destino = { href: "/inicio", label: "Início", icon: Home };
// A lista de Reuniões (issue #2462): enquanto ela não existe, `/reunioes`
// leva ao calendário. O Calendário, mais específico, acende no calendário.
const reunioes: Destino = { href: "/reunioes", label: "Reuniões", icon: Users };
const pendencias: Destino = { href: "/pendencias", label: "Pendências", icon: Clock };
const ouvidoria: Destino = { href: "/ouvidoria", label: "Ouvidoria", icon: Megaphone };
const inicioDaSecretaria: Destino = { href: "/secretaria", label: "Início", icon: Home };
const novaReuniao: Destino = {
  href: "/secretaria/nova",
  label: "Nova reunião",
  icon: CalendarPlus,
};
const calendario: Destino = {
  href: "/reunioes/calendario",
  label: "Calendário",
  icon: CalendarDays,
};
const pops: Destino = { href: "/pops", label: "POPs", icon: BookOpenCheck };
const contasMedicas: Destino = { href: "/contas-medicas", label: "Contas", icon: ReceiptText };
// A Biblioteca dos POPs publicados (issue #87) completa a barra de quem só tem
// POPs. O botão do NSP não entra aqui: mora só no menu (Ajuste do plano #2045).
const biblioteca: Destino = {
  href: "/pops/biblioteca",
  label: "Biblioteca",
  icon: Library,
};

/**
 * Os quatro destinos da barra do visual novo, pelo cargo (issue #2403,
 * PLATAFORMA.md 3.3: "os 4 mais usados pelo cargo"). Cada perfil tem a sua
 * lista em ordem de uso; a barra fica com os quatro primeiros e o resto mora
 * no Menu. Quem tem Reuniões tem Início, Pendências, Calendário e Reuniões,
 * como nas capturas da referência (issue #2462). O Perfil deixou de ser
 * destino: a pessoa está no cartão do pé do menu.
 */
export function destinosDaBarra(
  participante: CurrentParticipante | null
): Destino[] {
  const papel = papelNaOuvidoria(participante);
  // A mesma regra da barra de hoje: a fila da Ouvidoria tem atalho aqui
  // embaixo para o Perfil da Ouvidoria e para o responsável do setor.
  const filaDaOuvidoria =
    papel === "perfil_ouvidoria" || papel === "responsavel" ? [ouvidoria] : [];

  // Os mesmos eixos do menu lateral (ADR 0007): quem só tem POPs não tem
  // Reuniões nem Pendências; a Secretária tem a tela dela como Início.
  const soPops =
    temPerfilPop(participante) &&
    participante != null &&
    !temAcessoReunioes(participante);

  // A Secretária chega à Ouvidoria pelo índice geral; a Faturista, às contas.
  const daOuvidoria = temPapelNaOuvidoria(participante) ? [ouvidoria] : [];
  const contas = temAcessoContasMedicas(participante) ? [contasMedicas] : [];

  const candidatos: Destino[] = soPops
    ? [inicio, pops, ...filaDaOuvidoria, ...contas, biblioteca]
    : isSecretaria(participante)
    ? [inicioDaSecretaria, novaReuniao, calendario, ...daOuvidoria]
    : [inicio, pendencias, calendario, reunioes];
  return candidatos.slice(0, DESTINOS_NA_BARRA);
}

/**
 * A barra inferior do design system (PLATAFORMA.md 3.3): quatro destinos e o
 * Menu, ícone acima do rótulo em 12 px, ativo na cor de ação, só navegação,
 * de lado a lado e com a área segura do aparelho. Todo alvo tem pelo menos
 * 44 px de altura e de largura.
 */
function BarraDoVisualNovo({
  destinos,
  pathname,
  novidadesOuvidoria,
  onAbrirMenu,
}: {
  destinos: Destino[];
  pathname: string;
  novidadesOuvidoria: ContagemDeNovidades;
  onAbrirMenu?: () => void;
}) {
  const alvo =
    "relative flex flex-col items-center justify-center gap-0.5 h-full w-full min-h-11 min-w-11 text-xs leading-4 transition-colors duration-150";
  return (
    <nav
      aria-label="Navegação principal"
      className="md:hidden fixed bottom-0 inset-x-0 z-[150] bg-surface border-t border-border"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <ul className="grid grid-cols-5 h-14">
        {destinos.map((destino) => {
          const ativo = destinoAtivo(destino, destinos, pathname);
          const Icon = destino.icon;
          return (
            <li key={destino.href} className="flex">
              <Link
                href={destino.href}
                aria-current={ativo ? "page" : undefined}
                className={`${alvo} ${
                  ativo ? "text-primary-light" : "text-text-secondary"
                }`}
              >
                <Icon className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
                <span>{destino.label}</span>
                {destino.href === ouvidoria.href && (
                  <DistintivoDeNovidades
                    contagem={novidadesOuvidoria}
                    className="absolute top-1 left-1/2 ml-2"
                  />
                )}
              </Link>
            </li>
          );
        })}
        <li className="flex">
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={onAbrirMenu}
            className={`${alvo} text-text-secondary`}
          >
            <Menu className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
            <span>Menu</span>
          </button>
        </li>
      </ul>
    </nav>
  );
}

/** O destino acende pela regra do menu lateral (`rotaSobOLink`); se dois
 * casam, vale o mais específico, para só um item ficar ativo. */
function destinoAtivo(destino: Destino, todos: Destino[], pathname: string): boolean {
  const raiz = (d: Destino) => d.raiz ?? d.href;
  const casam = todos.filter((d) => rotaSobOLink(raiz(d), pathname));
  if (casam.length === 0) return false;
  const maisEspecifico = casam.reduce((a, b) => (raiz(b).length > raiz(a).length ? b : a));
  return maisEspecifico === destino;
}
