/**
 * O que a vitrine dos componentes mostra (issue #2384, ADR 0118): os tokens de
 * papel do `tokens.css` do pacote do diretor, agrupados como o pacote agrupa.
 * Só nomes: o valor de cada um a vitrine lê do próprio CSS, no navegador, para
 * nunca mostrar um número que o arquivo já não tem.
 *
 * As fatias de componentes acrescentam a sua seção na página, não aqui.
 */

export interface GrupoDeCores {
  papel: string;
  descricao: string;
  tokens: readonly string[];
}

const ESTADOS = ["critico", "alerta", "atencao", "sucesso", "informacao"] as const;
const PARTES_DO_ESTADO = ["fundo", "borda", "texto", "solido", "sobre-solido"] as const;
const FAMILIAS_DE_EXPRESSAO = [
  "dourado",
  "coral",
  "magenta",
  "violeta",
  "turquesa",
  "verde",
  "azul",
  "vermelho",
  "laranja",
  "amarelo",
] as const;
const TONS_DE_EXPRESSAO = ["suave", "claro", "vivo", "profundo", "texto", "sobre-vivo"] as const;
const NIVEIS_DE_GRAVIDADE = [1, 2, 3, 4, 5] as const;
const SERIES = [1, 2, 3, 4, 5, 6] as const;

export const PALETA_POR_PAPEL: readonly GrupoDeCores[] = [
  {
    papel: "Fundo",
    descricao: "A tela, as superfícies por cima dela e a faixa da marca.",
    tokens: [
      "--cor-fundo-tela",
      "--cor-superficie",
      "--cor-superficie-rebaixada",
      "--cor-superficie-selecionada",
      "--cor-superficie-marca",
    ],
  },
  {
    papel: "Texto",
    descricao: "Título, texto corrido, apoio, desabilitado, link e texto sobre cor.",
    tokens: [
      "--cor-texto-titulo",
      "--cor-texto",
      "--cor-texto-secundario",
      "--cor-texto-desabilitado",
      "--cor-texto-link",
      "--cor-texto-sobre-cor",
    ],
  },
  {
    papel: "Borda",
    descricao: "Divisória, contorno de cartão, contorno de campo e foco.",
    tokens: ["--cor-borda-sutil", "--cor-borda", "--cor-borda-controle", "--cor-foco"],
  },
  {
    papel: "Ação",
    descricao: "O botão principal e os estados dele.",
    tokens: ["--cor-acao", "--cor-acao-hover", "--cor-acao-pressionado", "--cor-acao-desabilitado"],
  },
  {
    papel: "Estados",
    descricao: "Fundo, borda e texto para selos e avisos; sólido para destaque forte.",
    tokens: ESTADOS.flatMap((estado) => PARTES_DO_ESTADO.map((parte) => `--cor-${estado}-${parte}`)),
  },
  {
    papel: "Prazo em dia",
    descricao: "O selo do prazo que ainda não pede atenção.",
    tokens: ["--cor-prazo-em-dia-fundo", "--cor-prazo-em-dia-borda", "--cor-prazo-em-dia-texto"],
  },
  {
    papel: "Gravidade",
    descricao: "Escala ordenada de 1 a 5, do mais claro ao mais escuro.",
    tokens: NIVEIS_DE_GRAVIDADE.flatMap((nivel) => [
      `--cor-gravidade-${nivel}-fundo`,
      `--cor-gravidade-${nivel}-texto`,
    ]),
  },
  {
    papel: "Superfície de marca",
    descricao: "Telas públicas, entrada e capas. Nunca em tela de trabalho.",
    tokens: [
      "--cor-texto-sobre-marca",
      "--cor-texto-sobre-marca-secundario",
      "--cor-realce-sobre-marca",
      "--cor-borda-sobre-marca",
      "--cor-veu",
    ],
  },
  {
    papel: "Componentes",
    descricao: "Papéis usados pelos componentes da plataforma.",
    tokens: [
      "--cor-acao-suave-hover",
      "--cor-acao-suave-pressionado",
      "--cor-acao-suave-texto",
      "--cor-critico-solido-hover",
      "--cor-critico-fundo-pressionado",
      "--cor-campo-invalido-fundo",
      "--cor-borda-controle-hover",
      "--cor-texto-sobre-desabilitado",
      "--cor-superficie-invertida",
      "--cor-texto-sobre-invertida",
      "--cor-esqueleto",
      "--cor-avatar-fundo",
      "--cor-avatar-texto",
      "--cor-menu-hover",
      "--cor-menu-ativo",
      "--cor-menu-ativo-texto",
      "--cor-menu-divisoria",
      "--cor-foco-sobre-marca",
    ],
  },
  {
    papel: "Expressão",
    descricao: "A paleta inteira, por família: suave, claro, vivo, profundo e texto.",
    tokens: FAMILIAS_DE_EXPRESSAO.flatMap((familia) =>
      TONS_DE_EXPRESSAO.map((tom) => `--cor-${familia}-${tom}`),
    ),
  },
  {
    papel: "Sobre o azul-escuro",
    descricao: "Slides, cartelas de vídeo e peças de rede social.",
    tokens: [
      "--cor-sobre-marca-superficie",
      "--cor-sobre-marca-linha",
      "--cor-sobre-marca-destaque",
      "--cor-sobre-marca-critico",
      "--cor-sobre-marca-alerta",
      "--cor-sobre-marca-atencao",
      "--cor-sobre-marca-sucesso",
      ...SERIES.map((serie) => `--cor-grafico-sobre-marca-${serie}`),
    ],
  },
  {
    papel: "Gráficos",
    descricao: "Ordem fixa; acima de 6 séries, agrupar em Outros.",
    tokens: SERIES.map((serie) => `--cor-grafico-${serie}`),
  },
];

export interface ItemDaEscala {
  token: string;
  nome: string;
}

export const ESCALA_DE_TEXTO: readonly ItemDaEscala[] = [
  { token: "--texto-saudacao", nome: "Saudação" },
  { token: "--texto-titulo-pagina", nome: "Título da página" },
  { token: "--texto-titulo-secao", nome: "Título da seção" },
  { token: "--texto-titulo-bloco", nome: "Título do bloco" },
  { token: "--texto-corpo", nome: "Corpo" },
  { token: "--texto-leitura", nome: "Leitura" },
  { token: "--texto-legenda", nome: "Legenda" },
  { token: "--texto-rotulo", nome: "Rótulo" },
  { token: "--texto-botao", nome: "Botão" },
  { token: "--texto-numero", nome: "Número" },
];

export const ALTURAS: readonly ItemDaEscala[] = [
  { token: "--altura-botao-linha", nome: "Botão da linha" },
  { token: "--altura-botao", nome: "Botão" },
  { token: "--altura-botao-celular", nome: "Botão no celular" },
  { token: "--altura-campo", nome: "Campo" },
  { token: "--altura-campo-celular", nome: "Campo no celular" },
  { token: "--altura-selo", nome: "Selo" },
  { token: "--altura-etiqueta", nome: "Etiqueta" },
  { token: "--altura-item-menu", nome: "Item do menu" },
  { token: "--altura-aba", nome: "Aba" },
  { token: "--altura-aba-celular", nome: "Aba no celular" },
  { token: "--altura-linha-lista-min", nome: "Linha da lista, mínimo" },
  { token: "--altura-barra-inferior", nome: "Barra inferior" },
  { token: "--altura-toque-min", nome: "Área de toque, mínimo" },
];
