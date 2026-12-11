import {
  LayoutDashboard,
  Clock,
  ListTodo,
  KanbanSquare,
  CalendarDays,
  Megaphone,
  ShieldCheck,
  BookOpenCheck,
  Target,
  ReceiptText,
  Handshake,
  Users,
  FileText,
  GraduationCap,
  CalendarClock,
  ClipboardCheck,
  ShieldAlert,
  Landmark,
  Siren,
  Inbox,
  Repeat,
  Scale,
  Settings,
  Home,
  CalendarPlus,
  ScrollText,
  Network,
  type LucideIcon,
} from "lucide-react";
import type { CurrentParticipante } from "@/hooks/useCurrentParticipante";
import {
  isSecretaria,
  isSuperAdmin,
  temAcessoContasMedicas,
  temPapelNaOuvidoria,
  temAcessoReunioes,
  temAcessoSegurancaDoPaciente,
  temPerfilPop,
} from "@/lib/auth";

/*
 * Os itens do menu lateral e a regra do item ativo (issues #1718 e #2401). Moram
 * fora do Sidebar para o menu do visual novo (issue #2462) e o manual lerem a
 * mesma lista sem importar o componente.
 */

export const HREF_DA_OUVIDORIA = "/ouvidoria";

export type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  // Quando presente, o item vira um grupo colapsável (não navega: o href só
  // identifica o estado de expansão). Suporta aninhamento recursivo: hoje o
  // grupo "Reuniões e metas" contém Pendências, que por sua vez tem o seu
  // próprio submenu Lista/Kanban (dois níveis).
  subItems?: NavItem[];
  // Item previsto para depois, que já aparece no menu desabilitado, com o selo
  // "Em breve" e esta explicação (Segurança do Paciente, seção 14 da
  // especificação). Não navega: o href só identifica o item.
  emBreve?: string;
  // Nome por extenso de um rótulo em sigla: vai no `title` (o hover) e no
  // nome acessível do item (o NSP, issue #1918).
  nomeCompleto?: string;
  // O trecho de endereço que também marca este link no menu do design system
  // (issue #2401): o módulo cujas telas não têm item próprio no menu. Mais
  // de um no menu em seções (issue #2462): o Núcleo e os Cadastros juntam
  // telas que antes tinham item cada uma.
  ativoTambemEm?: string | readonly string[];
  // O contador ao lado do item no menu em seções (issue #2462).
  contador?: "pendencias" | "rotinas" | "pops" | "ouvidoria" | "nsp";
};

export const HREF_DA_SEGURANCA_DO_PACIENTE = "/seguranca-do-paciente";
export const GRUPO_DA_SEGURANCA_DO_PACIENTE = "grupo:seguranca-do-paciente";
export const GRUPO_DO_NUCLEO = "grupo:seguranca-do-paciente/nucleo";
// No menu o grupo se chama NSP, a sigla, a pedido do diretor (issue #1918).
export const NOME_DO_NSP = "Núcleo de Segurança do Paciente";
// O botão "Notificar incidente" (issue #1987): fora de /seguranca-do-paciente
// porque todo usuário logado o abre, mesmo sem acesso ao resto do módulo.
export const HREF_DE_NOTIFICAR = "/notificar/modulo";
// A Minha equipe (issue #2610): a tela do Líder de Setor liberado.
export const HREF_DA_MINHA_EQUIPE = "/minha-equipe";

/**
 * O que a Diretoria quer que já apareça no menu, desabilitado (seção 14 da
 * especificação do Núcleo de Segurança do Paciente). Os textos são os dela.
 */
export const ITENS_EM_BREVE_DO_NSP: readonly NavItem[] = [
  {
    href: `${HREF_DA_SEGURANCA_DO_PACIENTE}/auditorias-de-adesao`,
    label: "Auditorias de adesão",
    icon: ClipboardCheck,
    emBreve:
      "Em breve: auditorias rápidas pelo celular. Um membro da equipe observa uma amostra de pacientes ou de procedimentos (pulseira de identificação, lista de verificação cirúrgica, higiene das mãos, risco de queda) e marca o que encontrou. Os resultados alimentam os indicadores dos protocolos sem digitação.",
  },
  {
    href: `${HREF_DA_SEGURANCA_DO_PACIENTE}/gestao-de-riscos`,
    label: "Gestão de riscos",
    icon: ShieldAlert,
    emBreve:
      "Em breve: mapa de riscos por setor e análise preventiva de processos críticos, antes que o incidente aconteça.",
  },
  {
    href: `${HREF_DA_SEGURANCA_DO_PACIENTE}/comissoes`,
    label: "Comissões",
    icon: Landmark,
    emBreve:
      "Em breve: as demais comissões do hospital (prontuário, óbito, ética) com a mesma estrutura de membros, documentos, reuniões e atas.",
  },
];

/**
 * Os itens do menu de cada pessoa: o corte de acesso que o menu faz. O manual
 * (issue #1718, ADR 0094, decisão 2) mostra a página de um módulo só a quem
 * tem o módulo aqui, e por isso lê esta mesma lista em vez de refazer a conta.
 */
export function itensDoMenu(participante: CurrentParticipante | null): NavItem[] {
  // O Admin é só do Super admin (ADR 0101): Dados do Atendimento era o único
  // módulo de lá aberto à secretária e ao facilitador, e fechou.
  const showAdmin = isSuperAdmin(participante);
  const isSec = isSecretaria(participante);
  // Contextos ortogonais (ADR 0007): quem só tem perfil POP não vê
  // Reuniões/Pendências; quem não tem perfil POP não vê /pops.
  const showPops = temPerfilPop(participante);
  const popsOnly = showPops && participante != null && !temAcessoReunioes(participante);

  const popsItem: NavItem = { href: "/pops", label: "POPs", icon: BookOpenCheck };
  // A Ouvidoria só para quem tem papel nela (issue #1884, ADR 0099): o
  // Perfil da Ouvidoria, a Secretária, o Super admin e o responsável do setor.
  const ouvidoriaItens: NavItem[] = temPapelNaOuvidoria(participante)
    ? [{ href: HREF_DA_OUVIDORIA, label: "Ouvidoria", icon: Megaphone }]
    : [];
  // Contas médicas (ADR 0070): eixo próprio, entra em toda montagem do menu
  // para quem tem perfil no módulo ou é super admin.
  const contasMedicasItens: NavItem[] = temAcessoContasMedicas(participante)
    ? [{ href: "/contas-medicas", label: "Contas médicas", icon: ReceiptText }]
    : [];
  // Segurança do Paciente (ADR 0095): o grupo aparece para todo usuário logado,
  // com o botão "Notificar incidente" (issue #1987, Ajuste do plano #2045).
  // O resto do módulo, quem entra o servidor diz; o super admin sem Acesso
  // pleno fica só com o botão. As telas da Fase 1 e os três itens "Em breve"
  // já ficam aqui: as fatias seguintes só preenchem as páginas.
  const notificarIncidente: NavItem = { href: HREF_DE_NOTIFICAR, label: "Notificar incidente", icon: Siren };
  // A Diretoria lê os casos das faixas A e B (issue #1999).
  const notificacoesItem: NavItem[] = participante?.recursos_nsp?.some((r) => r === "casos" || r === "casos_graves")
    ? [{ href: `${HREF_DA_SEGURANCA_DO_PACIENTE}/notificacoes`, label: "Notificações", icon: Inbox }]
    : [];
  // As notas do Comitê de Conduta (issue #1850): a Presidência e o Acesso pleno.
  const notasDoComiteItem: NavItem[] = participante?.recursos_nsp?.includes("notas_do_comite")
    ? [{ href: `${HREF_DA_SEGURANCA_DO_PACIENTE}/notas-do-comite`, label: "Notas do Comitê de Conduta", icon: Scale }]
    : [];
  // A Configuração do módulo (issue #2046): o QR e o endereço da notificação.
  const configuracaoItem: NavItem[] = participante?.recursos_nsp?.includes("configuracao")
    ? [{ href: `${HREF_DA_SEGURANCA_DO_PACIENTE}/configuracao`, label: "Configuração", icon: Settings }]
    : [];
  const segurancaDoPacienteItens: NavItem[] = !participante
    ? []
    : !temAcessoSegurancaDoPaciente(participante)
    ? [
        {
          href: GRUPO_DA_SEGURANCA_DO_PACIENTE,
          label: "NSP",
          nomeCompleto: NOME_DO_NSP,
          icon: Handshake,
          subItems: [notificarIncidente],
        },
      ]
    : [
        {
          href: GRUPO_DA_SEGURANCA_DO_PACIENTE,
          label: "NSP",
          nomeCompleto: NOME_DO_NSP,
          icon: Handshake,
          subItems: [
            notificarIncidente,
            { href: HREF_DA_SEGURANCA_DO_PACIENTE, label: "Visão geral", icon: Home },
            ...notificacoesItem,
            ...notasDoComiteItem,
            {
              href: `${HREF_DA_SEGURANCA_DO_PACIENTE}/reunioes`,
              label: "Reuniões",
              icon: CalendarDays,
            },
            {
              href: GRUPO_DO_NUCLEO,
              label: "Núcleo",
              icon: Users,
              subItems: [
                { href: `${HREF_DA_SEGURANCA_DO_PACIENTE}/membros`, label: "Membros", icon: Users },
                { href: `${HREF_DA_SEGURANCA_DO_PACIENTE}/documentos`, label: "Documentos", icon: FileText },
                {
                  href: `${HREF_DA_SEGURANCA_DO_PACIENTE}/capacitacoes`,
                  label: "Capacitações",
                  icon: GraduationCap,
                },
                {
                  href: `${HREF_DA_SEGURANCA_DO_PACIENTE}/agenda`,
                  label: "Agenda regulatória",
                  icon: CalendarClock,
                },
              ],
            },
            ...configuracaoItem,
            ...ITENS_EM_BREVE_DO_NSP,
          ],
        },
      ];

  // Comitê de Conduta (issues #1822 e #2318): a tela Membros, para quem está
  // no Comitê hoje e para a diretoria executiva. Quem decide é o servidor.
  const comiteDeCondutaItens: NavItem[] = [
    ...(participante?.ve_membros_do_comite
      ? [
          {
            href: "/comite-de-conduta/membros",
            label: "Comitê de Conduta",
            icon: Scale,
            // As telas do Comitê sem item próprio (Minha vez, Casos) marcam
            // este, no menu do design system (issue #2401).
            ativoTambemEm: "/comite-de-conduta",
          },
        ]
      : []),
    // A Recomendação do Comitê (issue #1835): o Presidente e a diretoria
    // executiva, pelo perfil nominal do módulo. Quem decide é o servidor.
    ...(participante?.perfil_conduta === "presidente" || participante?.perfil_conduta === "diretoria_executiva"
      ? [{ href: "/comite-de-conduta/recomendacoes", label: "Recomendações do Comitê", icon: Scale }]
      : []),
  ];

  // A Minha equipe (issue #2610, ADR 0126): quem lidera Setor com a visão
  // liberada. Quem decide é o servidor.
  const minhaEquipeItens: NavItem[] = participante?.ve_minha_equipe
    ? [{ href: HREF_DA_MINHA_EQUIPE, label: "Minha equipe", icon: Network }]
    : [];

  // O DP/RH preenche o Setor das pessoas (issue #2612, ADR 0126, decisão 9).
  // Quem decide é o servidor.
  const cadastroItens: NavItem[] = participante?.preenche_setores
    ? [{ href: "/cadastro/setores", label: "Setor das pessoas", icon: Users }]
    : [];

  // Grupo colapsável que reúne todo o tema Reuniões (Dashboard, Calendário,
  // Pendências). "Metas" é só o rótulo, não há feature nova.
  const reunioesMetasGroup: NavItem = {
    href: "/reunioes-metas",
    label: "Reuniões e metas",
    icon: Target,
    subItems: [
      { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { href: "/reunioes/calendario", label: "Calendário", icon: CalendarDays },
      // As Definições de processo do setor (issue #1875, ADR 0098, decisão 9).
      { href: "/reunioes/processos", label: "Definições de processo", icon: ScrollText },
      {
        href: "/pendencias",
        label: "Pendências",
        icon: Clock,
        subItems: [
          { href: "/pendencias", label: "Lista", icon: ListTodo },
          { href: "/pendencias/kanban", label: "Kanban", icon: KanbanSquare },
        ],
      },
      // A Rotina e a Verificação por ciclo (issue #1874, ADR 0098, decisão 9).
      { href: "/rotinas", label: "Rotinas", icon: Repeat },
    ],
  };

  // O Início (ADR 0104, decisão 1): primeiro item de todos menos a
  // Secretária, que segue com a tela dela.
  const inicioItem: NavItem = { href: "/inicio", label: "Início", icon: Home };

  return popsOnly
    ? [
        inicioItem,
        popsItem,
        ...ouvidoriaItens,
        ...contasMedicasItens,
        ...segurancaDoPacienteItens,
        ...comiteDeCondutaItens,
        ...minhaEquipeItens,
        ...cadastroItens,
      ]
    : isSec
    ? [
        { href: "/secretaria", label: "Início", icon: Home },
        { href: "/secretaria/nova", label: "Nova reunião", icon: CalendarPlus },
        { href: "/reunioes/calendario", label: "Calendário", icon: CalendarDays },
        ...ouvidoriaItens,
        ...(showPops ? [popsItem] : []),
        ...contasMedicasItens,
        ...segurancaDoPacienteItens,
        ...comiteDeCondutaItens,
        ...minhaEquipeItens,
        ...cadastroItens,
        ...(showAdmin
          ? [{ href: "/admin", label: "Admin", icon: ShieldCheck }]
          : []),
      ]
    : [
        inicioItem,
        reunioesMetasGroup,
        ...ouvidoriaItens,
        ...(showPops ? [popsItem] : []),
        ...contasMedicasItens,
        ...segurancaDoPacienteItens,
        ...comiteDeCondutaItens,
        ...minhaEquipeItens,
        ...cadastroItens,
        ...(showAdmin
          ? [{ href: "/admin", label: "Admin", icon: ShieldCheck }]
          : []),
      ];
}

/**
 * A regra única do item ativo do menu do design system (issue #2401,
 * PLATAFORMA.md 3.2): entre os links do menu, o de endereço mais longo que
 * casa com a tela aberta, no endereço inteiro ou num trecho dele que termina
 * em "/". Por isso a Nova reunião da Secretária vence o Início dela, e nunca
 * ficam dois marcados. Devolve o endereço do link, ou nulo se nenhum casa.
 */
export function folhaAtivaDoMenu(itens: NavItem[], pathname: string): string | null {
  let ativo: string | null = null;
  let comprimento = -1;
  for (const { item } of itens.flatMap((i) => folhas(i, 0))) {
    for (const prefixo of [item.href, ...[item.ativoTambemEm ?? []].flat()]) {
      if (!prefixo || prefixo.length <= comprimento) continue;
      if (pathname === prefixo || pathname.startsWith(`${prefixo}/`)) {
        ativo = item.href;
        comprimento = prefixo.length;
      }
    }
  }
  return ativo;
}

// Os links folha da subárvore, cada um com a profundidade em que mora (é ela
// que decide o critério de "ativo").
export function folhas(item: NavItem, depth: number): { item: NavItem; depth: number }[] {
  // O item "Em breve" não navega: recolhido, ele não vira ícone.
  if (item.emBreve) return [];
  if (!item.subItems || item.subItems.length === 0) return [{ item, depth }];
  return item.subItems.flatMap((sub) => folhas(sub, depth + 1));
}
