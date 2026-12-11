"use client";

// A Tecnologia no design system (issue #2414, PRD #2342, ADR 0118): a lista
// do Quadro na linha de lista (`PLATAFORMA.md` 4.7 e 5.1) e as marcas do
// módulo na etiqueta (4.4). Só entram com a chave do visual novo ligada; sem
// ela, cada tela segue com o desenho de hoje.

import type { ReactNode } from "react";

import type { EtapaDoGrupo } from "@/components/ui/CabecalhoDeGrupo";
import { Etiqueta, type TomDaEtiqueta } from "@/components/ui/Etiqueta";
import { ListaDeLinhas, type GrupoDaLista } from "@/components/ui/ListaDeLinhas";
import { useVisualNovo } from "@/hooks/useVisualNovo";

import {
  CLASSIFICACAO_ROTULO,
  Classificacao,
  Demanda,
  ENVIO_FALHOU,
  ETAPA_ROTULO,
  linkDaDemonstracao,
  EtapaDemanda,
  nomeDoNumero,
  Origem,
  ORIGEM_ROTULO,
  partesDoCard,
  Projeto,
  rotuloDoProjeto,
  SituacaoDaImplantacao,
  TEM_DEMONSTRACAO,
  temSelo,
  textoDaAbertura,
} from "./demandas";

/**
 * A etapa do design system de cada Etapa da Demanda (`PLATAFORMA.md` 5.1): a
 * conversa sem card não é etapa ainda (neutra); Em análise e Planejada
 * aguardam começar; Em desenvolvimento está em andamento; Entregue está
 * pronta, falta só subir; Em produção e Não será feita encerraram.
 */
export const ETAPA_DO_GRUPO: Record<EtapaDemanda, EtapaDoGrupo> = {
  registrada: "neutro",
  em_analise: "aguarda-comecar",
  planejada: "aguarda-comecar",
  em_desenvolvimento: "em-andamento",
  entregue: "pronto-para-concluir",
  em_producao: "encerrado",
  nao_sera_feita: "encerrado",
};

/**
 * O tom da etiqueta da Etapa de uma parte, no Documento do card: a mesma
 * família do cabeçalho de grupo da etapa, no tom claro.
 */
const TOM_DA_ETAPA_DO_GRUPO: Record<EtapaDoGrupo, TomDaEtiqueta> = {
  neutro: "neutro",
  "aguarda-comecar": "atencao",
  "em-andamento": "informacao",
  "pronto-para-concluir": "sucesso",
  encerrado: "neutro",
};

export function tomDaEtapa(etapa: EtapaDemanda): TomDaEtiqueta {
  return TOM_DA_ETAPA_DO_GRUPO[ETAPA_DO_GRUPO[etapa]];
}

export const TOM_DA_IMPLANTACAO: Record<SituacaoDaImplantacao, TomDaEtiqueta> = {
  feito: "sucesso",
  esperando: "atencao",
  aberto: "neutro",
};

/** O tom da etiqueta de Bug e Melhoria. O vermelho fica para o erro de verdade (`PLATAFORMA.md` 9.3, item 9). */
export const TOM_DA_CLASSIFICACAO: Record<Classificacao, TomDaEtiqueta> = {
  bug: "coral",
  melhoria: "violeta",
};

export const TOM_DA_ORIGEM: Record<Origem, TomDaEtiqueta> = {
  diretor: "neutro",
  vitta: "azul",
  relato: "amarelo",
};

/** O tom da etiqueta do Projeto: os dois conhecidos têm o seu; o projeto novo da Vitta fica neutro. */
export function tomDoProjeto(projeto: Projeto): TomDaEtiqueta {
  if (projeto === "hospital") return "turquesa";
  if (projeto === "ana") return "amarelo";
  return "neutro";
}

/** A Etapa da Demanda para a tela: a conversa sem card, ou a Etapa que o backend não mandou, é Registrada. */
function etapaDaDemanda(demanda: Demanda): EtapaDemanda {
  return temSelo(demanda) && demanda.etapa ? demanda.etapa : "registrada";
}

/**
 * Uma marca do módulo (Bug, a Origem, o Projeto): a etiqueta do design system
 * com a chave ligada; sem ela, o `<span>` de hoje, com a classe de hoje.
 */
export function MarcaDaTecnologia({
  tom,
  classeDeHoje,
  children,
}: {
  tom: TomDaEtiqueta;
  classeDeHoje: string;
  children: ReactNode;
}) {
  const visualNovo = useVisualNovo();
  if (visualNovo) return <Etiqueta tom={tom}>{children}</Etiqueta>;
  return <span className={classeDeHoje}>{children}</span>;
}

/**
 * Desde qual versão o pedido Em produção está no ar (issue #1065), que é o que
 * o diretor procura: "desde v0.402.0". Fora de Em produção, ou sem a versão,
 * nulo.
 */
export function desdeQualVersao(demanda: Demanda): string | null {
  return etapaDaDemanda(demanda) === "em_producao" && demanda.versao ? `desde ${demanda.versao}` : null;
}

/** Número, versão, partes, Origem, Projeto e abertura: uma linha só, com "·". */
function contextoDaDemanda(demanda: Demanda): string {
  const partes = partesDoCard(demanda);
  return [
    nomeDoNumero(demanda),
    desdeQualVersao(demanda),
    partes ? `${partes.entregues} de ${partes.total} partes` : null,
    demanda.origem ? ORIGEM_ROTULO[demanda.origem] : null,
    demanda.projeto ? rotuloDoProjeto(demanda.projeto, demanda.projeto_nome) : null,
    textoDaAbertura(demanda.criado_em) || null,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** O Envio falhou é a exceção (erro, em vermelho); sem ele, Bug ou Melhoria. */
function etiquetaDoTipo(demanda: Demanda): ReactNode {
  if (demanda.envio_falhou) return <Etiqueta tom="critico">{ENVIO_FALHOU}</Etiqueta>;
  if (!demanda.classificacao) return null;
  return (
    <Etiqueta tom={TOM_DA_CLASSIFICACAO[demanda.classificacao]}>{CLASSIFICACAO_ROTULO[demanda.classificacao]}</Etiqueta>
  );
}

/**
 * As etiquetas da linha: o tipo (Envio falhou, Bug ou Melhoria) e, quando o
 * pedido tem vídeo, o Tem demonstração (issue #1559), como o card de hoje.
 */
function etiquetaDaDemanda(demanda: Demanda): ReactNode {
  const tipo = etiquetaDoTipo(demanda);
  const demonstracao = linkDaDemonstracao(demanda) ? <Etiqueta tom="violeta">{TEM_DEMONSTRACAO}</Etiqueta> : null;
  if (!tipo && !demonstracao) return undefined;
  if (!demonstracao) return tipo;
  return (
    <span style={{ display: "inline-flex", flexWrap: "wrap", gap: "var(--espaco-2)" }}>
      {tipo}
      {demonstracao}
    </span>
  );
}

/**
 * A lista do Quadro embaixo de 1280 px: um grupo por Etapa, na ordem da
 * entrega, cada um com o cabeçalho da etapa; dentro do grupo, a ordem do
 * servidor. O selo diz a Etapa e fica cinza (nível 0): a Demanda não tem
 * prazo. Grupo vazio não aparece.
 */
export function ListaDaTecnologia({
  demandas,
  destacada,
  onAbrir,
}: {
  demandas: readonly Demanda[];
  destacada: string | null;
  onAbrir: (demanda: Demanda) => void;
}) {
  const grupos: GrupoDaLista[] = (Object.keys(ETAPA_ROTULO) as EtapaDemanda[])
    .map((etapa) => ({
      chave: etapa,
      titulo: ETAPA_ROTULO[etapa],
      etapa: ETAPA_DO_GRUPO[etapa],
      itens: demandas
        .filter((demanda) => etapaDaDemanda(demanda) === etapa)
        .map((demanda) => ({
          chave: demanda.id,
          nivel: 0 as const,
          situacao: ETAPA_ROTULO[etapa],
          titulo: demanda.titulo,
          contexto: contextoDaDemanda(demanda),
          etiqueta: etiquetaDaDemanda(demanda),
          acao: { rotulo: "Abrir", aoClicar: () => onAbrir(demanda) },
          selecionada: destacada === demanda.id,
        })),
    }))
    .filter((grupo) => grupo.itens.length > 0);

  return <ListaDeLinhas rotulo="Pedidos" semAcaoCheia grupos={grupos} />;
}
