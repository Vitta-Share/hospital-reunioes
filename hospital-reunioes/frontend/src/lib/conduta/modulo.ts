/**
 * O topo comum das telas do Comitê de Conduta no visual novo (issue #2410,
 * PRD #2342): as abas que a pessoa pode abrir, os quatro números da faixa e
 * as frases de situação de cada tela. Tudo puro: as telas leem a API e
 * passam o que leram.
 *
 * Sigilo: nada daqui leva nome de pessoa ou trecho de relato. As frases e os
 * números são só contagens.
 */
import type { AbaDeLink } from "@/components/ui/Abas";
import type { NivelDoPrazo } from "@/components/ui/SeloDeSituacao";

import { CATEGORIAS, type CasoDaLista, type ItemDaMinhaVez, type Rito } from "./comite";
import type { RecomendacaoNaLista } from "./direcao";

export type TelaDoComite = "minha-vez" | "casos" | "recomendacoes" | "membros" | "guia" | "configuracoes";

/**
 * As telas que a pessoa abre, perguntadas no servidor às próprias rotas de
 * cada tela (`telasDoComite`, em `guard.ts`): Recomendações é da Direção,
 * Membros segue `requireMembrosDoComiteAccess` e Configurações é da
 * coordenação.
 */
export type TelasQueAbre = Record<TelaDoComite, boolean>;

/** Os quatro números de `GET /api/comite-de-conduta/resumo`. */
export interface ResumoDoComite {
  esperando_voce: number;
  esperando_vencidos: number;
  casos_abertos: number;
  na_rota_especial: number;
  /** Nulo para quem não é da Direção: decisão de sigilo pendente. */
  recomendacoes_sem_decisao: number | null;
}

export const ENDERECO_DA_TELA: Record<TelaDoComite, string> = {
  "minha-vez": "/comite-de-conduta",
  casos: "/comite-de-conduta/casos",
  recomendacoes: "/comite-de-conduta/recomendacoes",
  membros: "/comite-de-conduta/membros",
  guia: "/comite-de-conduta/guia",
  configuracoes: "/comite-de-conduta/configuracoes",
};

const ROTULO_DA_TELA: Record<TelaDoComite, string> = {
  "minha-vez": "Minha vez",
  casos: "Casos",
  recomendacoes: "Recomendações",
  membros: "Membros",
  guia: "Guia dos ritos",
  configuracoes: "Configurações",
};

const ORDEM: readonly TelaDoComite[] = ["minha-vez", "casos", "recomendacoes", "membros", "guia", "configuracoes"];

/** Sem a resposta do servidor, só as telas do portão dos casos. */
export const TELAS_PADRAO: TelasQueAbre = {
  "minha-vez": true,
  casos: true,
  recomendacoes: false,
  membros: false,
  guia: true,
  configuracoes: false,
};

/**
 * As abas do módulo, na ordem da referência, só as que a pessoa abre. A tela
 * aberta sempre aparece: quem chegou nela passou pelo portão do layout.
 */
export function abasDoComite(telas: TelasQueAbre, atual: TelaDoComite, resumo: ResumoDoComite | null): AbaDeLink[] {
  return ORDEM.filter((tela) => telas[tela] || tela === atual).map((tela) => {
    const aba: AbaDeLink = { id: tela, rotulo: ROTULO_DA_TELA[tela], href: ENDERECO_DA_TELA[tela] };
    if (resumo && tela === "minha-vez") {
      aba.contador = resumo.esperando_voce;
      aba.vencido = resumo.esperando_vencidos > 0;
    }
    if (resumo && tela === "casos") aba.contador = resumo.casos_abertos;
    if (resumo && tela === "recomendacoes" && resumo.recomendacoes_sem_decisao !== null) {
      aba.contador = resumo.recomendacoes_sem_decisao;
    }
    return aba;
  });
}

/** "05": o número do cartão com dois algarismos, como a referência. */
export function doisAlgarismos(n: number): string {
  return String(n).padStart(2, "0");
}

/** O que cada um dos quatro cartões mostra. `-` é "não leu"; nunca zero. */
export interface ValoresDosCartoes {
  esperando: string;
  esperandoVencido: boolean;
  abertos: string;
  especial: string;
  recomendacoes: string;
}

export const SEM_ACESSO = "Sem acesso";

export function valoresDosCartoes(resumo: ResumoDoComite | null): ValoresDosCartoes {
  if (!resumo) return { esperando: "-", esperandoVencido: false, abertos: "-", especial: "-", recomendacoes: "-" };
  return {
    esperando: doisAlgarismos(resumo.esperando_voce),
    esperandoVencido: resumo.esperando_vencidos > 0,
    abertos: doisAlgarismos(resumo.casos_abertos),
    especial: doisAlgarismos(resumo.na_rota_especial),
    recomendacoes:
      resumo.recomendacoes_sem_decisao === null ? SEM_ACESSO : doisAlgarismos(resumo.recomendacoes_sem_decisao),
  };
}

function casos(n: number): string {
  return n === 1 ? "Um caso" : `${n} casos`;
}

/** A frase da faixa de Minha vez. */
export function fraseDaMinhaVez(itens: readonly ItemDaMinhaVez[]): string {
  if (itens.length === 0) return "Nenhum caso espera você agora.";
  const vencidos = itens.filter((item) => item.nivel_do_prazo === 5).length;
  const espera = `${casos(itens.length)} ${itens.length === 1 ? "espera" : "esperam"} uma ação sua.`;
  if (vencidos === 0) return `${espera} Todos dentro do prazo do rito.`;
  return `${espera} ${vencidos === 1 ? "Um passou" : `${vencidos} passaram`} do prazo do rito.`;
}

/** O caso está aberto: nem encerrado nem arquivado. */
export function aberto(caso: CasoDaLista): boolean {
  return caso.situacao !== "encerrado";
}

/** A frase da faixa de Casos: abertos, vencidos e arquivados no ano. */
export function fraseDosCasos(lista: readonly CasoDaLista[], ano: number): string {
  const abertos = lista.filter(aberto);
  const vencidos = abertos.filter((caso) => caso.nivel_do_prazo === 5).length;
  const arquivados = lista.filter(
    (caso) => !aberto(caso) && String(caso.encerrado_em ?? "").startsWith(String(ano)),
  ).length;
  const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
  return (
    `${plural(abertos.length, "caso aberto", "casos abertos")}, ${vencidos} com o prazo do rito vencido. ` +
    `${plural(arquivados, "arquivado", "arquivados")} neste ano.`
  );
}

/** O filtro "Situação" de Casos, de escolha múltipla; vazio quer dizer "Abertos". */
export type FiltroDeSituacao = "abertos" | "vencidos" | "especial" | "arquivados";

export const OPCOES_DE_SITUACAO: { valor: FiltroDeSituacao; texto: string }[] = [
  { valor: "abertos", texto: "Abertos" },
  { valor: "vencidos", texto: "Prazo vencido" },
  { valor: "especial", texto: "Rota Especial" },
  { valor: "arquivados", texto: "Arquivados" },
];

/** O filtro "Rito"; vazio quer dizer todos. */
export const OPCOES_DE_RITO: { valor: string; texto: string }[] = [
  { valor: "", texto: "Todos os ritos" },
  { valor: "completo", texto: "Completo" },
  { valor: "rapido", texto: "Rápido" },
  { valor: "encaminhamento", texto: "Encaminhamento" },
  { valor: "especial", texto: "Especial" },
  { valor: "sem_rito", texto: "Sem rito ainda" },
];

function passa(caso: CasoDaLista, filtro: FiltroDeSituacao): boolean {
  if (filtro === "abertos") return aberto(caso);
  if (filtro === "arquivados") return !aberto(caso);
  if (filtro === "vencidos") return aberto(caso) && (caso.nivel_do_prazo === 5 || caso.prazo_vencido);
  return caso.rota === "especial" || caso.rito === "especial";
}

/** O dia do prazo para ordenar: sem prazo vai para o fim. */
function chaveDoPrazo(caso: CasoDaLista): string {
  return caso.prazo_em ? String(caso.prazo_em).slice(0, 10) : "9999-12-31";
}

/**
 * Os casos da tabela: os que passam em alguma situação escolhida (nenhuma
 * escolhida é todas) e no rito,
 * do prazo que vence antes ao que vence depois.
 */
export function casosDoFiltro(
  lista: readonly CasoDaLista[],
  situacoes: readonly FiltroDeSituacao[],
  rito: string,
): CasoDaLista[] {
  return lista
    .filter((caso) => situacoes.length === 0 || situacoes.some((filtro) => passa(caso, filtro)))
    .filter((caso) => !rito || (caso.rito ?? "sem_rito") === rito)
    .sort((a, b) => chaveDoPrazo(a).localeCompare(chaveDoPrazo(b)));
}

/** A etiqueta do rito: Completo, Rápido, Encaminhamento, Especial. */
export function rotuloCurtoDoRito(rito: Rito | null): string {
  if (rito === "especial") return "Especial";
  if (rito === "rapido") return "Rápido";
  if (rito === "completo") return "Completo";
  if (rito === "encaminhamento") return "Encaminhamento";
  return "Sem rito";
}

/** "Conduta e relações": a categoria sem a letra da classificação. */
export function rotuloDaCategoria(categoria: string | null | undefined): string {
  if (!categoria) return "Sem categoria";
  const rotulo = CATEGORIAS.find((c) => c.valor === categoria)?.rotulo;
  return rotulo ? rotulo.replace(/^[A-Z]\.\s*/, "") : categoria;
}

/** "2026-12-01" vira "01/12/2026", sem passar por fuso. */
export function diaBr(iso: string | null | undefined): string {
  if (!iso) return "";
  const [ano, mes, dia] = String(iso).slice(0, 10).split("-");
  return `${dia}/${mes}/${ano}`;
}

/** O prazo grande do cartão "O que fazer agora": "venceu há 35 dias", "vence hoje", "12 dias". */
export function prazoGrande(faltam: number | null): string {
  if (faltam === null) return "sem prazo";
  if (faltam < 0) return faltam === -1 ? "venceu há 1 dia" : `venceu há ${-faltam} dias`;
  if (faltam === 0) return "vence hoje";
  return faltam === 1 ? "1 dia" : `${faltam} dias`;
}

/** A linha embaixo do prazo grande. */
export function legendaDoPrazoGrande(faltam: number | null): string {
  if (faltam === null) return "o prazo do rito começa depois da triagem";
  return faltam < 0 ? "o prazo do rito já passou" : "até o fim do prazo do rito";
}

/** O selo de uma linha do Comitê: o nível do servidor, cinza sem ele. */
export function seloDaLinha(linha: { nivel_do_prazo?: NivelDoPrazo; rotulo_do_selo?: string }): {
  nivel: NivelDoPrazo;
  rotulo: string;
} {
  return { nivel: linha.nivel_do_prazo ?? 0, rotulo: linha.rotulo_do_selo ?? "Sem prazo" };
}

/** A situação de uma Recomendação na lista da Direção. */
export type SituacaoDaRecomendacao = "aguardando" | "falta-comunicar" | "comunicada" | "nao-aplicada";

/**
 * As decisões (pelo rótulo que a lista traz) que aplicam a medida: só elas
 * pedem a comunicação. É a QUE_APLICAM de services/conduta/direcao.py, que
 * recusa com 409 a comunicação de qualquer outra.
 */
const DECISOES_QUE_APLICAM: readonly string[] = ["Aplicada", "Aplicada com ajuste"];

export function situacaoDaRecomendacao(r: Pick<RecomendacaoNaLista, "decisao" | "comunicada">): SituacaoDaRecomendacao {
  if (r.decisao === null) return "aguardando";
  if (r.comunicada) return "comunicada";
  return DECISOES_QUE_APLICAM.includes(r.decisao) ? "falta-comunicar" : "nao-aplicada";
}

export const ROTULO_DA_SITUACAO_DA_RECOMENDACAO: Record<SituacaoDaRecomendacao, string> = {
  aguardando: "Aguardando decisão",
  "falta-comunicar": "Falta comunicar",
  comunicada: "Medida comunicada",
  "nao-aplicada": "Medida não aplicada",
};

/** A frase da faixa das Recomendações. */
export function fraseDasRecomendacoes(lista: readonly RecomendacaoNaLista[]): string {
  const aguardando = lista.filter((r) => situacaoDaRecomendacao(r) === "aguardando").length;
  const faltam = lista.filter((r) => situacaoDaRecomendacao(r) === "falta-comunicar").length;
  return (
    `${aguardando} ${aguardando === 1 ? "Recomendação espera" : "Recomendações esperam"} a decisão da Direção e ` +
    `${faltam} ${faltam === 1 ? "espera" : "esperam"} a comunicação da medida.`
  );
}

/** A frase da faixa de Membros, pela composição de hoje. */
export function fraseDosMembros(membros: readonly { situacao: string; termo: string }[]): string {
  const vigentes = membros.filter((m) => m.situacao === "vigente");
  const semTermo = vigentes.filter((m) => m.termo !== "assinado").length;
  return (
    `${vigentes.length} ${vigentes.length === 1 ? "membro" : "membros"} com Participação vigente. ` +
    `${semTermo} ainda sem o Termo assinado.`
  );
}
