"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { Menu, Search } from "lucide-react";
import { NotificacoesDropdown } from "./NotificacoesDropdown";
import { UserProfileDropdown } from "./UserProfileDropdown";
import { useCurrentParticipante } from "@/hooks/useCurrentParticipante";
import type { ContadoresDoMenu } from "@/hooks/useContadoresDoMenu";
import { useVisualNovo } from "@/hooks/useVisualNovo";
import { nomeDaTela, secoesDoMenu } from "./secoesDoMenu";

interface HeaderProps {
  nome: string;
  email?: string;
  onMenuClick?: () => void;
  /** Os contadores do menu (issue #2462): as atrasadas vão no título da aba. */
  contadores?: ContadoresDoMenu | null;
}

export function Header(props: HeaderProps) {
  return useVisualNovo() ? <TopoDoVisualNovo contadores={props.contadores} /> : <HeaderDeHoje {...props} />;
}

function HeaderDeHoje({ nome, email, onMenuClick }: HeaderProps) {
  return (
    <header className="relative z-[100] h-16 bg-slate-50 border-b border-slate-200 flex items-center justify-between px-3 md:px-6 gap-2">
      <div className="flex items-center gap-2 md:gap-3 flex-1 min-w-0">
        <button
          type="button"
          onClick={onMenuClick}
          aria-label="Abrir menu"
          className="md:hidden inline-flex items-center justify-center w-11 h-11 rounded-xl text-text-secondary hover:bg-primary/5 hover:text-text active:bg-primary/10 transition-colors"
        >
          <Menu className="w-6 h-6" strokeWidth={1.75} />
        </button>

        <div className="relative hidden md:block">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-secondary/40" />
          <input
            type="text"
            placeholder="Buscar..."
            className="pl-9 pr-4 py-2 rounded-xl bg-bg border border-border text-sm text-text placeholder:text-text-secondary/40 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all w-64"
          />
        </div>
      </div>

      <div className="flex items-center gap-3 md:gap-6 md:mr-6">
        <NotificacoesDropdown />

        <div className="hidden md:block w-px h-8 bg-border" />

        <UserProfileDropdown nome={nome} email={email} />
      </div>
    </header>
  );
}

const NOME_DO_APP = "Hospital Reuniões";

/** "Domingo, 29 de novembro de 2026", no fuso do hospital. */
export function dataPorExtenso(data: Date): string {
  const texto = new Intl.DateTimeFormat("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "America/Sao_Paulo",
  }).format(data);
  return texto.charAt(0).toLocaleUpperCase("pt-BR") + texto.slice(1);
}

/** O título da aba: o nome da tela, com as atrasadas na frente quando houver. */
export function tituloDaAba(nome: string, atrasadas: number): string {
  const base = nome ? `${nome} | ${NOME_DO_APP}` : NOME_DO_APP;
  return atrasadas > 0 ? `(${atrasadas}) ${base}` : base;
}

/**
 * A barra do topo do design system (issue #2462, PLATAFORMA.md 3.1, a `.topo`
 * do site de referência): à esquerda o nome da tela em caixa alta, à direita
 * o sino e a data por extenso. No celular, só o sino: o menu abre pelo item
 * "Menu" da barra de baixo, e a pessoa está no cartão do menu.
 */
function TopoDoVisualNovo({ contadores }: { contadores?: ContadoresDoMenu | null }) {
  const pathname = usePathname();
  const { participante } = useCurrentParticipante();
  const nome = nomeDaTela(secoesDoMenu(participante), pathname);
  const atrasadas = contadores?.pendencias_atrasadas ?? 0;

  useEffect(() => {
    document.title = tituloDaAba(nome, atrasadas);
  }, [nome, atrasadas]);

  return (
    <header data-topo="" className="relative z-[100] flex items-center justify-between gap-4">
      <span data-nome-da-tela="" className="hidden md:block min-w-0 truncate">
        {nome}
      </span>
      <div className="ml-auto flex shrink-0 items-center gap-4">
        <NotificacoesDropdown />
        <span data-data-de-hoje="" suppressHydrationWarning className="hidden md:inline whitespace-nowrap">
          {dataPorExtenso(new Date())}
        </span>
      </div>
    </header>
  );
}
