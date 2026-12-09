import {
  BadgeCheck,
  Banknote,
  BookOpen,
  Building2,
  CalendarCheck,
  CalendarDays,
  CalendarPlus,
  CalendarRange,
  Camera,
  ChartLine,
  ChartNoAxesColumn,
  CircleHelp,
  ClipboardCheck,
  Code,
  FileText,
  House,
  Inbox,
  LayoutDashboard,
  MapPinned,
  Network,
  MessageSquare,
  MessageSquareText,
  Network,
  RefreshCw,
  Scale,
  ScrollText,
  Settings,
  ShieldCheck,
  Target,
  TriangleAlert,
  Users,
} from "lucide-react";

import type { CurrentParticipante } from "@/hooks/useCurrentParticipante";
import {
  HREF_DA_MINHA_EQUIPE,
  HREF_DA_OUVIDORIA,
  HREF_DA_SEGURANCA_DO_PACIENTE,
  HREF_DE_NOTIFICAR,
  ITENS_EM_BREVE_DO_NSP,
  NOME_DO_NSP,
  folhaAtivaDoMenu,
  folhas,
  itensDoMenu,
  type NavItem,
} from "./itensDoMenu";

/**
 * Uma seção do menu em seções (issue #2462, `SECOES_POR_PERFIL` do site de
 * referência). A primeira não tem título: é o Início de cada perfil. A chave
 * guarda se a seção está recolhida.
 */
export interface SecaoDoMenu {
  chave: string;
  titulo?: string;
  itens: NavItem[];
}

/** O "Notificar incidente" do rodapé do menu, para todo usuário logado. */
export const ITEM_DE_NOTIFICAR: NavItem = { href: HREF_DE_NOTIFICAR, label: "Notificar incidente", icon: TriangleAlert };
/** O Manual, na linha de baixo do rodapé do menu. */
export const ITEM_DO_MANUAL: NavItem = { href: "/manual", label: "Manual", icon: CircleHelp };

const NSP = HREF_DA_SEGURANCA_DO_PACIENTE;

/**
 * As seções do menu de cada pessoa (issue #2473). Os itens são os mesmos do
 * menu de hoje, `itensDoMenu`, pela mesma regra de permissão (decisão do
 * Lucas em 03/12): do "Ver como" (`SECOES_POR_PERFIL`) do site de referência
 * fica só a organização, isto é, as seções, a ordem, os ícones e os
 * contadores. Seção sem item não aparece. Contas médicas é uma entrada só,
 * como hoje: as abas do módulo aparecem pela permissão de cada pessoa na
 * `CascaDoModulo`.
 */
export function secoesDoMenu(participante: CurrentParticipante | null): SecaoDoMenu[] {
  const enderecos = new Set(
    itensDoMenu(participante)
      .flatMap((item) => folhas(item, 0))
      .map(({ item }) => item.href),
  );
  const tem = (href: string) => enderecos.has(href);
  const se = (condicao: boolean, item: NavItem): NavItem[] => (condicao ? [item] : []);

  // A Secretária tem o Calendário na Agenda dela, ao lado da Nova Reunião (a
  // seção Agenda do "Ver como" da Secretária); os outros, em Meu trabalho.
  const daSecretaria = tem("/secretaria");
  const calendario: NavItem = { href: "/reunioes/calendario", label: "Calendário", icon: CalendarDays };

  const secoes: SecaoDoMenu[] = [
    {
      chave: "inicio",
      itens: daSecretaria
        ? [{ href: "/secretaria", label: "Agenda das Reuniões", icon: CalendarCheck }]
        : se(tem("/inicio"), { href: "/inicio", label: "Início", icon: House }),
    },
    {
      chave: "agenda",
      titulo: "Agenda",
      itens: daSecretaria
        ? [
            ...se(tem("/secretaria/nova"), { href: "/secretaria/nova", label: "Nova Reunião", icon: CalendarPlus }),
            ...se(tem(calendario.href), calendario),
          ]
        : [],
    },
    {
      chave: "trabalho",
      titulo: "Meu trabalho",
      itens: [
        ...se(tem("/pendencias"), {
          href: "/pendencias",
          label: "Pendências",
          icon: ClipboardCheck,
          contador: "pendencias",
        }),
        ...se(tem("/rotinas"), { href: "/rotinas", label: "Rotinas", icon: RefreshCw, contador: "rotinas" }),
        ...se(!daSecretaria && tem(calendario.href), calendario),
      ],
    },
    {
      chave: "metas",
      titulo: "Reuniões e metas",
      itens: [
        // `/reunioes` abre o Calendário: o item mora onde a referência o põe,
        // para quem tem o Calendário em Meu trabalho.
        ...se(!daSecretaria && tem(calendario.href), { href: "/reunioes", label: "Reuniões", icon: Users }),
        ...se(tem("/dashboard"), { href: "/dashboard", label: "Dashboard", icon: ChartNoAxesColumn }),
        ...se(tem("/reunioes/processos"), {
          href: "/reunioes/processos",
          label: "Definições de processo",
          icon: FileText,
        }),
      ],
    },
    {
      chave: "qualidade",
      titulo: "Qualidade e segurança",
      itens: [
        ...se(tem("/pops"), { href: "/pops", label: "POPs", icon: BookOpen, contador: "pops" }),
        ...se(tem(HREF_DA_OUVIDORIA), {
          href: HREF_DA_OUVIDORIA,
          label: "Ouvidoria",
          icon: MessageSquare,
          contador: "ouvidoria",
        }),
        ...se(tem(NSP), {
          href: "grupo:nsp",
          label: "NSP",
          nomeCompleto: NOME_DO_NSP,
          icon: ShieldCheck,
          contador: "nsp",
          subItems: [
            { href: NSP, label: "Visão geral", icon: House },
            ...se(tem(`${NSP}/notificacoes`), { href: `${NSP}/notificacoes`, label: "Notificações", icon: Inbox }),
            ...se(tem(`${NSP}/notas-do-comite`), {
              href: `${NSP}/notas-do-comite`,
              label: "Notas do Comitê de Conduta",
              icon: Scale,
            }),
            { href: `${NSP}/reunioes`, label: "Reuniões do Núcleo", icon: CalendarDays },
            // O Núcleo é um subitem só (um nível de subitem): as telas dele
            // trocam de uma para a outra pelas abas da `TelaDoNucleo`.
            {
              href: `${NSP}/membros`,
              label: "Núcleo",
              icon: Users,
              ativoTambemEm: [`${NSP}/documentos`, `${NSP}/capacitacoes`, `${NSP}/agenda`],
            },
            ...se(tem(`${NSP}/configuracao`), { href: `${NSP}/configuracao`, label: "Configuração", icon: Settings }),
            ...ITENS_EM_BREVE_DO_NSP,
          ],
        }),
      ],
    },
    {
      chave: "gestao",
      titulo: "Gestão",
      itens: [
        ...se(tem("/contas-medicas"), { href: "/contas-medicas", label: "Contas médicas", icon: Banknote }),
        ...comiteDeConduta(tem),
        ...se(tem(HREF_DA_MINHA_EQUIPE), { href: HREF_DA_MINHA_EQUIPE, label: "Minha equipe", icon: Network }),
      ],
    },
    {
      chave: "administracao",
      titulo: "Administração",
      itens: tem("/admin")
        ? [
            { href: "/admin/usuarios", label: "Usuários e acessos", icon: Users, ativoTambemEm: "/admin" },
            // Cadastros e Central de Comando são grupos: as telas deles não
            // trocam entre si na própria tela, e o menu é o único caminho
            // (o AdminSidebar de hoje dá um item a cada uma).
            {
              href: "grupo:cadastros",
              label: "Cadastros",
              icon: Building2,
              subItems: [
                { href: "/admin/setores", label: "Setores", icon: Building2 },
                { href: "/admin/acertos-de-setor", label: "Acertos de setor", icon: MapPinned },
                { href: "/admin/organograma", label: "Organograma", icon: Network },
                { href: "/admin/cargos", label: "Cargos", icon: BadgeCheck },
                { href: "/admin/tipos-reuniao", label: "Tipos de reunião", icon: CalendarRange },
              ],
            },
            { href: "/admin/dados-atendimento", label: "Dados do atendimento", icon: MessageSquareText },
            {
              href: "grupo:central-de-comando",
              label: "Central de Comando",
              icon: Target,
              subItems: [
                { href: "/admin/central-de-comando/visao-geral", label: "Visão geral", icon: LayoutDashboard },
                { href: "/admin/central-de-comando/objetivos", label: "Objetivos", icon: Target },
                { href: "/admin/central-de-comando/dados-do-google", label: "Dados do Google", icon: ChartLine },
                { href: "/admin/central-de-comando/instagram", label: "Instagram", icon: Camera },
              ],
            },
            // O catálogo de componentes (/admin/componentes) fica fora do menu
            // de propósito: segue só pelo endereço, atrás da chave.
            { href: "/admin/tecnologia", label: "Tecnologia", icon: Code },
          ]
        : [],
    },
  ];
  return secoes.filter((secao) => secao.itens.length > 0);
}

/**
 * O Comitê de Conduta: as telas que o menu de hoje já dá (Membros e as
 * Recomendações). Minha vez, Casos e o Guia ficam fora: o portão delas é o
 * do próprio Comitê, que recusa até o Super admin. Com um item só, ele marca
 * também as telas do Comitê sem item; no grupo, nenhum subitem as marca (o
 * Membros branco em Minha vez diria a tela errada), e o nome do topo delas
 * vem do `NOME_SEM_ITEM`.
 */
function comiteDeConduta(tem: (href: string) => boolean): NavItem[] {
  const telas: NavItem[] = [
    ...(tem("/comite-de-conduta/recomendacoes")
      ? [{ href: "/comite-de-conduta/recomendacoes", label: "Recomendações", icon: ScrollText }]
      : []),
    ...(tem("/comite-de-conduta/membros")
      ? [{ href: "/comite-de-conduta/membros", label: "Membros", icon: Users }]
      : []),
  ];
  if (telas.length === 0) return [];
  if (telas.length === 1) {
    return [{ ...telas[0], label: "Comitê de Conduta", icon: Scale, ativoTambemEm: "/comite-de-conduta" }];
  }
  return [{ href: "grupo:comite", label: "Comitê de Conduta", icon: Scale, subItems: telas }];
}

/** Todos os links do menu, com o rodapé: a base do item ativo e do nome da tela. */
function linksDoMenu(secoes: SecaoDoMenu[]): NavItem[] {
  return [...secoes.flatMap((secao) => secao.itens), ITEM_DE_NOTIFICAR, ITEM_DO_MANUAL];
}

/** O endereço do item ativo do menu em seções, pela regra única (issue #2401). */
export function ativoDasSecoes(secoes: SecaoDoMenu[], pathname: string): string | null {
  return folhaAtivaDoMenu(linksDoMenu(secoes), pathname);
}

/** As telas que a busca do menu acha: os links do menu da pessoa, sem os "Em breve". */
export function telasDaBusca(secoes: SecaoDoMenu[]): NavItem[] {
  return linksDoMenu(secoes)
    .flatMap((item) => folhas(item, 0))
    .map(({ item }) => item);
}

/**
 * O nome das telas que não têm item no menu, ou que o topo chama de outro
 * jeito (a ficha do colaborador mora em Usuários e acessos). As do Comitê
 * levam o nome do item delas na referência; Minha vez é a raiz do Comitê, só
 * no endereço exato, para não tomar o nome de Membros e Recomendações.
 */
const NOME_SEM_ITEM: [prefixo: string, nome: string, exato?: "exato"][] = [
  ["/admin/usuarios", "Colaboradores e acessos"],
  ["/comite-de-conduta", "Minha vez", "exato"],
  ["/comite-de-conduta/casos", "Casos"],
  ["/comite-de-conduta/guia", "Guia do Comitê"],
  ["/perfil", "Meu perfil"],
  ["/configuracoes", "Configurações"],
  ["/manual", "Manual"],
  ["/secretaria/nova", "Nova Reunião"],
  ["/secretaria", "Agenda das Reuniões"],
];

/**
 * O nome das telas que a pessoa abre pelo endereço sem ter o item no menu
 * dela (a Secretária numa Reunião, por exemplo, que não tem o item Reuniões).
 * Só vale quando nenhum item do menu casa com a tela.
 */
const NOME_FORA_DO_MENU: [prefixo: string, nome: string][] = [
  ["/dashboard", "Dashboard"],
  ["/reunioes/processos", "Definições de processo"],
  ["/reunioes", "Reuniões"],
  ["/pops", "POPs"],
  [HREF_DA_OUVIDORIA, "Ouvidoria"],
  [NSP, "NSP"],
  ["/contas-medicas", "Contas médicas"],
  ["/comite-de-conduta", "Comitê de Conduta"],
];

/** O nome da tela no topo e na aba do navegador (issue #2462). */
export function nomeDaTela(secoes: SecaoDoMenu[], pathname: string): string {
  const semItem = NOME_SEM_ITEM.find(
    ([prefixo, , exato]) => pathname === prefixo || (!exato && pathname.startsWith(`${prefixo}/`)),
  );
  if (semItem) return semItem[1];
  const ativo = ativoDasSecoes(secoes, pathname);
  if (!ativo) {
    const fora = NOME_FORA_DO_MENU.find(([prefixo]) => pathname === prefixo || pathname.startsWith(`${prefixo}/`));
    return fora?.[1] ?? "";
  }
  return telasDaBusca(secoes).find((item) => item.href === ativo)?.label ?? "";
}
