import {
  Banknote,
  BookOpen,
  Building2,
  CalendarCheck,
  CalendarDays,
  CalendarPlus,
  ChartNoAxesColumn,
  CircleHelp,
  ClipboardCheck,
  Code,
  FileText,
  House,
  Inbox,
  MessageSquare,
  MessageSquareText,
  Palette,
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
import { isSuperAdmin } from "@/lib/auth";
import {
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

/** As telas de Contas médicas no menu, só para o Super admin (ver `contasMedicas`). */
const TELAS_DE_CONTAS: NavItem[] = [
  { href: "/contas-medicas/painel", label: "Painel", icon: House },
  { href: "/contas-medicas", label: "Esteira das contas", icon: ClipboardCheck },
  { href: "/contas-medicas/contratos", label: "Contratos", icon: ScrollText },
  { href: "/contas-medicas/operadoras", label: "Operadoras", icon: Building2 },
  { href: "/contas-medicas/habilitacao", label: "Habilitação", icon: Users },
];

/**
 * As seções do menu de cada pessoa, na ordem do site de referência. Quem vê
 * cada item continua decidido por `itensDoMenu` e `lib/auth`: daqui sai só o
 * agrupamento e a ordem. As telas novas no menu moram dentro de um módulo que
 * a pessoa já abria (Reuniões ao lado do Calendário, as telas da
 * Administração no lugar do "Admin").
 */
export function secoesDoMenu(participante: CurrentParticipante | null): SecaoDoMenu[] {
  const enderecos = new Set(
    itensDoMenu(participante)
      .flatMap((item) => folhas(item, 0))
      .map(({ item }) => item.href),
  );
  const tem = (href: string) => enderecos.has(href);
  const se = (condicao: boolean, item: NavItem): NavItem[] => (condicao ? [item] : []);

  const daSecretaria = tem("/secretaria");
  // Quem não tem Reuniões (a Faturista, quem só tem POPs) não tem o grupo
  // Reuniões e metas de hoje, que é por onde o Dashboard entra.
  const comReunioes = tem("/dashboard");

  const contas = contasMedicas(participante, tem("/contas-medicas"));
  // A Faturista vê Contas médicas como seção própria, logo depois do Início.
  const contasComoSecao = !comReunioes && !daSecretaria && contas.length > 0;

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
            ...se(tem("/reunioes/calendario"), { href: "/reunioes/calendario", label: "Calendário", icon: CalendarDays }),
          ]
        : [],
    },
    {
      chave: "trabalho",
      titulo: "Meu trabalho",
      itens: comReunioes
        ? [
            ...se(tem("/pendencias"), {
              href: "/pendencias",
              label: "Pendências",
              icon: ClipboardCheck,
              contador: "pendencias",
            }),
            ...se(tem("/rotinas"), { href: "/rotinas", label: "Rotinas", icon: RefreshCw, contador: "rotinas" }),
            ...se(tem("/reunioes/calendario"), { href: "/reunioes/calendario", label: "Calendário", icon: CalendarDays }),
          ]
        : [],
    },
    {
      chave: "metas",
      titulo: "Reuniões e metas",
      itens: comReunioes
        ? [
            ...se(tem("/reunioes/calendario"), { href: "/reunioes", label: "Reuniões", icon: Users }),
            { href: "/dashboard", label: "Dashboard", icon: ChartNoAxesColumn },
            ...se(tem("/reunioes/processos"), {
              href: "/reunioes/processos",
              label: "Definições de processo",
              icon: FileText,
            }),
          ]
        : [],
    },
    { chave: "contas", titulo: "Contas médicas", itens: contasComoSecao ? contas : [] },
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
            // trocam de uma para a outra na própria tela.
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
        ...(contasComoSecao || contas.length === 0
          ? []
          : contas.length === 1
            ? [{ ...contas[0], label: "Contas médicas", icon: Banknote }]
            : [{ href: "grupo:contas", label: "Contas médicas", icon: Banknote, subItems: contas }]),
        ...comiteDeConduta(tem),
      ],
    },
    {
      chave: "administracao",
      titulo: "Administração",
      itens: tem("/admin")
        ? [
            { href: "/admin/usuarios", label: "Usuários e acessos", icon: Users, ativoTambemEm: "/admin" },
            {
              href: "/admin/setores",
              label: "Cadastros",
              icon: Building2,
              ativoTambemEm: ["/admin/acertos-de-setor", "/admin/cargos", "/admin/tipos-reuniao"],
            },
            { href: "/admin/dados-atendimento", label: "Dados do atendimento", icon: MessageSquareText },
            {
              href: "/admin/central-de-comando/visao-geral",
              label: "Central de Comando",
              icon: Target,
              ativoTambemEm: "/admin/central-de-comando",
            },
            { href: "/admin/tecnologia", label: "Tecnologia", icon: Code },
            // O design system não existe na referência: último da seção.
            { href: "/admin/componentes", label: "Componentes", icon: Palette },
          ]
        : [],
    },
  ];
  return secoes.filter((secao) => secao.itens.length > 0);
}

/**
 * As telas de Contas médicas no menu. Cada aba do módulo abre por uma
 * permissão que só o servidor conhece; o Super admin tem todas. Para os
 * outros, o menu leva à Esteira e as abas do módulo levam ao resto, como hoje.
 */
function contasMedicas(participante: CurrentParticipante | null, temModulo: boolean): NavItem[] {
  if (!temModulo) return [];
  return isSuperAdmin(participante) ? TELAS_DE_CONTAS : [TELAS_DE_CONTAS[1]];
}

/**
 * O Comitê de Conduta: as telas que o menu de hoje já dá (Membros e as
 * Recomendações). Minha vez, Casos e o Guia ficam fora: o portão delas é o
 * do próprio Comitê, que recusa até o Super admin.
 */
function comiteDeConduta(tem: (href: string) => boolean): NavItem[] {
  const telas: NavItem[] = [
    ...(tem("/comite-de-conduta/recomendacoes")
      ? [{ href: "/comite-de-conduta/recomendacoes", label: "Recomendações", icon: ScrollText }]
      : []),
    ...(tem("/comite-de-conduta/membros")
      ? [{ href: "/comite-de-conduta/membros", label: "Membros", icon: Users, ativoTambemEm: "/comite-de-conduta" }]
      : []),
  ];
  if (telas.length === 0) return [];
  if (telas.length === 1) return [{ ...telas[0], label: "Comitê de Conduta", icon: Scale }];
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
 * jeito (a ficha do colaborador mora em Usuários e acessos).
 */
const NOME_SEM_ITEM: [prefixo: string, nome: string][] = [
  ["/admin/usuarios", "Colaboradores e acessos"],
  ["/perfil", "Meu perfil"],
  ["/configuracoes", "Configurações"],
  ["/manual", "Manual"],
  ["/secretaria/nova", "Nova Reunião"],
  ["/secretaria", "Agenda das Reuniões"],
];

/** O nome da tela no topo e na aba do navegador (issue #2462). */
export function nomeDaTela(secoes: SecaoDoMenu[], pathname: string): string {
  const semItem = NOME_SEM_ITEM.find(([prefixo]) => pathname === prefixo || pathname.startsWith(`${prefixo}/`));
  if (semItem) return semItem[1];
  const ativo = ativoDasSecoes(secoes, pathname);
  if (!ativo) return "";
  return telasDaBusca(secoes).find((item) => item.href === ativo)?.label ?? "";
}
