/**
 * O cartão da página da Reunião no visual novo (issue #2408, `PLATAFORMA.md`
 * 4.16): a linha de etapas da Ata e o rótulo do estado. Pela Transcrição, as
 * seis etapas do site de referência; a Ata Guiada tem o caminho dela, sem
 * processamento nem assinatura.
 */

const TRONCO = ["Programada", "Processando", "Resolução de nomes", "Validação"];
const COM_ASSINATURA = [...TRONCO, "Assinaturas", "Assinada"];
const SEM_ASSINATURA = [...TRONCO, "Aprovada"];
const GUIADA = ["Programada", "Ata Guiada", "Validação", "Aprovada"];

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

const POSICAO_DA_GUIADA: Record<string, number> = {
  PROGRAMADA: 0,
  PROCESSANDO: 1,
  ERRO: 1,
  AGUARDANDO_VALIDACAO: 2,
  APROVADA: GUIADA.length,
};

const ROTULO_DO_SELO: Record<string, string> = {
  PROGRAMADA: "Programada",
  PROCESSANDO: "Processando",
  ERRO: "Com erro",
  AGUARDANDO_RESOLUCAO: "Resolução de nomes",
  AGUARDANDO_VALIDACAO: "Em validação",
  AGUARDANDO_ASSINATURA: "Em assinatura",
  ASSINADA: "Assinada",
  APROVADA: "Aprovada",
};

export function linhaDaReuniao(status: string, guiada = false): { rotulos: string[]; atual: number } {
  if (guiada) return { rotulos: GUIADA, atual: POSICAO_DA_GUIADA[status] ?? 0 };
  const rotulos = status === "APROVADA" ? SEM_ASSINATURA : COM_ASSINATURA;
  return { rotulos, atual: POSICAO[status] ?? 0 };
}

export function rotuloDoSeloDaReuniao(status: string): string {
  return ROTULO_DO_SELO[status] ?? "Reunião";
}
