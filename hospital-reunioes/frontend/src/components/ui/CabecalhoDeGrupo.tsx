import type { CSSProperties, ReactNode } from "react";

/**
 * A etapa de um grupo da fila (`PLATAFORMA.md` 5.1): aguarda começar
 * ("Aguardando validação", "Precisam de você"), em andamento ("Com a área",
 * "Próximas"), pronto para concluir ("Aguardando o seu encerramento") ou
 * encerrado. Grupo que não é etapa (um setor) é `neutro`.
 */
export type EtapaDoGrupo =
  | "aguarda-comecar"
  | "em-andamento"
  | "pronto-para-concluir"
  | "encerrado"
  | "neutro";

interface CorDaEtapa {
  fundo: string;
  texto: string;
  contador: string;
  textoDoContador: string;
}

/**
 * Fundo no tom claro, título no tom escuro e contador na cor viva. Cada etapa
 * tem a sua cor (decisão do diretor em 28/11/2026); o encerrado fica no cinza
 * que o `componentes.html` do pacote desenha.
 */
const COR_DA_ETAPA: Record<EtapaDoGrupo, CorDaEtapa> = {
  "aguarda-comecar": {
    fundo: "var(--cor-atencao-fundo)",
    texto: "var(--cor-atencao-texto)",
    contador: "var(--cor-atencao-solido)",
    textoDoContador: "var(--cor-atencao-sobre-solido)",
  },
  "em-andamento": {
    fundo: "var(--cor-informacao-fundo)",
    texto: "var(--cor-informacao-texto)",
    contador: "var(--cor-informacao-solido)",
    textoDoContador: "var(--cor-informacao-sobre-solido)",
  },
  "pronto-para-concluir": {
    fundo: "var(--cor-sucesso-fundo)",
    texto: "var(--cor-sucesso-texto)",
    contador: "var(--cor-sucesso-solido)",
    textoDoContador: "var(--cor-sucesso-sobre-solido)",
  },
  encerrado: {
    fundo: "var(--cinza-100)",
    texto: "var(--cinza-800)",
    contador: "var(--cinza-200)",
    textoDoContador: "var(--cinza-800)",
  },
  neutro: {
    fundo: "var(--cor-superficie-rebaixada)",
    texto: "var(--cor-texto)",
    contador: "var(--cor-borda-sutil)",
    textoDoContador: "var(--cor-texto)",
  },
};

interface CabecalhoDeGrupoProps {
  titulo: string;
  /** Quantos itens o grupo tem. */
  contador: number;
  /** A etapa do grupo, que dá a cor. Sem etapa, o cabeçalho é neutro. */
  etapa?: EtapaDoGrupo;
  /** O `id` do título, para a lista do grupo apontar o seu nome nele. */
  id?: string;
  /**
   * A ação sobre o grupo inteiro, na ponta direita da barra (issue #2407):
   * o "Arquivar todos os encerrados" da Ouvidoria.
   */
  acao?: ReactNode;
}

/**
 * O cabeçalho que abre cada grupo da fila (issue #2398, `PLATAFORMA.md` 5.1):
 * barra na largura toda, de 40 px, raio de 12 px, o contador de 24 px antes
 * do título em caixa alta 14/20. A cor vem da etapa, nunca do prazo, e a
 * etapa fica exposta em `data-etapa`.
 */
export function CabecalhoDeGrupo({ titulo, contador, etapa = "neutro", id, acao }: CabecalhoDeGrupoProps) {
  const cor = COR_DA_ETAPA[etapa];
  return (
    <div data-etapa={etapa} style={{ ...BARRA, background: cor.fundo, color: cor.texto }}>
      <span data-contador="" style={{ ...CONTADOR, background: cor.contador, color: cor.textoDoContador }}>
        {contador}
      </span>
      <span id={id} style={{ minWidth: 0 }}>
        {titulo}
      </span>
      {acao ? (
        <span data-acao-do-grupo="" style={{ marginLeft: "auto", display: "flex", flex: "none", maxWidth: "100%" }}>
          {acao}
        </span>
      ) : null}
    </div>
  );
}

const BARRA: CSSProperties = {
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  gap: "var(--espaco-2)",
  width: "100%",
  boxSizing: "border-box",
  minHeight: "var(--espaco-8)",
  padding: "var(--espaco-1) var(--espaco-4)",
  borderRadius: "var(--raio)",
  font: "var(--texto-titulo-bloco)",
  textTransform: "uppercase",
  letterSpacing: "var(--entreletra-caixa-alta)",
};

const CONTADOR: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  flex: "none",
  minWidth: "var(--altura-etiqueta)",
  height: "var(--altura-etiqueta)",
  padding: "0 var(--espaco-2)",
  boxSizing: "border-box",
  borderRadius: "var(--raio-pequeno)",
  font: "var(--texto-rotulo)",
  letterSpacing: 0,
  fontVariantNumeric: "tabular-nums",
};
