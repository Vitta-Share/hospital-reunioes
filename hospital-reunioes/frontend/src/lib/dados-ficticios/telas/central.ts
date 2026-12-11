import type { DadosDoGooglePayload } from "@/components/central-de-comando/DadosDoGoogle";
import type { InstagramPayload } from "@/components/central-de-comando/Instagram";
import type { LentePayload } from "@/components/central-de-comando/LenteDoObjetivo";
import type { NotaNoGooglePayload } from "@/components/central-de-comando/NotaNoGoogle";
import type { GaleriaPayload } from "@/components/central-de-comando/Objetivos";
import type { VisaoGeralPayload } from "@/components/central-de-comando/VisaoGeral";
import type { Frescor } from "@/lib/central-de-comando/api";
import type { Periodo } from "@/lib/central-de-comando/periodo";

import type { Pedido, RotaFicticia } from "../rotas";
import { dia, momento } from "./datas";

/* Central de Comando: as quatro abas e a lente de um Objetivo (issue #2414). Só o Super admin abre. */

const SO_SUPER_ADMIN = ["super_admin"] as const;

const DIAS: Record<Periodo, number> = { "7d": 7, "28d": 28, "90d": 90 };

function periodoDo(pedido: Pedido): Periodo {
  const valor = pedido.busca.get("periodo");
  return valor === "7d" || valor === "90d" ? valor : "28d";
}

function frescor(): Frescor {
  return { atualizado_em: momento(-0.01), atualizacao_falhou: false, motivo: null };
}

function periodoDoPayload(periodo: Periodo) {
  const dias = DIAS[periodo];
  return {
    chave: periodo,
    dias,
    atual: { inicio: dia(-dias), fim: dia(-1) },
    anterior: { inicio: dia(-2 * dias), fim: dia(-dias - 1) },
  };
}

const fator = (periodo: Periodo) => DIAS[periodo] / 28;

function visaoGeral(pedido: Pedido): VisaoGeralPayload {
  const periodo = periodoDo(pedido);
  const f = fator(periodo);
  return {
    periodo: periodoDoPayload(periodo),
    visitantes: {
      estado: "ok",
      atual: Math.round(8420 * f),
      anterior: Math.round(7810 * f),
      variacao: 0.078,
      contexto: {
        area: { chave: "maternidade", nome: "Maternidade", visitas: Math.round(2140 * f) },
        origem: { chave: "busca", rotulo: "Busca no Google", percentual: 58 },
        dispositivo: { chave: "celular", rotulo: "Celular", percentual: 69 },
      },
    },
    instagram: {
      estado: "ok",
      seguidores: { total: 12650, crescimento: Math.round(184 * f) },
      alcance: { atual: Math.round(31200 * f), variacao: 0.08 },
      visualizacoes: { atual: Math.round(70400 * f), variacao: 0.065 },
      interacoes: { atual: Math.round(4120 * f), variacao: -0.042 },
    },
    objetivos: {
      em_foco: [
        { id: "site-visitantes", nome: "Atrair mais visitantes pro site", descricao: "Mais gente achando o hospital.", numero: { rotulo: "Visitantes", valor: Math.round(8420 * f) } },
        { id: "instagram-seguidores", nome: "Crescer no Instagram", descricao: "Mais seguidores na conta.", numero: { rotulo: "Seguidores", valor: 12650 } },
        { id: "instagram-engajamento", nome: "Aumentar o engajamento no Instagram", descricao: "Mais gente interagindo.", numero: { rotulo: "Interações", valor: Math.round(4120 * f) } },
      ],
    },
    contatos: Math.round(1260 * f),
    nota_no_google: { medida: true, nota: 4.6, escala: 5, lida_em: momento(-3) },
    frescor: frescor(),
  };
}

const AREAS = [
  ["maternidade", "Maternidade", "Partos, pré-natal e o berçário."],
  ["exames", "Exames", "Agendamento e resultados."],
  ["pronto-atendimento", "Pronto atendimento", "Urgência e emergência."],
  ["especialidades", "Especialidades", "Os ambulatórios."],
  ["institucional", "Institucional", "Quem somos e trabalhe conosco."],
] as const;

function dadosDoGoogle(pedido: Pedido): DadosDoGooglePayload {
  const periodo = periodoDo(pedido);
  const dias = DIAS[periodo];
  const f = fator(periodo);
  return {
    periodo: periodoDoPayload(periodo),
    movimento: Array.from({ length: dias }, (_, i) => {
      const visitantes = 260 + ((i * 37) % 90);
      const anterior = 240 + ((i * 53) % 80);
      return {
        data: dia(-dias + i),
        visitantes,
        data_anterior: dia(-2 * dias + i),
        visitantes_anterior: anterior,
        variacao: (visitantes - anterior) / anterior,
      };
    }),
    dispositivos: [
      { chave: "celular", rotulo: "Celular", visitas: Math.round(5810 * f), percentual: 69 },
      { chave: "computador", rotulo: "Computador", visitas: Math.round(2360 * f), percentual: 28 },
      { chave: "tablet", rotulo: "Tablet", visitas: Math.round(250 * f), percentual: 3 },
    ],
    areas_do_site: AREAS.map(([chave, nome, descricao], i) => ({
      chave,
      nome,
      descricao,
      visitas: Math.round((2140 - i * 380) * f),
      visitas_anterior: Math.round((2000 - i * 350) * f),
      variacao: 0.07 - i * 0.03,
    })),
    origem_do_publico: [
      { chave: "busca", rotulo: "Busca no Google", visitas: Math.round(4880 * f), percentual: 58 },
      { chave: "direto", rotulo: "Digitou o endereço", visitas: Math.round(1850 * f), percentual: 22 },
      { chave: "redes", rotulo: "Redes sociais", visitas: Math.round(1180 * f), percentual: 14 },
      { chave: "outros", rotulo: "Outros", visitas: Math.round(510 * f), percentual: 6 },
    ],
    contatos_gerados: [
      { chave: "agendar", rotulo: "Cliques para agendar", estado: "em-construcao" },
      { chave: "whatsapp", rotulo: "WhatsApp", estado: "medido", cliques: Math.round(910 * f) },
      { chave: "fale-conosco", rotulo: "Fale Conosco", estado: "medido", cliques: Math.round(350 * f) },
      { chave: "telefone", rotulo: "Telefone", estado: "nao-medido" },
    ],
    frescor: frescor(),
  };
}

function instagram(pedido: Pedido): InstagramPayload {
  const periodo = periodoDo(pedido) === "7d" ? "7d" : "28d";
  const f = fator(periodo);
  return {
    periodo: periodoDoPayload(periodo),
    seguidores: { total: 12650, crescimento: Math.round(184 * f), crescimento_anterior: Math.round(150 * f), ganhos: Math.round(230 * f), perdidos: Math.round(46 * f) },
    alcance: { atual: Math.round(31200 * f), anterior: Math.round(28900 * f), variacao: 0.08 },
    visualizacoes: { atual: Math.round(70400 * f), anterior: Math.round(66100 * f), variacao: 0.065 },
    engajamento: {
      interacoes: Math.round(4120 * f),
      interacoes_anterior: Math.round(4300 * f),
      variacao: -0.042,
      partes: [
        { chave: "curtidas", rotulo: "Curtidas", valor: Math.round(3100 * f) },
        { chave: "comentarios", rotulo: "Comentários", valor: Math.round(420 * f) },
        { chave: "compartilhamentos", rotulo: "Compartilhamentos", valor: Math.round(380 * f) },
        { chave: "salvos", rotulo: "Salvos", valor: Math.round(220 * f) },
      ],
      contas_engajadas: Math.round(2210 * f),
      contas_engajadas_anterior: Math.round(2150 * f),
    },
    principais_publicacoes: [
      ["Dia das mães na maternidade", "CAROUSEL_ALBUM", "Carrossel", 980],
      ["Campanha de vacinação", "IMAGE", "Foto", 720],
      ["Bastidores do pronto atendimento", "VIDEO", "Reel", 650],
      ["Dica de saúde da semana", "IMAGE", "Foto", 410],
    ].map(([legenda, tipo, rotulo, interacoes], i) => ({
      id: `publicacao-${i + 1}`,
      legenda: legenda as string,
      tipo: tipo as string,
      rotulo_tipo: rotulo as string,
      miniatura: "",
      link: "https://exemplo.invalid/publicacao",
      interacoes: interacoes as number,
    })),
    frescor: frescor(),
  };
}

const GALERIA: GaleriaPayload = {
  objetivos: [
    { id: "site-visitantes", nome: "Atrair mais visitantes pro site", descricao: "Mais gente achando o hospital pelo Google.", em_construcao: false, numero: { chave: "visitantes", rotulo: "Visitantes", valor: 8420 } },
    { id: "instagram-seguidores", nome: "Crescer no Instagram", descricao: "Mais seguidores na conta do hospital.", em_construcao: false, numero: { chave: "seguidores", rotulo: "Seguidores", valor: 12650 } },
    { id: "instagram-engajamento", nome: "Aumentar o engajamento no Instagram", descricao: "Mais gente curtindo e comentando.", em_construcao: false, numero: { chave: "interacoes", rotulo: "Interações", valor: 4120 } },
    { id: "site-area", nome: "Levar mais gente para uma Área do site", descricao: "Uma Área escolhida recebendo mais visitas.", em_construcao: true, numero: null },
    { id: "contatos", nome: "Gerar mais contatos", descricao: "Mais WhatsApp e Fale Conosco.", em_construcao: false, numero: { chave: "contatos", rotulo: "Contatos", valor: 1260 } },
    { id: "google-reputacao", nome: "Melhorar a nota no Google", descricao: "A nota do hospital no Google subindo.", em_construcao: false, numero: null },
  ],
  frescor: frescor(),
};

function lente(pedido: Pedido): LentePayload | { status: number; corpo: unknown } {
  const id = pedido.caminho.split("/").pop() ?? "";
  const objetivo = GALERIA.objetivos.find((o) => o.id === id && !o.em_construcao);
  if (!objetivo) return { status: 404, corpo: { detail: "A Central não tem esse Objetivo." } };
  const periodo = periodoDo(pedido);
  return {
    objetivo: { id: objetivo.id, nome: objetivo.nome, descricao: objetivo.descricao },
    periodo: { chave: periodo, dias: DIAS[periodo] },
    periodos: ["7d", "28d", "90d"],
    numeros: objetivo.numero
      ? [{ chave: objetivo.numero.chave, rotulo: objetivo.numero.rotulo, valor: objetivo.numero.valor, anterior: Math.round(objetivo.numero.valor * 0.92), variacao: 0.087 }]
      : [],
    sugestoes: [
      { id: "s-1", titulo: "Publique mais na Maternidade", detalhe: "É a Área que mais atrai.", porque: "Por quê: 25% das visitas foram para lá.", tom: "positivo" },
    ],
    frescor: frescor(),
  };
}

const NOTA: NotaNoGooglePayload = {
  objetivo: { id: "google-reputacao", nome: "Melhorar a nota no Google", descricao: "A nota do hospital no Google subindo." },
  reputacao: {
    medida: true,
    nota: 4.6,
    escala: 5,
    total: 1840,
    lida_em: momento(-3),
    avaliacoes_do_mes: 22,
    nota_mes_anterior: 4.5,
    tendencia: "melhorou",
    leituras_do_mes: [
      { lida_em: momento(-10), nota: 4.5, total: 1818 },
      { lida_em: momento(-3), nota: 4.6, total: 1840 },
    ],
    leituras_mes_anterior: [{ lida_em: momento(-33), nota: 4.5, total: 1790 }],
  },
};

export const ROTAS_DA_CENTRAL: RotaFicticia[] = [
  { caminho: "/admin/central-de-comando/visao-geral", acessos: SO_SUPER_ADMIN, responder: visaoGeral },
  { caminho: "/admin/central-de-comando/dados-do-google", acessos: SO_SUPER_ADMIN, responder: dadosDoGoogle },
  { caminho: "/admin/central-de-comando/instagram", acessos: SO_SUPER_ADMIN, responder: instagram },
  { caminho: "/admin/central-de-comando/ao-vivo", acessos: SO_SUPER_ADMIN, responder: () => ({ pessoas: 7 }) },
  { caminho: "/admin/central-de-comando/objetivos", acessos: SO_SUPER_ADMIN, responder: () => GALERIA },
  { caminho: "/admin/central-de-comando/objetivos/google-reputacao", acessos: SO_SUPER_ADMIN, responder: () => NOTA },
  { caminho: /^\/admin\/central-de-comando\/objetivos\/[a-z-]+$/, acessos: SO_SUPER_ADMIN, responder: lente },
];

