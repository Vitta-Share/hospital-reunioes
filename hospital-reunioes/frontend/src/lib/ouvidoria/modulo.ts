/**
 * As peças comuns às telas da Ouvidoria no visual novo (issue #2407, PRD
 * #2342): as abas do módulo, os quatro números do topo, os filtros, os grupos
 * e a frase de situação da fila. Tudo aqui é regra pura, sem tela: a faixa, a
 * fila, o Painel e as outras abas leem daqui, e o mesmo número nunca sai
 * diferente em duas abas.
 */

import type { AbaDeLink } from "@/components/ui/Abas";
import type { EtapaDoGrupo } from "@/components/ui/CabecalhoDeGrupo";

import { podeVerAvaliacoes } from "./avaliacoes";
import { rotuloDoStatus, type ManifestacaoIndice } from "./fila";
import { podeVerPainel } from "./painel";
import { podeGerirPontos } from "./pontos";
import { MINUTOS_POR_DIA_UTIL, type StatusManifestacao } from "./prazo";
import { podeVerTriagemDeEmail } from "./triagem-email";
import { podeGerirResponsaveis } from "./validacao";

/** As telas do módulo, na ordem da fileira de abas. */
export type AbaDaOuvidoria = "fila" | "painel" | "avaliacoes" | "triagem" | "pontos" | "responsaveis" | "prazos";

/** Os contadores das abas que têm um; sem número, a aba não mostra contador. */
export type ContadoresDasAbas = Partial<Record<"fila" | "painel" | "avaliacoes" | "triagem", number | null>>;

const ABAS: { id: AbaDaOuvidoria; rotulo: string; href: string; permitido: (perfil: string | null | undefined) => boolean }[] =
  [
    { id: "fila", rotulo: "Fila", href: "/ouvidoria", permitido: () => true },
    { id: "painel", rotulo: "Painel", href: "/ouvidoria/painel", permitido: podeVerPainel },
    { id: "avaliacoes", rotulo: "Avaliações", href: "/ouvidoria/avaliacoes", permitido: podeVerAvaliacoes },
    { id: "triagem", rotulo: "Triagem de e-mail", href: "/ouvidoria/triagem-email", permitido: podeVerTriagemDeEmail },
    { id: "pontos", rotulo: "Pontos de escuta", href: "/ouvidoria/pontos", permitido: podeGerirPontos },
    { id: "responsaveis", rotulo: "Responsáveis", href: "/ouvidoria/responsaveis", permitido: podeGerirResponsaveis },
    // A tabela abre para todo o Perfil da Ouvidoria (`require_perfil_ouvidoria`);
    // só a Diretoria Executiva muda os prazos, dentro da tela.
    { id: "prazos", rotulo: "Prazos", href: "/ouvidoria/prazos", permitido: podeVerPainel },
  ];

/**
 * As abas que o perfil pode abrir, cada uma com a rota dela. O contador do
 * Painel é o de prazo estourado, e fica vermelho quando passa de zero. O gate
 * de verdade é o servidor; aqui só não se oferece a aba que terminaria em 403.
 */
export function abasDoModulo(perfil: string | null | undefined, contadores: ContadoresDasAbas = {}): AbaDeLink[] {
  return ABAS.filter(({ permitido }) => permitido(perfil)).map(({ id, rotulo, href }) => {
    const contador = (contadores as Record<string, number | null | undefined>)[id];
    return {
      id,
      rotulo,
      href,
      ...(typeof contador === "number" ? { contador } : {}),
      ...(id === "painel" && typeof contador === "number" && contador > 0 ? { vencido: true } : {}),
    };
  });
}

/** O que espera a Ouvidoria validar. */
const AGUARDANDO_VALIDACAO: readonly StatusManifestacao[] = ["novo", "em_classificacao"];
/** O caso com prazo correndo: a validação e a resposta da área. */
const COM_PRAZO_CORRENDO: readonly StatusManifestacao[] = ["novo", "em_classificacao", "aguardando_area"];
/** O que conta na frase "N casos em andamento": da validação ao encerramento. */
const EM_ANDAMENTO_NA_FRASE: readonly StatusManifestacao[] = [
  "novo",
  "em_classificacao",
  "aguardando_area",
  "respondido",
];

/** O caso que o servidor disse que venceu: o Nível do prazo 5. */
export function estaEstourado(m: Pick<ManifestacaoIndice, "nivel_do_prazo">): boolean {
  return m.nivel_do_prazo === 5;
}

/** O caso com prazo correndo que vence em até 2 dias úteis e ainda não venceu. */
export function venceEmDoisDiasUteis(
  m: Pick<ManifestacaoIndice, "status" | "nivel_do_prazo" | "minutos_uteis_restantes">
): boolean {
  if (!COM_PRAZO_CORRENDO.includes(m.status) || estaEstourado(m)) return false;
  const minutos = m.minutos_uteis_restantes;
  return typeof minutos === "number" && minutos >= 0 && minutos <= 2 * MINUTOS_POR_DIA_UTIL;
}

export interface NumerosDaOuvidoria {
  aguardandoValidacao: number;
  estourados: number;
  vencemEmDoisDias: number;
}

/** Os três primeiros números do topo, contados sobre o índice. */
export function numerosDaOuvidoria(manifestacoes: readonly ManifestacaoIndice[]): NumerosDaOuvidoria {
  return {
    aguardandoValidacao: manifestacoes.filter((m) => AGUARDANDO_VALIDACAO.includes(m.status)).length,
    estourados: manifestacoes.filter(estaEstourado).length,
    vencemEmDoisDias: manifestacoes.filter(venceEmDoisDiasUteis).length,
  };
}

/** O número do cartão com dois algarismos, como na referência ("03"). */
export function doisAlgarismos(n: number): string {
  return String(n).padStart(2, "0");
}

/** O primeiro dia dos 90 que o cartão e o Painel medem: hoje menos 89. */
export function inicioDos90Dias(hoje: string): string {
  const dia = new Date(`${hoje}T12:00:00Z`);
  dia.setUTCDate(dia.getUTCDate() - 89);
  return dia.toISOString().slice(0, 10);
}

function plural(n: number, um: string, varios: string): string {
  return `${n} ${n === 1 ? um : varios}`;
}

/** "9 casos em andamento. 2 com o prazo estourado e 3 esperam a sua validação." */
export function situacaoDaFila(manifestacoes: readonly ManifestacaoIndice[]): string {
  const andamento = manifestacoes.filter((m) => EM_ANDAMENTO_NA_FRASE.includes(m.status)).length;
  const { estourados, aguardandoValidacao } = numerosDaOuvidoria(manifestacoes);
  return (
    `${plural(andamento, "caso em andamento", "casos em andamento")}. ` +
    `${estourados} com o prazo estourado e ` +
    `${plural(aguardandoValidacao, "espera a sua validação", "esperam a sua validação")}.`
  );
}

// ---------------------------------------------------------------- filtros

/** Exibir: a lista de trabalho, só o que tem novidade ou também os arquivados. */
export type ExibirDaFila = "ativos" | "novidade" | "arquivados";

export const OPCOES_DE_EXIBIR: readonly { valor: ExibirDaFila; texto: string }[] = [
  { valor: "ativos", texto: "Sem os arquivados" },
  { valor: "novidade", texto: "Só com novidade" },
  { valor: "arquivados", texto: "Com os arquivados" },
];

/** O prazo do caso, na régua do filtro Prazo. `fora` é o caso sem prazo correndo. */
export type PrazoDoFiltro = "estourado" | "vence" | "noprazo" | "fora";

export const OPCOES_DE_PRAZO: readonly { valor: PrazoDoFiltro; texto: string }[] = [
  { valor: "estourado", texto: "Prazo estourado" },
  { valor: "vence", texto: "Vence em 2 dias úteis" },
  { valor: "noprazo", texto: "No prazo" },
];

export function prazoDoFiltro(
  m: Pick<ManifestacaoIndice, "status" | "nivel_do_prazo" | "minutos_uteis_restantes">
): PrazoDoFiltro {
  if (!COM_PRAZO_CORRENDO.includes(m.status)) return "fora";
  if (estaEstourado(m)) return "estourado";
  if (venceEmDoisDiasUteis(m)) return "vence";
  return "noprazo";
}

export interface FiltrosDaFila {
  exibir: ExibirDaFila;
  prazos: readonly string[];
  gravidades: readonly string[];
  tipos: readonly string[];
  setores: readonly string[];
  busca: string;
}

export const FILTROS_INICIAIS: FiltrosDaFila = {
  exibir: "ativos",
  prazos: [],
  gravidades: [],
  tipos: [],
  setores: [],
  busca: "",
};

/** A escolha vazia é "todos". */
function passa(escolhidos: readonly string[], valor: string): boolean {
  return escolhidos.length === 0 || escolhidos.includes(valor);
}

/** O valor do filtro Gravidade e do Tipo para o caso ainda sem ele. */
export const SEM_CLASSIFICACAO = "sem";

function semAcento(texto: string): string {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/**
 * A fila depois dos filtros e da busca, que correm no cliente. O "Com os
 * arquivados" não filtra aqui: ele muda o que a tela pede ao servidor
 * (`arquivados=todos`). A busca olha protocolo, assunto, setor, o nome de
 * quem responde pelo setor e o canal.
 */
export function filtrarAFila<T extends ManifestacaoIndice>(
  manifestacoes: readonly T[],
  filtros: FiltrosDaFila,
  textoDoCaso: (m: T) => readonly (string | null | undefined)[] = () => []
): T[] {
  const busca = semAcento(filtros.busca.trim());
  return manifestacoes.filter((m) => {
    if (filtros.exibir === "novidade" && !m.tem_novidade) return false;
    if (!passa(filtros.prazos, prazoDoFiltro(m))) return false;
    if (!passa(filtros.gravidades, m.gravidade ?? SEM_CLASSIFICACAO)) return false;
    if (!passa(filtros.tipos, m.tipo_manifestacao ?? SEM_CLASSIFICACAO)) return false;
    if (!passa(filtros.setores, m.setor)) return false;
    if (!busca) return true;
    const onde = [m.protocolo, m.assunto, m.setor, ...textoDoCaso(m)].filter(Boolean).join(" ");
    return semAcento(onde).includes(busca);
  });
}

// ---------------------------------------------------------------- grupos

export interface GrupoDaFilaNova<T> {
  chave: string;
  titulo: string;
  etapa: EtapaDoGrupo;
  itens: T[];
}

/**
 * Os grupos da fila no visual novo, na ordem da referência: o que espera o
 * encerramento do ouvidor, o que espera a validação, o que está com a área, o
 * que espera o manifestante (só o app tem), os encerrados e, com o filtro, os
 * arquivados. Estado que a tela não conhece ganha grupo próprio no fim, para
 * nenhum caso sumir. Grupo vazio não sai.
 */
const GRUPOS: { chave: string; titulo: string; etapa: EtapaDoGrupo; status: readonly StatusManifestacao[] }[] = [
  { chave: "respondido", titulo: "Aguardando o seu encerramento", etapa: "pronto-para-concluir", status: ["respondido"] },
  { chave: "validacao", titulo: "Aguardando validação", etapa: "aguarda-comecar", status: ["novo", "em_classificacao"] },
  { chave: "area", titulo: "Com a área", etapa: "em-andamento", status: ["aguardando_area"] },
  {
    chave: "manifestante",
    titulo: "Esperando o manifestante",
    etapa: "em-andamento",
    status: ["aguardando_manifestante"],
  },
  { chave: "encerrado", titulo: "Encerrados", etapa: "encerrado", status: ["encerrado"] },
];

export function gruposDaFilaNova<T extends Pick<ManifestacaoIndice, "status"> & { arquivado?: boolean }>(
  manifestacoes: readonly T[]
): GrupoDaFilaNova<T>[] {
  const ativos = manifestacoes.filter((m) => !m.arquivado);
  const conhecidos = new Set(GRUPOS.flatMap((g) => g.status));
  const grupos: GrupoDaFilaNova<T>[] = GRUPOS.map((g) => ({
    chave: g.chave,
    titulo: g.titulo,
    etapa: g.etapa,
    itens: ativos.filter((m) => g.status.includes(m.status)),
  }));
  for (const status of new Set(ativos.map((m) => m.status).filter((s) => !conhecidos.has(s)))) {
    grupos.push({ chave: status, titulo: rotuloDoStatus(status), etapa: "neutro", itens: ativos.filter((m) => m.status === status) });
  }
  grupos.push({
    chave: "arquivado",
    titulo: "Arquivados",
    etapa: "encerrado",
    itens: manifestacoes.filter((m) => m.arquivado),
  });
  return grupos.filter((g) => g.itens.length > 0);
}

// ---------------------------------------------------------------- canal

const NOME_DO_CANAL: Record<string, string> = {
  qr: "QR",
  site: "Formulário do site",
  ana: "Ana",
  telefone: "Telefone",
  presencial: "Presencial",
  email: "E-mail",
  whatsapp: "WhatsApp",
  instagram: "Instagram",
  reclame_aqui: "Reclame Aqui",
  google: "Google",
};

/**
 * O canal da linha ("Telefone", "QR: quarto 214"). O caso anônimo não mostra o
 * cartaz, a mesma regra do Dossiê (`descreverOrigem`): o ponto cruzado com o
 * registro de atendimento reidentifica quem pediu anonimato.
 */
export function canalDoCaso(m: Pick<ManifestacaoIndice, "anonimo"> & { canal?: string | null; canal_ponto?: string | null }): string | null {
  if (!m.canal) return null;
  const nome = NOME_DO_CANAL[m.canal] ?? m.canal;
  const ponto = m.anonimo ? null : m.canal_ponto?.trim();
  return m.canal === "qr" && ponto ? `${nome}: ${ponto}` : nome;
}
