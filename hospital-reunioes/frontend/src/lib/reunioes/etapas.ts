/**
 * O cabeçalho da página da Reunião no visual novo (issue #2408, `PLATAFORMA.md`
 * 4.16): a linha de etapas da Ata e o rótulo do selo. A Reunião não tem prazo,
 * então o selo fica no nível 0, o cinza, e diz só onde a Ata está.
 */

const TRONCO = ["Programada", "Processando", "Participantes", "Validação"];
const COM_ASSINATURA = [...TRONCO, "Assinatura", "Assinada"];
const SEM_ASSINATURA = [...TRONCO, "Aprovada"];

/** Onde a Ata está; igual ao tamanho é a que passou por todas. */
const POSICAO: Record<string, number> = {
  PROGRAMADA: 0,
  PROCESSANDO: 1,
  ERRO: 1,
  AGUARDANDO_RESOLUCAO: 2,
  AGUARDANDO_VALIDACAO: 3,
  AGUARDANDO_ASSINATURA: 4,
  ASSINADA: COM_ASSINATURA.length,
  APROVADA: SEM_ASSINATURA.length,
};

const ROTULO_DO_SELO: Record<string, string> = {
  PROGRAMADA: "Programada",
  PROCESSANDO: "Processando",
  ERRO: "Com erro",
  AGUARDANDO_RESOLUCAO: "Participantes",
  AGUARDANDO_VALIDACAO: "Em validação",
  AGUARDANDO_ASSINATURA: "Em assinatura",
  ASSINADA: "Assinada",
  APROVADA: "Aprovada",
};

export function linhaDaReuniao(status: string): { rotulos: string[]; atual: number } {
  const rotulos = status === "APROVADA" ? SEM_ASSINATURA : COM_ASSINATURA;
  return { rotulos, atual: POSICAO[status] ?? 0 };
}

export function rotuloDoSeloDaReuniao(status: string): string {
  return ROTULO_DO_SELO[status] ?? "Reunião";
}
