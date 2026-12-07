import type { LucideIcon } from "lucide-react";
import { BookOpen, CalendarDays, CalendarPlus, ClipboardCheck, MessageSquare, TriangleAlert } from "lucide-react";

import { HREF_DA_OUVIDORIA, HREF_DE_NOTIFICAR } from "@/components/layout/itensDoMenu";
import { secoesDoMenu, telasDaBusca } from "@/components/layout/secoesDoMenu";
import type { CurrentParticipante } from "@/hooks/useCurrentParticipante";

/** Um bloco das Ações rápidas do Início. */
export interface AtalhoDoInicio {
  rotulo: string;
  href: string;
  icone: LucideIcon;
}

/** O Calendário abre o agendamento sozinho com este endereço (issue #2405). */
export const HREF_DE_AGENDAR = "/reunioes/calendario?agendar=1";

const CALENDARIO = "/reunioes/calendario";

/**
 * As Ações rápidas do Início no visual novo (issue #2405), na ordem da
 * referência. Aparece só o atalho para a tela que o menu da pessoa tem: a
 * mesma regra do menu (`secoesDoMenu`), sem regra própria. O Agendar Reunião
 * vai junto com o Calendário, onde o agendamento mora.
 */
export function atalhosDoInicio(participante: CurrentParticipante | null): AtalhoDoInicio[] {
  const enderecos = new Set(telasDaBusca(secoesDoMenu(participante)).map((item) => item.href));
  const todos: (AtalhoDoInicio & { tela: string })[] = [
    { rotulo: "Agendar Reunião", href: HREF_DE_AGENDAR, icone: CalendarPlus, tela: CALENDARIO },
    { rotulo: "Calendário", href: CALENDARIO, icone: CalendarDays, tela: CALENDARIO },
    { rotulo: "Pendências", href: "/pendencias", icone: ClipboardCheck, tela: "/pendencias" },
    { rotulo: "POPs", href: "/pops", icone: BookOpen, tela: "/pops" },
    { rotulo: "Notificar incidente", href: HREF_DE_NOTIFICAR, icone: TriangleAlert, tela: HREF_DE_NOTIFICAR },
    { rotulo: "Ouvidoria", href: HREF_DA_OUVIDORIA, icone: MessageSquare, tela: HREF_DA_OUVIDORIA },
  ];
  return todos.filter((atalho) => enderecos.has(atalho.tela)).map(({ rotulo, href, icone }) => ({ rotulo, href, icone }));
}

/** Se o menu da pessoa tem o Dashboard: o 4º cartão do Início leva até ele. */
export function temODashboard(participante: CurrentParticipante | null): boolean {
  return telasDaBusca(secoesDoMenu(participante)).some((item) => item.href === "/dashboard");
}
