/**
 * PROTÓTIPO, descartável (#2477, #2479, #2480, #2481). Dados de exemplo
 * inventados, fixos no front, sem nenhuma chamada de rede. Nenhum nome de
 * pessoa: o médico revisor e quem grava aparecem pelo papel. Os artigos da
 * Conferência da peça são ilustrativos.
 */

import type { NivelDoPrazo } from "@/components/ui/SeloDeSituacao";

export type Formato = "Post" | "Carrossel" | "Reels" | "Story" | "Blog";

export type EstadoDaPeca =
  | "em-conferencia"
  | "aguardando-revisao"
  | "pronta"
  | "aprovada"
  | "publicada"
  | "passou-da-data"
  | "falhou";

export type ResultadoDoPonto = "ok" | "atencao" | "vedado";

export interface PontoDaConferencia {
  resultado: ResultadoDoPonto;
  regra: string;
  trecho?: string;
  artigo?: string;
  explicacao?: string;
}

export interface Peca {
  id: string;
  titulo: string;
  formato: Formato;
  /** "2026-12-04" */
  data: string;
  hora: string;
  estado: EstadoDaPeca;
  autor: string;
  clinica: boolean;
  revisor?: string;
  revisao?: "pendente" | "aprovada";
  vendeServico?: boolean;
  texto: string;
  etiqueta: string;
  conferencia: PontoDaConferencia[] | null;
  /** Só imagem e vídeo perguntam. */
  pessoaIdentificavel?: "sim" | "nao" | null;
  termo?: string;
  /** Por que a peça não entra numa aprovação de período. */
  motivo?: string;
  dataSugerida?: string;
  falha?: string;
  publicadaEm?: string;
  resultado?: string;
}

export const CUSTO_CAPRICHO = "R$ 0,95";
export const MODELO_CAPRICHO = "Opus";
export const CUSTO_PAUTA = "R$ 1,80";
export const CUSTO_PRODUCAO_POR_PECA = "R$ 0,60";

export const PECAS: Peca[] = [
  {
    id: "classificacao-de-risco",
    titulo: "Como funciona a classificação de risco na Emergência",
    formato: "Carrossel",
    data: "2026-11-29",
    hora: "18:00",
    estado: "publicada",
    autor: "Agência",
    clinica: true,
    revisor: "O diretor",
    revisao: "aprovada",
    texto:
      "Na Emergência 24h, quem chega é atendido pela gravidade, e não pela ordem de chegada. Em 6 cartões, a gente explica as cores da classificação de risco e quanto tempo cada uma espera.",
    etiqueta: "instagram · carrossel · classificacao-de-risco-2026-11",
    conferencia: [{ resultado: "ok", regra: "Sem promessa de resultado" }],
    pessoaIdentificavel: "nao",
    publicadaEm: "29/11, 18:00",
    resultado: "3.410 de Alcance · 212 salvamentos · 6 contatos",
  },
  {
    id: "check-up",
    titulo: "Check-up de fim de ano no Centro Médico",
    formato: "Post",
    data: "2026-12-01",
    hora: "12:00",
    estado: "publicada",
    autor: "Agência",
    clinica: false,
    vendeServico: true,
    texto: "Dezembro é um bom mês para colocar os exames em dia. O Centro Médico atende de segunda a sábado.",
    etiqueta: "instagram · post · check-up-fim-de-ano-2026-12",
    conferencia: [{ resultado: "ok", regra: "Sem promessa de resultado" }],
    pessoaIdentificavel: "nao",
    publicadaEm: "01/12, 12:00",
    resultado: "1.980 de Alcance · 11 contatos",
  },
  {
    id: "primeira-consulta",
    titulo: "Primeira consulta pediátrica: o que levar",
    formato: "Post",
    data: "2026-12-02",
    hora: "18:00",
    estado: "passou-da-data",
    autor: "Agência",
    clinica: true,
    revisor: "Médico revisor da Pediatria",
    revisao: "aprovada",
    texto:
      "A primeira consulta do bebê costuma acontecer na primeira semana de vida. Leve a caderneta, os exames da maternidade e as suas dúvidas anotadas.",
    etiqueta: "instagram · post · primeira-consulta-pediatrica-2026-12",
    conferencia: [{ resultado: "ok", regra: "Sem promessa de resultado" }],
    pessoaIdentificavel: "nao",
    motivo: "A data passou sem aprovação",
    dataSugerida: "06/12, 18:00",
  },
  {
    id: "tomografo",
    titulo: "Chegou o novo tomógrafo do Centro de Imagem",
    formato: "Post",
    data: "2026-12-03",
    hora: "12:00",
    estado: "falhou",
    autor: "Pessoa, pela Central",
    clinica: false,
    vendeServico: true,
    texto: "O Centro de Imagem tem tomógrafo novo, com exame mais rápido e menos radiação. Agende pelo WhatsApp.",
    etiqueta: "instagram · post · novo-tomografo-2026-12",
    conferencia: [
      {
        resultado: "atencao",
        regra: "Comparação com outros serviços",
        trecho: "menos radiação",
        artigo: "Res. CFM 2.336/2023, art. 9º",
        explicacao: "Pode ficar, desde que a frase compare com o aparelho anterior do próprio hospital.",
      },
    ],
    pessoaIdentificavel: "nao",
    falha: "O Instagram recusou a chave às 12:00. A peça não foi ao ar.",
  },
  {
    id: "emergencia-5-sinais",
    titulo: "5 sinais de que é hora de ir à Emergência",
    formato: "Carrossel",
    data: "2026-12-04",
    hora: "18:00",
    estado: "pronta",
    autor: "Agência",
    clinica: true,
    revisor: "O diretor",
    revisao: "aprovada",
    texto:
      "Dor no peito, falta de ar, fraqueza de um lado do corpo, febre alta que não cede e sangramento que não para. Na dúvida, venha: a Emergência 24h tem o atendimento mais rápido da região.",
    etiqueta: "instagram · carrossel · cinco-sinais-emergencia-2026-12",
    conferencia: [
      { resultado: "ok", regra: "Sem promessa de resultado" },
      {
        resultado: "atencao",
        regra: "Superlativo sem comprovação",
        trecho: "o atendimento mais rápido da região",
        artigo: "Res. CFM 2.336/2023, art. 9º",
        explicacao: "Afirmação comparativa sem dado público. Sugestão: \"atendimento 24 horas, todos os dias\".",
      },
    ],
    pessoaIdentificavel: "nao",
  },
  {
    id: "cancer-de-pele",
    titulo: "Dezembro Laranja: como se proteger do câncer de pele",
    formato: "Post",
    data: "2026-12-05",
    hora: "12:00",
    estado: "aprovada",
    autor: "Agência",
    clinica: true,
    revisor: "O diretor",
    revisao: "aprovada",
    texto: "Protetor solar todo dia, chapéu e sombra entre 10 e 16 horas. E uma consulta por ano para olhar as pintas.",
    etiqueta: "instagram · post · dezembro-laranja-2026-12",
    conferencia: [{ resultado: "ok", regra: "Sem promessa de resultado" }],
    pessoaIdentificavel: "nao",
  },
  {
    id: "parto-humanizado",
    titulo: "Parto humanizado: o que muda na prática",
    formato: "Blog",
    data: "2026-12-08",
    hora: "09:00",
    estado: "aguardando-revisao",
    autor: "Agência",
    clinica: true,
    revisor: "Médico revisor da Obstetrícia",
    revisao: "pendente",
    texto:
      "Parto humanizado é um jeito de cuidar, em qualquer tipo de parto. A gestante participa das decisões, tem acompanhante o tempo todo e liberdade para se movimentar. Na Maternidade, o plano de parto é conversado nas consultas do pré-natal.",
    etiqueta: "blog · post · parto-humanizado-2026-12",
    conferencia: [{ resultado: "ok", regra: "Sem promessa de resultado" }],
    motivo: "Aguarda a revisão médica (prazo 04/12)",
  },
  {
    id: "bastidores-imagem",
    titulo: "Bastidores: um dia no Centro de Imagem",
    formato: "Reels",
    data: "2026-12-10",
    hora: "19:00",
    estado: "em-conferencia",
    autor: "Agência, com vídeo da equipe",
    clinica: false,
    texto: "Das 7 da manhã às 7 da noite, quem faz o Centro de Imagem funcionar. Um minuto de bastidor.",
    etiqueta: "instagram · reels · bastidores-centro-de-imagem-2026-12",
    conferencia: null,
    pessoaIdentificavel: null,
    motivo: "Em conferência",
  },
  {
    id: "cesarea",
    titulo: "Cesárea ou parto normal: como decidir com o seu médico",
    formato: "Carrossel",
    data: "2026-12-12",
    hora: "18:00",
    estado: "pronta",
    autor: "Agência",
    clinica: true,
    revisor: "Médico revisor da Obstetrícia",
    revisao: "aprovada",
    texto:
      "Cada gestação é única. Converse no pré-natal sobre os riscos e benefícios de cada via de parto. Aqui, parto sem dor garantido para todas as gestantes.",
    etiqueta: "instagram · carrossel · cesarea-ou-normal-2026-12",
    conferencia: [
      {
        resultado: "vedado",
        regra: "Promessa de resultado",
        trecho: "parto sem dor garantido para todas as gestantes",
        artigo: "Res. CFM 2.336/2023, art. 9º, inciso II",
        explicacao: "Garantir resultado de procedimento é vedado. Tire o trecho ou libere com justificativa.",
      },
      { resultado: "ok", regra: "Sem antes e depois" },
    ],
    pessoaIdentificavel: "sim",
    termo: "Termo de uso de imagem anexado (1 pessoa, válido até 06/2027)",
    motivo: "Tem ponto vedado na conferência",
  },
  {
    id: "jejum",
    titulo: "Exame de sangue: precisa mesmo de jejum?",
    formato: "Blog",
    data: "2026-12-15",
    hora: "09:00",
    estado: "pronta",
    autor: "Agência",
    clinica: true,
    revisor: "Médico revisor do Laboratório",
    revisao: "aprovada",
    texto:
      "Nem todo exame de sangue pede jejum. Glicemia e alguns exames de colesterol pedem; hemograma, em geral, não. O Laboratório confirma na hora de agendar.",
    etiqueta: "blog · post · jejum-exame-de-sangue-2026-12",
    conferencia: [{ resultado: "ok", regra: "Sem promessa de resultado" }],
  },
  {
    id: "bebe-a-bordo",
    titulo: "Maternidade: tour virtual para gestantes",
    formato: "Reels",
    data: "2026-12-17",
    hora: "19:00",
    estado: "pronta",
    autor: "Agência, com vídeo da equipe",
    clinica: false,
    texto: "Conheça a Maternidade antes do grande dia: recepção, quarto, sala de parto e berçário.",
    etiqueta: "instagram · reels · tour-maternidade-2026-12",
    conferencia: [{ resultado: "ok", regra: "Sem promessa de resultado" }],
    pessoaIdentificavel: "sim",
    motivo: "Falta anexar o termo de uso de imagem",
  },
  {
    id: "plantao-laboratorio",
    titulo: "Plantão de fim de ano: horários do Laboratório",
    formato: "Story",
    data: "2026-12-22",
    hora: "08:00",
    estado: "pronta",
    autor: "Agência",
    clinica: false,
    texto: "24/12 e 31/12: coleta até 11h. 25/12 e 01/01: fechado. Emergência 24h funciona normalmente.",
    etiqueta: "instagram · story · plantao-fim-de-ano-2026-12",
    conferencia: [{ resultado: "ok", regra: "Sem promessa de resultado" }],
    pessoaIdentificavel: "nao",
  },
  {
    id: "ceia",
    titulo: "Ceia de Natal com segurança para quem tem diabetes",
    formato: "Blog",
    data: "2026-12-23",
    hora: "09:00",
    estado: "em-conferencia",
    autor: "Agência",
    clinica: true,
    texto: "Dá para aproveitar a ceia com algumas trocas simples.",
    etiqueta: "blog · post · ceia-diabetes-2026-12",
    conferencia: null,
    motivo: "Em conferência",
  },
];

/** O selo de cada estado: o nível e o rótulo curto (até 20 letras). */
export function seloDaPeca(peca: Peca): { nivel: NivelDoPrazo; rotulo: string } {
  switch (peca.estado) {
    case "passou-da-data":
      return { nivel: 5, rotulo: "Passou da data" };
    case "falhou":
      return { nivel: 5, rotulo: "Falhou" };
    case "pronta":
      if (peca.conferencia?.some((p) => p.resultado === "vedado")) return { nivel: 3, rotulo: "Vedado na conferência" };
      if (peca.motivo) return { nivel: 3, rotulo: "Falta o termo" };
      return peca.data === "2026-12-04" ? { nivel: 4, rotulo: "Vai ao ar amanhã" } : { nivel: 3, rotulo: "Pronta para aprovar" };
    case "aguardando-revisao":
      return { nivel: 3, rotulo: "Aguarda revisão" };
    case "em-conferencia":
      return { nivel: 0, rotulo: "Em conferência" };
    case "aprovada":
      return { nivel: 2, rotulo: "Aprovada" };
    case "publicada":
      return { nivel: 1, rotulo: "Publicada" };
  }
}

/** Pronta e sem nada travando: o que um "Aprovar a semana" aprova. */
export function aprovavel(peca: Peca): boolean {
  return peca.estado === "pronta" && !peca.motivo && !peca.conferencia?.some((p) => p.resultado === "vedado");
}

export const NOME_DO_ESTADO: Record<EstadoDaPeca, string> = {
  "em-conferencia": "Em conferência",
  "aguardando-revisao": "Aguardando revisão médica",
  pronta: "Pronta para aprovar",
  aprovada: "Aprovada",
  publicada: "Publicada",
  "passou-da-data": "Passou da data",
  falhou: "Falhou",
};

export interface Semana {
  chave: string;
  titulo: string;
  inicio: string;
  fim: string;
}

export const SEMANAS: Semana[] = [
  { chave: "s1", titulo: "Semana de 29/11 a 05/12", inicio: "2026-11-29", fim: "2026-12-05" },
  { chave: "s2", titulo: "Semana de 06/12 a 12/12", inicio: "2026-12-06", fim: "2026-12-12" },
  { chave: "s3", titulo: "Semana de 13/12 a 19/12", inicio: "2026-12-13", fim: "2026-12-19" },
  { chave: "s4", titulo: "Semana de 20/12 a 26/12", inicio: "2026-12-20", fim: "2026-12-26" },
];

export function semanaDa(data: string): Semana {
  return SEMANAS.find((s) => data >= s.inicio && data <= s.fim) ?? SEMANAS[0];
}

/** "2026-12-04" vira "04/12". */
export function dataCurta(iso: string): string {
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
}

const DIAS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
export function diaDaSemana(iso: string): string {
  const [a, m, d] = iso.split("-").map(Number);
  return DIAS[new Date(a, m - 1, d).getDay()];
}

/* ------------------------------------------------------------------ Pauta */

export type Trilha = "Agente faz" | "Gravação" | "Instrução";
export type Decisao = "aprovado" | "ajuste" | "recusado" | null;

export interface TemaDaPauta {
  id: string;
  titulo: string;
  formato: Formato;
  trilha: Trilha;
  data: string;
  fonte: string;
  dado: string;
  numero: string;
  previsao: string;
  vendeServico?: boolean;
  teste?: boolean;
}

export const PAUTA_DE_JANEIRO: TemaDaPauta[] = [
  {
    id: "t1",
    titulo: "Protetor solar: mitos e verdades",
    formato: "Carrossel",
    trilha: "Agente faz",
    data: "2027-01-05",
    fonte: "Calendário de saúde",
    dado: "Verão: o tema mais salvo do perfil em janeiro de 2026 foi sol e pele.",
    numero: "180 salvamentos",
    previsao: "Alcance de 2.400 a 3.000, perto da média do perfil (2.100)",
  },
  {
    id: "t2",
    titulo: "Janeiro Branco: saúde mental no pós-parto",
    formato: "Carrossel",
    trilha: "Agente faz",
    data: "2027-01-08",
    fonte: "Buscas no Google",
    dado: "Buscas sem o nome do hospital por \"depressão pós-parto\" cresceram em novembro.",
    numero: "+42% de Aparições",
    previsao: "Alcance de 2.800 a 3.600, acima da média do perfil",
  },
  {
    id: "t3",
    titulo: "Desidratação em crianças no verão: quando ir à Emergência",
    formato: "Blog",
    trilha: "Agente faz",
    data: "2027-01-12",
    fonte: "GA4",
    dado: "Em janeiro de 2026, as Visitas à página da Emergência 24h subiram.",
    numero: "+31% de Visitas",
    previsao: "De 300 a 450 Visitas no primeiro mês",
  },
  {
    id: "t4",
    titulo: "Bastidores da Maternidade: um plantão de 12 horas",
    formato: "Reels",
    trilha: "Gravação",
    data: "2027-01-15",
    fonte: "Instagram",
    dado: "Os Reels de bastidor do ano tiveram mais Interações que a média do perfil.",
    numero: "2,4 vezes a média",
    previsao: "Alcance de 4.000 a 6.000",
  },
  {
    id: "t5",
    titulo: "Recepção da Emergência: o que mudou no tempo de espera",
    formato: "Post",
    trilha: "Agente faz",
    data: "2027-01-19",
    fonte: "Assuntos da Ouvidoria",
    dado: "\"Tempo de espera na recepção\" foi o assunto mais contado em novembro.",
    numero: "11 manifestações",
    previsao: "Alcance perto da média; o objetivo é responder a quem reclamou",
  },
  {
    id: "t6",
    titulo: "Tomografia sem fila: como agendar no Centro de Imagem",
    formato: "Post",
    trilha: "Agente faz",
    data: "2027-01-21",
    fonte: "Buscas no Google",
    dado: "\"agendar tomografia\" aparece muito e o Site fica longe do topo.",
    numero: "640 Aparições, Posição 14",
    previsao: "De 4 a 8 contatos",
    vendeServico: true,
  },
  {
    id: "t7",
    titulo: "O que levar na mala da maternidade",
    formato: "Blog",
    trilha: "Agente faz",
    data: "2027-01-22",
    fonte: "GA4",
    dado: "A Maternidade é a área mais visitada do Site.",
    numero: "1ª de 5 áreas",
    previsao: "De 500 a 700 Visitas no primeiro mês",
  },
  {
    id: "t8",
    titulo: "Classificação de risco, agora em vídeo",
    formato: "Reels",
    trilha: "Gravação",
    data: "2027-01-26",
    fonte: "Instagram",
    dado: "O carrossel de 29/11 sobre o tema teve 3 vezes os salvamentos da média.",
    numero: "212 salvamentos",
    previsao: "Teste: vídeo contra carrossel no mesmo tema",
    teste: true,
  },
  {
    id: "t9",
    titulo: "Dengue no verão: sinais de alerta",
    formato: "Carrossel",
    trilha: "Agente faz",
    data: "2027-01-28",
    fonte: "Calendário de saúde",
    dado: "Janeiro abre o período de maior transmissão.",
    numero: "Calendário",
    previsao: "Alcance de 2.000 a 2.800",
  },
  {
    id: "t10",
    titulo: "Stories do plantão de fim de semana",
    formato: "Story",
    trilha: "Instrução",
    data: "2027-01-09",
    fonte: "Mix",
    dado: "O mix pede stories de 3 a 5 dias por semana.",
    numero: "4 dias por semana",
    previsao: "Visualizações perto da média dos stories",
  },
];

export interface ItemDoMix {
  chave: string;
  rotulo: string;
  valor: number;
  unidade: string;
  ajuda: string;
}

export const MIX_INICIAL: ItemDoMix[] = [
  { chave: "feed", rotulo: "Peças de feed", valor: 12, unidade: "por mês", ajuda: "Post, carrossel e Reels" },
  { chave: "stories", rotulo: "Dias com story", valor: 4, unidade: "por semana", ajuda: "De 3 a 5" },
  { chave: "blog", rotulo: "Textos de blog", valor: 4, unidade: "por mês", ajuda: "Um por semana" },
  { chave: "venda", rotulo: "Peças que vendem serviço", valor: 20, unidade: "% no máximo", ajuda: "Uma em cada cinco" },
  { chave: "teste", rotulo: "Parte de teste", valor: 20, unidade: "%", ajuda: "Formato ou tema novo" },
];

/* ---------------------------------------------------------------- Medição */

export interface Busca {
  termo: string;
  aparicoes: number;
  cliques: number;
  posicao: number;
}

export const BUSCAS_COM_NOME: Busca[] = [
  { termo: "hospital são matheus", aparicoes: 8420, cliques: 3110, posicao: 1.2 },
  { termo: "são matheus emergência", aparicoes: 1270, cliques: 402, posicao: 1.8 },
  { termo: "são matheus maternidade", aparicoes: 960, cliques: 351, posicao: 1.5 },
  { termo: "são matheus laboratório resultado", aparicoes: 710, cliques: 288, posicao: 2.1 },
  { termo: "hospital são matheus telefone", aparicoes: 530, cliques: 96, posicao: 3.4 },
];

export const BUSCAS_SEM_NOME: Busca[] = [
  { termo: "pronto socorro 24 horas", aparicoes: 4310, cliques: 122, posicao: 8.7 },
  { termo: "maternidade parto humanizado", aparicoes: 2140, cliques: 61, posicao: 11.3 },
  { termo: "agendar tomografia", aparicoes: 640, cliques: 9, posicao: 14.0 },
  { termo: "exame de sangue precisa de jejum", aparicoes: 1880, cliques: 33, posicao: 12.6 },
  { termo: "pediatra plantão", aparicoes: 920, cliques: 41, posicao: 6.9 },
];

export const TOTAL_BUSCAS = {
  comNome: { aparicoes: 14280, cliques: 4410, posicao: 1.6 },
  semNome: { aparicoes: 22950, cliques: 512, posicao: 10.4 },
};

export interface ContatoPorOrigem {
  origem: string;
  contatos: number;
  anterior: number;
}

export const CONTATOS_POR_ORIGEM: ContatoPorOrigem[] = [
  { origem: "Google", contatos: 61, anterior: 54 },
  { origem: "Instagram", contatos: 38, anterior: 22 },
  { origem: "Direto", contatos: 22, anterior: 25 },
  { origem: "Blog", contatos: 9, anterior: 4 },
  { origem: "Não identificado", contatos: 7, anterior: 9 },
];

export interface PecaQueTrouxeContato {
  titulo: string;
  etiqueta: string;
  origem: string;
  forma: string;
  cliques: number;
  contatos: number;
}

export const PECAS_QUE_TROUXERAM: PecaQueTrouxeContato[] = [
  { titulo: "Check-up de fim de ano no Centro Médico", etiqueta: "check-up-fim-de-ano-2026-12", origem: "Instagram", forma: "bio", cliques: 140, contatos: 11 },
  { titulo: "Como funciona a classificação de risco", etiqueta: "classificacao-de-risco-2026-11", origem: "Instagram", forma: "carrossel", cliques: 96, contatos: 6 },
  { titulo: "Pré-natal: quantas consultas são necessárias", etiqueta: "pre-natal-consultas-2026-11", origem: "Blog", forma: "post", cliques: 210, contatos: 5 },
  { titulo: "Vacinas do primeiro ano do bebê", etiqueta: "vacinas-primeiro-ano-2026-11", origem: "Instagram", forma: "story", cliques: 58, contatos: 3 },
  { titulo: "Plantão pediátrico no feriado", etiqueta: "plantao-pediatrico-2026-11", origem: "Instagram", forma: "story", cliques: 31, contatos: 2 },
];

export const ORIGENS_DO_LINK = ["instagram", "google", "blog", "whatsapp"] as const;
export const FORMAS_DO_LINK = ["post", "reels", "story", "bio", "anuncio"] as const;
export const DESTINOS_DO_LINK = [
  { rotulo: "Maternidade", caminho: "/maternidade" },
  { rotulo: "Emergência 24h", caminho: "/emergencia" },
  { rotulo: "Centro de Imagem", caminho: "/centro-de-imagem" },
  { rotulo: "Centro Médico", caminho: "/centro-medico" },
  { rotulo: "Laboratório", caminho: "/laboratorio" },
] as const;

export const DOMINIO_DO_SITE = "https://site-do-hospital.com.br";

/** "Parto humanizado: o que muda!" vira "parto-humanizado-o-que-muda-2026-12". */
export function etiquetaDoNome(nome: string, anoMes = "2026-12"): string {
  const base = nome
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return base ? `${base}-${anoMes}` : "";
}

const NOME_DA_ORIGEM: Record<string, string> = {
  instagram: "no Instagram",
  google: "no Google",
  blog: "no blog",
  whatsapp: "no WhatsApp",
};

const NOME_DA_FORMA: Record<string, string> = {
  post: "a postagem",
  reels: "o vídeo",
  story: "o story",
  bio: "a postagem",
  anuncio: "o anúncio",
};

/** O molde fixo da Frase de origem (ADR 0119, decisão 3). */
export function fraseDeOrigem(origem: string, forma: string, titulo: string): string {
  const sobre = titulo.trim() ? titulo.trim().replace(/[.!?]+$/, "").toLowerCase() : "[título da peça]";
  return `Olá! Vi ${NOME_DA_FORMA[forma] ?? "a postagem"} sobre ${sobre} ${NOME_DA_ORIGEM[origem] ?? ""} e queria saber mais.`.replace(/\s+/g, " ");
}

export function linkComOrigem(origem: string, forma: string, etiqueta: string, caminho: string): string {
  return `${DOMINIO_DO_SITE}${caminho}?utm_source=${origem}&utm_medium=${forma}&utm_campaign=${etiqueta || "nome-da-peca-2026-12"}`;
}

/* ------------------------------------------------------------- Minha Fila */

export const TAREFA_DE_GRAVACAO = {
  titulo: "Bastidores da Maternidade: um plantão de 12 horas",
  pecaDestino: "Reels de 15/01",
  prazo: "2027-01-08",
  prazoTexto: "08/01, sexta",
  quem: "Enfermeira de referência da Maternidade",
  objetivo:
    "Mostrar para gestantes como é um plantão de verdade, do começo ao fim, para quem está escolhendo onde ter o bebê.",
  roteiro: [
    { tempo: "0 a 3 s", fala: "Abertura: a porta da Maternidade se abrindo, às 7 da manhã." },
    { tempo: "3 a 15 s", fala: "A passagem de plantão: a equipe reunida, sem mostrar prontuário nem tela." },
    { tempo: "15 a 35 s", fala: "Três momentos do dia: o banho do bebê (só com termo), a ronda e o café rápido." },
    { tempo: "35 a 50 s", fala: "Uma frase de quem trabalha ali: por que escolheu a Maternidade." },
    { tempo: "50 a 60 s", fala: "Fechamento: o corredor à noite, as luzes baixas." },
  ],
  perguntas: [
    "Há quanto tempo você trabalha na Maternidade?",
    "Qual é o momento do plantão de que você mais gosta?",
    "O que você diria para uma gestante que está com medo do parto?",
  ],
  tomadas: [
    { id: "a", texto: "Porta da Maternidade abrindo, de fora para dentro", detalhe: "Vertical, 5 segundos, sem pessoas de frente" },
    { id: "b", texto: "Passagem de plantão, de longe", detalhe: "Sem tela de computador nem prontuário à vista" },
    { id: "c", texto: "Banho do bebê, só as mãos", detalhe: "Só com o termo da família assinado" },
    { id: "d", texto: "Ronda no corredor", detalhe: "Câmera parada, a equipe passando" },
    { id: "e", texto: "Resposta às 3 perguntas", detalhe: "Rosto de frente, luz da janela, sem barulho de fundo" },
    { id: "f", texto: "Corredor à noite", detalhe: "Vertical, 5 segundos" },
  ],
  cuidados: [
    "Ninguém aparece sem o termo de uso de imagem: o formulário está no Acervo.",
    "Nada de prontuário, tela, pulseira com nome ou quadro de pacientes no fundo.",
    "Celular na vertical, com a lente limpa.",
  ],
};

export const INSTRUCAO = {
  titulo: "Story com link: plantão de fim de ano do Laboratório",
  quando: "22/12, às 8:00",
  como: "Publicar a arte anexada como story, com a figurinha de link.",
  link: `${DOMINIO_DO_SITE}/laboratorio?utm_source=instagram&utm_medium=story&utm_campaign=plantao-fim-de-ano-2026-12`,
};
